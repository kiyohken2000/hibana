// 「訳す」: 2 欄の翻訳。翻訳専用の小さいモデルと、ふつうのテキスト生成モデルを選べる。
// 写真の文字も訳せる。選んだモデル（既定は PP-OCRv6）で読んで原文の欄に入れ、そのまま訳す（読み違いは欄で直せる）。
// 下に各国のニュース（RSS の見出しと要約）を並べ、押すとすぐに訳す。
import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  ActivityIndicator,
  Image,
  Keyboard,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { useTranslation } from 'react-i18next'
import { useIsFocused, useNavigation } from '@react-navigation/native'
import { Ionicons } from '@expo/vector-icons'
import { useKeepAwake } from 'expo-keep-awake'
import { Asset } from 'expo-asset'
import * as ImagePicker from 'expo-image-picker'
import CopyButton from '../../components/ai/CopyButton'
import AiNotice from '../../components/ai/AiNotice'
import ScreenTemplate from '../../components/ScreenTemplate'
import ReplyAvatar from '../../components/ai/ReplyAvatar'
import ModelPicker from '../../components/ai/ModelPicker'
import ModelGate from '../../components/ai/ModelGate'
import MetricsBar from '../../components/ai/MetricsBar'
import { colors, themed } from '../../theme'
import { useGenreModel } from '../../ai/useGenreModel'
import { useLlamaRnLLM } from '../../ai/llama'
import { OCR_LONG_EDGE } from '../../ai/executorch/ocr'
import {
  DEFAULT_READER_ID,
  isVlmReader,
  readerIds,
  usePhotoReader,
} from '../../ai/photoReader'
import { pickImages } from '../../utils/pickImage'
import { stripThinking } from './Chat'
import { useNews } from '../../news/useNews'
import ReportButton, { ReportedNote } from '../../components/ai/ReportButton'

// 訳す先の言語。プロンプトには英語の名前を入れる（Hy-MT の推奨の書き方）
export const TARGETS = [
  { code: 'ja', name: 'Japanese' },
  { code: 'en', name: 'English' },
  { code: 'zh', name: 'Chinese' },
  { code: 'ko', name: 'Korean' },
  { code: 'fr', name: 'French' },
  { code: 'es', name: 'Spanish' },
  { code: 'de', name: 'German' },
]

// Hy-MT の中国語以外どうしの書き方。汎用モデルでもそのまま通じる
export const translationPrompt = (text, targetName) =>
  `Translate the following segment into ${targetName}, without additional explanation.\n\n${text}`

// 日本語が多ければ英語へ、そうでなければ日本語へ
const guessTarget = (text) => {
  const jp = (text.match(/[぀-ヿ一-鿿]/g) ?? []).length
  return jp > text.length * 0.2 ? 'en' : 'ja'
}

// 写真の文字は、ふつう端末の言語に訳したい。端末が日本語で、かなが混じる文（日本語）なら英語へ。
// 漢字だけでは決めない（中国語の看板を日本語と取り違えないように）
const photoTarget = (text, ui) => {
  const kana = (text.match(/[ぁ-ヿ]/g) ?? []).length
  return ui === 'ja' && kana > text.length * 0.1 ? 'en' : ui
}

// 見本の写真（すべて架空）
const PHOTO_SAMPLES = [
  { key: 'en', image: require('../../../assets/samples/menu-en.jpg') },
  { key: 'zh', image: require('../../../assets/samples/notice-zh.jpg') },
  { key: 'ja', image: require('../../../assets/samples/notice-ja.jpg') },
]

// 言語のボタンは見た目 36pt。上下に 4pt ずつ広げて、押せる範囲を 44pt にする
const CHIP_SLOP = { top: 4, bottom: 4 }

const PHOTO_ICONS = { camera: 'camera', library: 'images' }

const timeAgo = (time, t) => {
  if (!time) return ''
  const min = Math.max(0, Math.round((Date.now() - time) / 60000))
  if (min < 60) return t('translate.minutesAgo', { count: min })
  const h = Math.round(min / 60)
  if (h < 48) return t('translate.hoursAgo', { count: h })
  return t('translate.daysAgo', { count: Math.round(h / 24) })
}

function NewsRow({ item, selected, onPress, large, first, t }) {
  return (
    <Pressable
      testID={`news-${item.feedId ?? item.id}`}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.news,
        (selected || pressed) && styles.newsOn,
      ]}
    >
      {!first && <View style={styles.newsLine} />}
      <Text style={styles.newsMeta}>
        {item.flag} {t(`translate.lang.${item.lang}`)}
        {item.source ? ` · ${item.source}` : ''}
        {item.time ? ` · ${timeAgo(item.time, t)}` : ''}
      </Text>
      <Text style={styles.newsTitle} numberOfLines={large ? undefined : 2}>
        {item.title}
      </Text>
    </Pressable>
  )
}

export default function Translate() {
  useKeepAwake()
  const { t, i18n } = useTranslation()
  // この画面だけ、ヘッダーも Apple 風の地の色と青にする
  const navigation = useNavigation()
  useLayoutEffect(() => {
    navigation.setOptions({
      headerTintColor: colors.iosBlue,
      headerStyle: {
        backgroundColor: colors.iosGround,
        elevation: 0,
        shadowOpacity: 0,
      },
    })
  }, [navigation])
  const { models, model, select, status, downloaded } = useGenreModel(
    ['translate', 'text'],
    'hy-mt3-1.8b-q4km',
  )
  // 別の画面に移ったら解放する（タブの画面は残り続けるので、メモリを空けておく）
  const isFocused = useIsFocused()
  // 写真を読むモデル。翻訳のモデルとは別に選んで覚える
  const only = useMemo(readerIds, [])
  const reader = useGenreModel(['ocr', 'vlm'], DEFAULT_READER_ID, {
    only,
    prefKey: 'photo-reader',
    preferDownloaded: false,
  })
  // 読んでいるあいだだけある: { uri, model, shared }
  const [job, setJob] = useState(null)
  const shared =
    isVlmReader(reader.model) && reader.model.id === model?.id && downloaded
  // 別の VLM で読むあいだは、翻訳のモデルを外してメモリを空ける
  const paused = isVlmReader(job?.model) && !job.shared
  const llm = useLlamaRnLLM({
    model,
    preventLoad: !downloaded || !isFocused || paused,
  })
  const news = useNews()
  const scrollRef = useRef(null)
  const newsYRef = useRef(0)
  // 訳し始めたら訳文が見える位置まで送る。原文の欄の高さがあとから変わっても合わせ、指で動かしたらやめる
  const actionsYRef = useRef(0)
  const followRef = useRef(false)
  const showOutput = () =>
    scrollRef.current?.scrollTo({
      y: Math.max(0, actionsYRef.current - 8),
      animated: true,
    })
  // 文字を大きくしているときは、横に並べたものを縦に積む
  const large = useWindowDimensions().fontScale > 1.4
  const [source, setSource] = useState('')
  const [target, setTarget] = useState(null)
  const [output, setOutput] = useState('')
  // 通報して隠したか。訳し直すと戻す
  const [hidden, setHidden] = useState(false)
  const lastInputRef = useRef('')
  const [charsPerSec, setCharsPerSec] = useState(null)
  const [article, setArticle] = useState(null)
  const [langFilter, setLangFilter] = useState(null)
  // 訳す先を自分で選んだか（選んでいれば、写真を読んでも変えない）
  const [targetChosen, setTargetChosen] = useState(false)
  const ui = i18n.language?.startsWith('ja') ? 'ja' : 'en'
  // { uri, display }。read は { lines, ms, name } | { empty } | { error }
  const [photo, setPhoto] = useState(null)
  const [read, setRead] = useState(null)
  const [photoBusy, setPhotoBusy] = useState(false)
  // 写真の文字を読み終えて、翻訳モデルの準備を待っているか
  const [pending, setPending] = useState(false)

  const effectiveTarget = target ?? guessTarget(source)

  const run = async (text = source, targetCode = effectiveTarget) => {
    const input = text.trim()
    if (!input || !llm.isReady || llm.isGenerating || job) return
    // 写真を読むのに使い回したあとかもしれないので、毎回設定し直す
    llm.configure({
      generationConfig: { enableThinking: false, maxNewTokens: 1024 },
    })
    const name = TARGETS.find((x) => x.code === targetCode)?.name ?? 'English'
    setOutput('')
    setHidden(false)
    lastInputRef.current = input
    setCharsPerSec(null)
    const startedAt = Date.now()
    Keyboard.dismiss()
    followRef.current = true
    showOutput()
    try {
      const reply = stripThinking(
        await llm.generate([
          { role: 'user', content: translationPrompt(input, name) },
        ]),
      ).trim()
      setOutput(reply)
      const sec = (Date.now() - startedAt) / 1000
      if (sec > 0) setCharsPerSec(reply.length / sec)
    } catch (e) {
      setOutput(`⚠️ ${e?.message ?? e}`)
    } finally {
      followRef.current = false
    }
  }

  // 翻訳モデルを読み込み終えたら訳す（写真を読んだあとにモデルを落としたときも、ここで続ける）
  useEffect(() => {
    if (!pending || job || !llm.isReady || llm.isGenerating) return
    setPending(false)
    run()
  }, [pending, job, llm.isReady, llm.isGenerating]) // eslint-disable-line react-hooks/exhaustive-deps

  // 写真があり、読み取りのモデルもそろったら読む（いま落としたときも、読み取りのモデルを替えたときも）
  useEffect(() => {
    if (!photo || !reader.downloaded || !reader.model) {
      setJob(null)
      return
    }
    setRead(null)
    setPending(false)
    // 前に読んだ文字と訳を残さない（読めなかったときに、前の結果と取り違えないように）
    setSource('')
    setOutput('')
    setJob({ uri: photo.uri, model: reader.model, shared })
  }, [photo, reader.model?.id, reader.downloaded]) // eslint-disable-line react-hooks/exhaustive-deps

  // 読んでいる途中で翻訳のモデルを替えたら、使い回せるかを決め直して読み直す
  useEffect(() => {
    setJob((now) => (now && now.shared !== shared ? { ...now, shared } : now))
  }, [shared])

  const reading = usePhotoReader({
    job,
    llm,
    isFocused,
    onDone: ({ text, lines, readMs }) => {
      setJob(null)
      if (!text) {
        setRead({ empty: true })
        return
      }
      setRead({ lines, ms: readMs, name: job.model.displayName })
      setSource(text)
      setOutput('')
      if (!targetChosen) setTarget(photoTarget(text, ui))
      setPending(true)
    },
    onError: (e) => {
      setJob(null)
      setRead({
        error:
          e?.message === 'NO_VISION'
            ? t('vision.noVision')
            : e?.message ?? String(e),
      })
    },
  })

  const showPhoto = (next) => {
    setPhoto(next)
    setRead(null)
    setPending(false)
    setArticle(null)
    setSource('')
    setOutput('')
    setHidden(false)
    setCharsPerSec(null)
  }

  const choosePhoto = async (from) => {
    setPhotoBusy(true)
    try {
      const [picked] = await pickImages({
        source: from,
        longEdge: OCR_LONG_EDGE,
      })
      if (picked) {
        showPhoto({ uri: picked.uri, display: { uri: picked.uri } })
      } else if (from === 'camera') {
        const perm = await ImagePicker.getCameraPermissionsAsync()
        if (!perm.granted) setRead({ error: t('translate.cameraDenied') })
      }
    } catch (e) {
      setRead({ error: e?.message ?? String(e) })
    } finally {
      setPhotoBusy(false)
    }
  }

  const trySample = async (sample) => {
    setPhotoBusy(true)
    try {
      const asset = Asset.fromModule(sample.image)
      await asset.downloadAsync()
      showPhoto({ uri: asset.localUri ?? asset.uri, display: sample.image })
    } catch (e) {
      setRead({ error: e?.message ?? String(e) })
    } finally {
      setPhotoBusy(false)
    }
  }

  const photoLocked = photoBusy || !!job || llm.isGenerating

  // ニュースを選ぶと、見出しと要約を入れて、すぐに端末の言語へ訳す（同じ言語なら英語か日本語へ）
  const pickNews = (item) => {
    if (llm.isGenerating) return
    const to = item.lang === ui ? (ui === 'ja' ? 'en' : 'ja') : ui
    const text = item.summary ? `${item.title}\n\n${item.summary}` : item.title
    setArticle(item)
    setPhoto(null)
    setRead(null)
    setPending(false)
    setTargetChosen(false)
    setSource(text)
    setTarget(to)
    scrollRef.current?.scrollTo({ y: 0, animated: true })
    setPending(true) // モデルの準備ができていれば、すぐに訳す
  }

  // 写真を読むのに翻訳のモデルを使い回しているときは、訳しているわけではない
  const translating = llm.isGenerating && !job
  const shown = translating ? stripThinking(llm.response) : output
  const langs = [...new Set(news.items.map((it) => it.lang))]
  const listed = news.items.filter(
    (it) => !langFilter || it.lang === langFilter,
  )

  return (
    <ScreenTemplate edges={['right', 'left']} style={styles.ground}>
      <KeyboardAwareScrollView
        bottomOffset={16}
        ref={scrollRef}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        onScrollBeginDrag={() => {
          followRef.current = false
        }}
      >
        <View style={styles.group}>
          <ModelPicker
            row
            models={models}
            model={model}
            onSelect={select}
            status={status}
          />
          <View style={styles.line} />
          <ModelPicker
            row
            testID="reader-picker"
            label={t('translate.reader')}
            models={reader.models}
            model={reader.model}
            onSelect={reader.select}
            status={reader.status}
          />
        </View>
        {!paused && <ModelGate ios model={model} status={status} llm={llm} />}
        <View style={[styles.photoButtons, large && styles.stack]}>
          {['camera', 'library'].map((from) => (
            <Pressable
              key={from}
              testID={`translate-${from}`}
              accessibilityRole="button"
              onPress={() => choosePhoto(from)}
              disabled={photoLocked}
              style={({ pressed }) => [
                styles.photoButton,
                large && styles.stacked,
                photoLocked && styles.disabled,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name={PHOTO_ICONS[from]}
                size={24}
                color={colors.iosBlue}
              />
              <Text style={styles.photoButtonText}>
                {t(`translate.${from}`)}
              </Text>
            </Pressable>
          ))}
          {/* ニュースは下のほうにあって気づきにくいので、上から飛べるようにする */}
          <Pressable
            testID="translate-news"
            accessibilityRole="button"
            onPress={() =>
              scrollRef.current?.scrollTo({
                y: newsYRef.current,
                animated: true,
              })
            }
            style={({ pressed }) => [
              styles.photoButton,
              large && styles.stacked,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="newspaper" size={24} color={colors.iosBlue} />
            <Text style={styles.photoButtonText}>
              {t('translate.newsButton')}
            </Text>
          </Pressable>
        </View>
        {photo ? (
          <View>
            <Image
              testID="translate-photo"
              accessible
              accessibilityRole="image"
              accessibilityLabel={t('translate.photo')}
              source={photo.display}
              style={styles.photo}
              resizeMode="contain"
            />
            <Pressable
              testID="translate-photo-remove"
              accessibilityRole="button"
              onPress={() => {
                setPhoto(null)
                setRead(null)
                setPending(false)
              }}
              hitSlop={8}
            >
              <Text style={styles.link}>{t('translate.removePhoto')}</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.sampleBox}>
            <Text style={styles.groupTitle}>{t('translate.samples')}</Text>
            <View style={[styles.samples, large && styles.stack]}>
              {PHOTO_SAMPLES.map((s) => (
                <Pressable
                  key={s.key}
                  testID={`translate-sample-${s.key}`}
                  accessibilityRole="button"
                  onPress={() => trySample(s)}
                  disabled={photoLocked}
                  style={({ pressed }) => [
                    styles.sample,
                    large && styles.stacked,
                    photoLocked && styles.disabled,
                    pressed && styles.pressed,
                  ]}
                >
                  <Image
                    source={s.image}
                    style={styles.sampleImage}
                    resizeMode="cover"
                  />
                  <Text
                    style={styles.sampleText}
                    numberOfLines={large ? undefined : 1}
                  >
                    {t(`translate.sample.${s.key}`)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}
        {!!photo && !!reader.model && !reader.downloaded && (
          <View style={styles.ocrGate}>
            <Text style={styles.newsMeta}>{t('translate.ocrNeeded')}</Text>
            <ModelGate ios model={reader.model} status={reader.status} />
          </View>
        )}
        {!!job && (
          <View style={styles.readRow}>
            <ActivityIndicator size="small" color={colors.iosLabel2} />
            <Text style={[styles.readNote, styles.flex]}>
              {reading.loading
                ? t('gate.loading', { name: job.model.displayName })
                : t('translate.reading')}
            </Text>
            <Pressable
              testID="translate-read-cancel"
              accessibilityRole="button"
              onPress={() => setJob(null)}
              hitSlop={8}
            >
              <Text style={styles.link}>{t('translate.cancelRead')}</Text>
            </Pressable>
          </View>
        )}
        {(read?.empty || read?.error) && (
          <Text testID="translate-read-failed" style={styles.readNote}>
            {read.empty ? t('translate.noText') : `⚠️ ${read.error}`}
          </Text>
        )}
        <TextInput
          testID="translate-input"
          style={[styles.box, styles.input]}
          value={source}
          onChangeText={(v) => {
            setSource(v)
            setArticle(null)
            setPending(false) // 直している途中で勝手に訳さない
          }}
          placeholder={t('translate.placeholder')}
          placeholderTextColor={colors.iosLabel2}
          accessibilityLabel={t('translate.placeholder')}
          multiline
        />
        {read?.lines > 0 && (
          <Text testID="translate-read-done" style={styles.readNote}>
            {t('translate.readDone', {
              model: read.name,
              lines: read.lines,
              time:
                read.ms < 1000
                  ? `${read.ms} ms`
                  : `${(read.ms / 1000).toFixed(1)} s`,
            })}
          </Text>
        )}
        {!!article?.link && (
          <Pressable
            accessibilityRole="link"
            onPress={() => Linking.openURL(article.link).catch(() => {})}
            hitSlop={6}
          >
            <Text style={styles.link} numberOfLines={large ? undefined : 1}>
              {t('translate.openOriginal', { source: article.source })}
            </Text>
          </Pressable>
        )}
        <View style={styles.targets}>
          <Text style={styles.arrow} aria-hidden>
            →
          </Text>
          {TARGETS.map((x) => (
            <Pressable
              key={x.code}
              testID={`target-${x.code}`}
              accessibilityRole="button"
              accessibilityLabel={t('translate.targetLabel', {
                lang: t(`translate.lang.${x.code}`),
              })}
              accessibilityState={{ selected: effectiveTarget === x.code }}
              hitSlop={CHIP_SLOP}
              onPress={() => {
                const off = x.code === target
                setTarget(off ? null : x.code)
                setTargetChosen(!off)
              }}
              style={[styles.chip, effectiveTarget === x.code && styles.chipOn]}
            >
              <Text
                style={[
                  styles.chipText,
                  effectiveTarget === x.code && styles.chipTextOn,
                ]}
              >
                {t(`translate.lang.${x.code}`)}
              </Text>
            </Pressable>
          ))}
        </View>
        <View
          style={styles.actions}
          onLayout={(e) => {
            actionsYRef.current = e.nativeEvent.layout.y
            if (followRef.current) showOutput()
          }}
        >
          {translating ? (
            <Pressable
              testID="translate-stop"
              accessibilityRole="button"
              onPress={llm.interrupt}
              style={[styles.button, styles.stop]}
            >
              <Text style={styles.buttonText}>{t('common.stop')}</Text>
            </Pressable>
          ) : (
            <Pressable
              testID="translate-run"
              accessibilityRole="button"
              onPress={() => run()}
              disabled={!llm.isReady || !!job || !source.trim()}
              style={[
                styles.button,
                (!llm.isReady || !!job || !source.trim()) && styles.disabled,
              ]}
            >
              <Text style={styles.buttonText}>{t('translate.run')}</Text>
            </Pressable>
          )}
        </View>
        <ReplyAvatar active={translating} />
        <View style={[styles.box, styles.output]}>
          {hidden ? (
            <ReportedNote />
          ) : translating && !shown ? (
            <ActivityIndicator
              testID="translate-thinking"
              color={colors.iosLabel2}
              style={styles.thinking}
            />
          ) : (
            <Text
              testID="translate-output"
              style={styles.outputText}
              selectable
            >
              {shown || ' '}
            </Text>
          )}
          {!!output && !translating && !hidden && (
            <View style={styles.outputActions}>
              <ReportButton
                testID="translate-report"
                getReport={() => ({
                  screen: 'translate',
                  kind: 'text',
                  output,
                  input: lastInputRef.current,
                  model,
                })}
                onReported={() => setHidden(true)}
              />
              <CopyButton testID="translate-copy" text={output} />
            </View>
          )}
        </View>
        {!!output && <AiNotice />}

        <View
          style={styles.newsHeader}
          onLayout={(e) => {
            newsYRef.current = e.nativeEvent.layout.y
          }}
        >
          <Text style={styles.sectionTitle}>{t('translate.news')}</Text>
          {news.loading ? (
            <ActivityIndicator size="small" color={colors.iosLabel2} />
          ) : (
            <Pressable
              testID="news-refresh"
              accessibilityRole="button"
              onPress={news.refresh}
              hitSlop={8}
            >
              <Text style={styles.link}>{t('translate.refresh')}</Text>
            </Pressable>
          )}
        </View>
        <Text style={styles.newsNote}>
          {news.usingSamples
            ? t('translate.samplesNote')
            : news.fetchedAt
            ? t('translate.newsNote', { time: timeAgo(news.fetchedAt, t) })
            : t('translate.newsLoading')}
        </Text>
        {langs.length > 1 && (
          <View style={styles.targets}>
            {[null, ...langs].map((code) => (
              <Pressable
                key={code ?? 'all'}
                accessibilityRole="button"
                accessibilityState={{ selected: langFilter === code }}
                hitSlop={CHIP_SLOP}
                onPress={() => setLangFilter(code)}
                style={[styles.chip, langFilter === code && styles.chipOn]}
              >
                <Text
                  style={[
                    styles.chipText,
                    langFilter === code && styles.chipTextOn,
                  ]}
                >
                  {code ? t(`translate.lang.${code}`) : t('translate.all')}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
        <View style={styles.group}>
          {listed.map((item, i) => (
            <NewsRow
              key={item.id}
              item={item}
              first={i === 0}
              large={large}
              t={t}
              selected={article?.id === item.id}
              onPress={() => pickNews(item)}
            />
          ))}
        </View>
      </KeyboardAwareScrollView>
      <MetricsBar
        ios
        loadMs={llm.loadMs}
        stats={llm.lastStats}
        rate={charsPerSec}
        rateUnit={t('metrics.charsPerSec')}
      />
    </ScreenTemplate>
  )
}

const styles = themed((colors) =>
  StyleSheet.create({
    ground: { backgroundColor: colors.iosGround },
    scroll: {
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 24,
      gap: 14,
    },
    // 角丸のまとまり。中の行は線で区切る
    group: {
      borderRadius: 22,
      backgroundColor: colors.iosCell,
      overflow: 'hidden',
    },
    line: {
      height: StyleSheet.hairlineWidth,
      marginLeft: 16,
      backgroundColor: colors.iosSeparator,
    },
    groupTitle: {
      fontSize: 13,
      color: colors.iosLabel2,
      paddingHorizontal: 16,
    },
    photoButtons: { flexDirection: 'row', gap: 10 },
    photoButton: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      paddingVertical: 12,
      borderRadius: 22,
      backgroundColor: colors.iosCell,
    },
    photoButtonText: {
      textAlign: 'center',
      fontSize: 13,
      fontWeight: '500',
      color: colors.iosBlue,
    },
    // 縦に積むとき。flex: 1 のままだと高さがつぶれる
    stack: { flexDirection: 'column' },
    stacked: { flex: 0 },
    photo: {
      width: '100%',
      height: 220,
      borderRadius: 22,
      backgroundColor: colors.iosCell,
      marginBottom: 8,
    },
    sampleBox: { gap: 8 },
    samples: { flexDirection: 'row', gap: 10 },
    sample: {
      flex: 1,
      borderRadius: 16,
      overflow: 'hidden',
      backgroundColor: colors.iosCell,
    },
    sampleImage: { width: '100%', height: 84 },
    sampleText: {
      fontSize: 12,
      color: colors.black,
      textAlign: 'center',
      paddingVertical: 8,
      paddingHorizontal: 4,
    },
    flex: { flex: 1 },
    ocrGate: { gap: 8 },
    readRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 16,
    },
    readNote: {
      flexShrink: 1,
      fontSize: 13,
      lineHeight: 18,
      color: colors.iosLabel2,
    },
    thinking: { alignSelf: 'flex-start', marginVertical: 2 },
    pressed: { opacity: 0.5 },
    link: { fontSize: 15, color: colors.iosBlue },
    newsHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 14,
      paddingHorizontal: 4,
    },
    sectionTitle: { fontSize: 22, fontWeight: '700', color: colors.black },
    newsNote: {
      fontSize: 13,
      lineHeight: 18,
      color: colors.iosLabel2,
      marginTop: -8,
      paddingHorizontal: 4,
    },
    news: { paddingHorizontal: 16, paddingVertical: 12 },
    newsLine: {
      position: 'absolute',
      top: 0,
      left: 16,
      right: 0,
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.iosSeparator,
    },
    newsOn: { backgroundColor: colors.iosFill },
    newsMeta: { fontSize: 12, color: colors.iosLabel2, marginBottom: 3 },
    newsTitle: {
      fontSize: 17,
      fontWeight: '600',
      color: colors.black,
      lineHeight: 22,
    },
    box: { borderRadius: 22, backgroundColor: colors.iosCell, padding: 16 },
    input: {
      minHeight: 120,
      paddingTop: 16,
      fontSize: 17,
      color: colors.black,
      textAlignVertical: 'top',
    },
    output: { minHeight: 120 },
    outputText: { fontSize: 17, lineHeight: 24, color: colors.black },
    outputActions: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      alignItems: 'center',
      gap: 16,
      marginTop: 8,
    },
    targets: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      columnGap: 8,
      rowGap: 8,
    },
    arrow: { fontSize: 16, color: colors.iosLabel2, marginRight: 2 },
    chip: {
      minHeight: 36,
      justifyContent: 'center',
      paddingHorizontal: 14,
      paddingVertical: 5,
      borderRadius: 18,
      backgroundColor: colors.iosFill,
    },
    chipOn: { backgroundColor: colors.iosBlue },
    chipText: { fontSize: 15, color: colors.black },
    chipTextOn: { color: colors.white, fontWeight: '600' },
    actions: { flexDirection: 'row' },
    button: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 50,
      borderRadius: 25,
      backgroundColor: colors.iosBlue,
    },
    stop: { backgroundColor: colors.iosRed },
    disabled: { opacity: 0.35 },
    buttonText: { color: colors.white, fontWeight: '600', fontSize: 17 },
  }),
)
