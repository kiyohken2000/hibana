// 「これ何？」: 写真に質問する（VLM）。画像を読む時間は「最初の出力まで」に出る。
import React, { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useTranslation } from 'react-i18next'
import { useIsFocused } from '@react-navigation/native'
import { useKeepAwake } from 'expo-keep-awake'
import ScreenTemplate from '../../components/ScreenTemplate'
import ModelPicker from '../../components/ai/ModelPicker'
import ModelGate from '../../components/ai/ModelGate'
import MetricsBar from '../../components/ai/MetricsBar'
import ReportButton, { ReportedNote } from '../../components/ai/ReportButton'
import CopyButton from '../../components/ai/CopyButton'
import AiNotice from '../../components/ai/AiNotice'
import { colors } from '../../theme'
import { useGenreModel } from '../../ai/useGenreModel'
import { toNativePath, useLlamaRnLLM } from '../../ai/llama'
import { pickImages } from '../../utils/pickImage'
import { stripThinking } from './Chat'

const PRESETS = ['what', 'read', 'translate']

export default function Vision() {
  useKeepAwake()
  const { t } = useTranslation()
  const { models, model, select, status, downloaded } = useGenreModel(
    'vlm',
    'lfm2.5-vl-450m-q4km',
  )
  // 別の画面に移ったら解放する（タブの画面は残り続けるので、メモリを空けておく）
  const isFocused = useIsFocused()
  const llm = useLlamaRnLLM({ model, preventLoad: !downloaded || !isFocused })
  const [image, setImage] = useState(null)
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const [hidden, setHidden] = useState(false)
  const askedRef = useRef('')
  const scrollRef = useRef(null)

  useEffect(() => {
    llm.configure({
      generationConfig: { enableThinking: false, maxNewTokens: 512 },
    })
  }, [llm.configure]) // eslint-disable-line react-hooks/exhaustive-deps

  const choose = async (source) => {
    try {
      const [picked] = await pickImages({ source })
      if (picked) {
        setImage(picked)
        setAnswer('')
      }
    } catch (e) {
      setAnswer(`⚠️ ${e?.message ?? e}`)
    }
  }

  const visionOk = llm.multimodal?.vision !== false
  const canAsk = llm.isReady && !!image && visionOk && !llm.isGenerating

  const ask = async (text) => {
    const q = (text ?? question).trim()
    if (!q || !canAsk) return
    setAnswer('')
    setHidden(false)
    askedRef.current = q
    try {
      const reply = await llm.generate([
        {
          role: 'user',
          content: [
            { type: 'image_url', image_url: { url: toNativePath(image.uri) } },
            { type: 'text', text: q },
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
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() =>
          shown && scrollRef.current?.scrollToEnd({ animated: true })
        }
      >
        {image ? (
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
            style={styles.secondary}
          >
            <Text style={styles.secondaryText}>{t('vision.library')}</Text>
          </Pressable>
          <Pressable
            testID="vision-camera"
            onPress={() => choose('camera')}
            style={styles.secondary}
          >
            <Text style={styles.secondaryText}>{t('vision.camera')}</Text>
          </Pressable>
        </View>
        {llm.isReady && !visionOk && (
          <Text style={styles.warn}>{t('vision.noVision')}</Text>
        )}
        <View style={styles.presets}>
          {PRESETS.map((p) => (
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
            placeholderTextColor={colors.grayThird}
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
              <Text testID="vision-answer" style={styles.answerText} selectable>
                {shown}
              </Text>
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
      </ScrollView>
      <MetricsBar loadMs={llm.loadMs} stats={llm.lastStats} />
    </ScreenTemplate>
  )
}

const styles = StyleSheet.create({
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
  secondaryText: { fontWeight: '600', color: colors.darkPurple },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: colors.lightGrayPurple,
  },
  chipText: { fontSize: 13, color: colors.darkPurple, fontWeight: '600' },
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
  answerText: { fontSize: 16, lineHeight: 23, color: colors.black },
})
