// 「これ何？」: 写真に質問する（VLM）。画像を読む時間は「最初の出力まで」に出る。
// 📍 をオンにすると、撮った場所の近くの名所を Wikipedia で集め、候補として質問に添える。
// 撮った場所は写真の位置情報から読む。カメラで撮った直後なら現在地を使う。
// 位置のないライブラリの写真には現在地を当てない（別の場所の写真に、近くの名所の名前を付けてしまうため）。
// 小さい VLM は写真だけでは建物の名前を当てにくいので、位置で補う。
import React, { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { useTranslation } from 'react-i18next'
import { useIsFocused } from '@react-navigation/native'
import { useKeepAwake } from 'expo-keep-awake'
import ScreenTemplate from '../../components/ScreenTemplate'
import ReplyAvatar from '../../components/ai/ReplyAvatar'
import ModelPicker from '../../components/ai/ModelPicker'
import ModelGate from '../../components/ai/ModelGate'
import MetricsBar from '../../components/ai/MetricsBar'
import ReportButton, { ReportedNote } from '../../components/ai/ReportButton'
import CopyButton from '../../components/ai/CopyButton'
import AiNotice from '../../components/ai/AiNotice'
import { EnrichedMarkdownText } from 'react-native-enriched-markdown'
import { colors, themed, resolveThemed } from '../../theme'
import { useGenreModel } from '../../ai/useGenreModel'
import { toNativePath, useLlamaRnLLM } from '../../ai/llama'
import { pickImages } from '../../utils/pickImage'
import { MARKDOWN_STYLE, stripThinking } from './Chat'
import {
  getHere,
  nearbyPlaces,
  useLocationPermission,
  usePlaceSetting,
} from '../../ai/place'
import * as Location from 'expo-location'

const PRESETS = ['what', 'read', 'translate']
const NEARBY_RADIUS = 500
const NEARBY_LIMIT = 6

// 質問に添える近くの名所（小さいモデルが読みやすいよう短く）
function nearbyHint(near, t) {
  if (!near?.list?.length) return ''
  const names = near.list.map((p) =>
    t('vision.place.item', { title: p.title, meters: p.meters }),
  )
  return t('vision.place.hint', {
    area: near.area ?? t('vision.place.unknownArea'),
    names: names.join(t('vision.place.sep')),
  })
}

export default function Vision() {
  useKeepAwake()
  const { t, i18n } = useTranslation()
  const lang = i18n.language?.startsWith('ja') ? 'ja' : 'en'
  const { models, model, select, status, downloaded } = useGenreModel(
    'vlm',
    'lfm2.5-vl-450m-q4km',
  )
  // 別の画面に移ったら解放する（タブの画面は残り続けるので、メモリを空けておく）
  const isFocused = useIsFocused()
  const llm = useLlamaRnLLM({ model, preventLoad: !downloaded || !isFocused })
  const [image, setImage] = useState(null)
  const [picking, setPicking] = useState(false) // 選んだ写真を読み込んでいるあいだ
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const [hidden, setHidden] = useState(false)
  const [placeSetting, setPlaceOn] = usePlaceSetting()
  // 📍 は、設定画面で位置を許可したあとだけ出す
  const locationOk = useLocationPermission().status === 'granted'
  const placeOn = placeSetting && locationOk
  // { from: 'photo' | 'here', area, list, loading, error }
  const [near, setNear] = useState(null)
  const nearIdRef = useRef(0)
  const askedRef = useRef('')
  const scrollRef = useRef(null)

  useEffect(() => {
    llm.configure({
      generationConfig: { enableThinking: false, maxNewTokens: 512 },
    })
  }, [llm.configure]) // eslint-disable-line react-hooks/exhaustive-deps

  // 撮った場所が写真にあればそこ、カメラで撮った直後なら現在地の近くを探す
  const lookAround = async (picked) => {
    const id = ++nearIdRef.current
    if (!picked.location && !picked.justTaken) {
      setNear({ noLocation: true })
      return
    }
    setNear({ loading: true })
    try {
      const from = picked.location ? 'photo' : 'here'
      const coords = picked.location ?? (await getHere({ lang }))
      const [addr] = picked.location
        ? await Location.reverseGeocodeAsync(coords).catch(() => [])
        : [null]
      const area = picked.location
        ? [addr?.city ?? addr?.subregion, addr?.district]
            .filter(Boolean)
            .join(lang === 'ja' ? '' : ', ') ||
          addr?.name ||
          null
        : coords.area
      const list = await nearbyPlaces(coords, {
        lang,
        radius: NEARBY_RADIUS,
        limit: NEARBY_LIMIT,
      })
      if (id === nearIdRef.current) setNear({ from, area, list })
    } catch (e) {
      if (id === nearIdRef.current) setNear({ error: e?.message ?? String(e) })
    }
  }

  const choose = async (source) => {
    setPicking(true)
    try {
      const [picked] = await pickImages({ source, withLocation: placeOn })
      if (picked) {
        if (source === 'camera') picked.justTaken = true
        setImage(picked)
        setAnswer('')
        nearIdRef.current += 1
        setNear(null)
        if (placeOn) lookAround(picked)
      }
    } catch (e) {
      setAnswer(`⚠️ ${e?.message ?? e}`)
    } finally {
      setPicking(false)
    }
  }

  const visionOk = llm.multimodal?.vision !== false
  // 近くの名所を探しているあいだは待つ（候補なしで聞いてしまわないように）
  const canAsk =
    llm.isReady &&
    !!image &&
    visionOk &&
    !llm.isGenerating &&
    !(placeOn && near?.loading)

  const togglePlace = async () => {
    const next = !placeOn
    const ok = await setPlaceOn(next)
    if (!ok) {
      setNear({ error: t('place.denied') })
      return
    }
    nearIdRef.current += 1
    setNear(null)
    if (next && image) lookAround(image)
  }

  const ask = async (text) => {
    const q = (text ?? question).trim()
    if (!q || !canAsk) return
    const hint = placeOn ? nearbyHint(near, t) : ''
    setAnswer('')
    setHidden(false)
    askedRef.current = q
    try {
      const reply = await llm.generate([
        {
          role: 'user',
          content: [
            { type: 'image_url', image_url: { url: toNativePath(image.uri) } },
            { type: 'text', text: hint ? `${q}\n\n${hint}` : q },
          ],
        },
      ])
      setAnswer(stripThinking(reply).trim())
    } catch (e) {
      setAnswer(`⚠️ ${e?.message ?? e}`)
    }
  }

  const shown = llm.isGenerating ? stripThinking(llm.response) : answer

  return (
    <ScreenTemplate edges={['right', 'left']}>
      <ModelPicker
        models={models}
        model={model}
        onSelect={select}
        status={status}
      />
      <ModelGate model={model} status={status} llm={llm} />
      <KeyboardAwareScrollView
        bottomOffset={16}
        ref={scrollRef}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() =>
          shown && scrollRef.current?.scrollToEnd({ animated: true })
        }
      >
        {picking ? (
          <View style={styles.placeholder} testID="vision-picking">
            <ActivityIndicator color={colors.purple} />
          </View>
        ) : image ? (
          <Image
            source={{ uri: image.uri }}
            style={styles.image}
            resizeMode="contain"
          />
        ) : (
          <View style={styles.placeholder}>
            <Text style={styles.placeholderText}>{t('vision.noImage')}</Text>
          </View>
        )}
        <View style={styles.row}>
          <Pressable
            testID="vision-library"
            onPress={() => choose('library')}
            disabled={picking}
            style={styles.secondary}
          >
            <Text style={styles.secondaryText}>{t('vision.library')}</Text>
          </Pressable>
          <Pressable
            testID="vision-camera"
            onPress={() => choose('camera')}
            disabled={picking}
            style={styles.secondary}
          >
            <Text style={styles.secondaryText}>{t('vision.camera')}</Text>
          </Pressable>
        </View>
        {locationOk && (
          <Pressable
            testID="vision-place"
            onPress={togglePlace}
            style={[styles.placeChip, placeOn && styles.placeChipOn]}
            accessibilityRole="switch"
            accessibilityState={{ checked: placeOn }}
          >
            <Text
              style={[styles.placeChipText, placeOn && styles.placeChipTextOn]}
            >
              📍 {t(placeOn ? 'vision.place.on' : 'vision.place.off')}
            </Text>
          </Pressable>
        )}
        {placeOn && image && near && (
          <View style={styles.near} testID="vision-nearby">
            {near.loading ? (
              <ActivityIndicator size="small" color={colors.purple} />
            ) : near.error ? (
              <Text style={styles.warn}>{near.error}</Text>
            ) : near.noLocation ? (
              <Text style={styles.nearList}>
                {t('vision.place.noLocation')}
              </Text>
            ) : (
              <>
                <Text style={styles.nearHead}>
                  {t(
                    near.from === 'photo'
                      ? 'vision.place.fromPhoto'
                      : 'vision.place.fromHere',
                    {
                      area: near.area ?? t('vision.place.unknownArea'),
                    },
                  )}
                </Text>
                <Text style={styles.nearList}>
                  {near.list.length
                    ? near.list
                        .map((p) =>
                          t('vision.place.item', {
                            title: p.title,
                            meters: p.meters,
                          }),
                        )
                        .join(t('vision.place.sep'))
                    : t('vision.place.none')}
                </Text>
                <Text style={styles.nearNote}>🌐 {t('vision.place.note')}</Text>
              </>
            )}
          </View>
        )}
        {llm.isReady && !visionOk && (
          <Text style={styles.warn}>{t('vision.noVision')}</Text>
        )}
        <View style={styles.presets}>
          {[
            ...(placeOn && near?.list?.length ? ['where'] : []),
            ...PRESETS,
          ].map((p) => (
            <Pressable
              key={p}
              testID={`vision-preset-${p}`}
              disabled={!canAsk}
              onPress={() => {
                const q = t(`vision.presets.${p}`)
                setQuestion(q)
                ask(q)
              }}
              style={[styles.chip, !canAsk && styles.disabled]}
            >
              <Text style={styles.chipText}>{t(`vision.presets.${p}`)}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.row}>
          <TextInput
            testID="vision-input"
            style={styles.input}
            value={question}
            onChangeText={setQuestion}
            placeholder={t('vision.placeholder')}
            placeholderTextColor={colors.grayPrimary}
            onSubmitEditing={() => ask()}
            returnKeyType="send"
          />
          {llm.isGenerating ? (
            <Pressable
              onPress={llm.interrupt}
              style={[styles.primary, styles.stop]}
            >
              <Text style={styles.primaryText}>{t('common.stop')}</Text>
            </Pressable>
          ) : (
            <Pressable
              testID="vision-ask"
              onPress={() => ask()}
              disabled={!canAsk || !question.trim()}
              style={[
                styles.primary,
                (!canAsk || !question.trim()) && styles.disabled,
              ]}
            >
              <Text style={styles.primaryText}>{t('vision.ask')}</Text>
            </Pressable>
          )}
        </View>
        {(llm.isGenerating || !!shown) && (
          <ReplyAvatar active={llm.isGenerating} />
        )}
        {llm.isGenerating && !shown && (
          <View
            style={[styles.answer, styles.thinkingRow]}
            testID="vision-thinking"
          >
            <ActivityIndicator color={colors.purple} />
            <Text style={styles.thinkingText}>{t('vision.thinking')}</Text>
          </View>
        )}
        {!!shown && (
          <View style={styles.answer}>
            {hidden ? (
              <ReportedNote />
            ) : (
              // モデルの答えは Markdown（太字、箇条書き）で返ってくることが多い
              <View testID="vision-answer">
                <EnrichedMarkdownText
                  markdown={shown}
                  markdownStyle={resolveThemed(VISION_MARKDOWN)}
                />
              </View>
            )}
            {!llm.isGenerating && !hidden && (
              <View style={styles.actions}>
                <CopyButton testID="vision-copy" text={answer} />
                <ReportButton
                  testID="vision-report"
                  getReport={() => ({
                    screen: 'vision',
                    kind: 'text',
                    output: answer,
                    input: askedRef.current,
                    model,
                  })}
                  onReported={() => setHidden(true)}
                />
              </View>
            )}
          </View>
        )}
        {!!shown && <AiNotice />}
      </KeyboardAwareScrollView>
      <MetricsBar loadMs={llm.loadMs} stats={llm.lastStats} />
    </ScreenTemplate>
  )
}

// 話すの Markdown の見た目を、この画面の文字の大きさ（16）に合わせる
const VISION_MARKDOWN = themed(() => {
  const base = resolveThemed(MARKDOWN_STYLE)
  return {
    ...base,
    paragraph: { ...base.paragraph, fontSize: 16, lineHeight: 23 },
    list: { ...base.list, fontSize: 16, lineHeight: 23 },
  }
})

const styles = themed((colors) => StyleSheet.create({
  thinkingRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  thinkingText: { fontSize: 14, color: colors.grayPrimary },
  scroll: { padding: 12, gap: 10 },
  image: {
    width: '100%',
    height: 240,
    borderRadius: 12,
    backgroundColor: colors.graySixth,
  },
  placeholder: {
    height: 180,
    borderRadius: 12,
    backgroundColor: colors.graySixth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderText: { color: colors.grayPrimary },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  secondary: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.graySixth,
  },
  secondaryText: { fontWeight: '600', color: colors.accentText },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: colors.lightGrayPurple,
  },
  chipText: { fontSize: 13, color: colors.accentText, fontWeight: '600' },
  input: {
    flex: 1,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.graySixth,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  primary: {
    height: 42,
    paddingHorizontal: 16,
    borderRadius: 21,
    justifyContent: 'center',
    backgroundColor: colors.darkPurple,
  },
  primaryText: { color: colors.white, fontWeight: '600' },
  stop: { backgroundColor: colors.pink },
  disabled: { opacity: 0.35 },
  warn: { color: colors.redSecondary, fontSize: 13 },
  placeChip: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: colors.graySixth,
  },
  placeChipOn: { backgroundColor: colors.darkPurple },
  placeChipText: { fontSize: 13, fontWeight: '600', color: colors.accentText },
  placeChipTextOn: { color: colors.white },
  near: {
    borderRadius: 12,
    backgroundColor: colors.graySixth,
    padding: 10,
    gap: 4,
  },
  nearHead: { fontSize: 13, fontWeight: '600', color: colors.accentText },
  nearList: { fontSize: 13, lineHeight: 19, color: colors.black },
  nearNote: { fontSize: 11, color: colors.grayPrimary },
  answer: {
    borderRadius: 12,
    backgroundColor: colors.lightGrayPurple,
    padding: 12,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 16,
    marginTop: 6,
  },
}))
