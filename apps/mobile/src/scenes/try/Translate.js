// 「訳す」: 2 欄の翻訳。翻訳専用の小さいモデルと、ふつうのテキスト生成モデルを選べる。
// 下に各国のニュース（RSS の見出しと要約）を並べ、押すとすぐに訳す。
import React, { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Linking,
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

const timeAgo = (time, t) => {
  if (!time) return ''
  const min = Math.max(0, Math.round((Date.now() - time) / 60000))
  if (min < 60) return t('translate.minutesAgo', { count: min })
  const h = Math.round(min / 60)
  if (h < 48) return t('translate.hoursAgo', { count: h })
  return t('translate.daysAgo', { count: Math.round(h / 24) })
}

function NewsRow({ item, selected, onPress, t }) {
  return (
    <Pressable
      testID={`news-${item.feedId ?? item.id}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.news,
        selected && styles.newsOn,
        pressed && styles.pressed,
      ]}
    >
      <Text style={styles.newsMeta}>
        {item.flag} {t(`translate.lang.${item.lang}`)}
        {item.source ? ` · ${item.source}` : ''}
        {item.time ? ` · ${timeAgo(item.time, t)}` : ''}
      </Text>
      <Text style={styles.newsTitle} numberOfLines={2}>
        {item.title}
      </Text>
    </Pressable>
  )
}

export default function Translate() {
  useKeepAwake()
  const { t, i18n } = useTranslation()
  const { models, model, select, status, downloaded } = useGenreModel(
    ['translate', 'text'],
    'hy-mt3-1.8b-q4km',
  )
  // 別の画面に移ったら解放する（タブの画面は残り続けるので、メモリを空けておく）
  const isFocused = useIsFocused()
  const llm = useLlamaRnLLM({ model, preventLoad: !downloaded || !isFocused })
  const news = useNews()
  const scrollRef = useRef(null)
  const [source, setSource] = useState('')
  const [target, setTarget] = useState(null)
  const [output, setOutput] = useState('')
  // 通報して隠したか。訳し直すと戻す
  const [hidden, setHidden] = useState(false)
  const lastInputRef = useRef('')
  const [charsPerSec, setCharsPerSec] = useState(null)
  const [article, setArticle] = useState(null)
  const [langFilter, setLangFilter] = useState(null)

  useEffect(() => {
    llm.configure({
      generationConfig: { enableThinking: false, maxNewTokens: 1024 },
    })
  }, [llm.configure]) // eslint-disable-line react-hooks/exhaustive-deps

  const effectiveTarget = target ?? guessTarget(source)

  const run = async (text = source, targetCode = effectiveTarget) => {
    const input = text.trim()
    if (!input || !llm.isReady || llm.isGenerating) return
    const name = TARGETS.find((x) => x.code === targetCode)?.name ?? 'English'
    setOutput('')
    setHidden(false)
    lastInputRef.current = input
    setCharsPerSec(null)
    const startedAt = Date.now()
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
    }
  }

  // ニュースを選ぶと、見出しと要約を入れて、すぐに端末の言語へ訳す（同じ言語なら英語か日本語へ）
  const pickNews = (item) => {
    if (llm.isGenerating) return
    const ui = i18n.language === 'ja' ? 'ja' : 'en'
    const to = item.lang === ui ? (ui === 'ja' ? 'en' : 'ja') : ui
    const text = item.summary ? `${item.title}\n\n${item.summary}` : item.title
    setArticle(item)
    setSource(text)
    setTarget(to)
    scrollRef.current?.scrollTo({ y: 0, animated: true })
    run(text, to)
  }

  const shown = llm.isGenerating ? stripThinking(llm.response) : output
  const langs = [...new Set(news.items.map((it) => it.lang))]
  const listed = news.items.filter(
    (it) => !langFilter || it.lang === langFilter,
  )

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
      >
        <TextInput
          testID="translate-input"
          style={[styles.box, styles.input]}
          value={source}
          onChangeText={(v) => {
            setSource(v)
            setArticle(null)
          }}
          placeholder={t('translate.placeholder')}
          placeholderTextColor={colors.grayThird}
          multiline
        />
        {!!article?.link && (
          <Pressable
            onPress={() => Linking.openURL(article.link).catch(() => {})}
            hitSlop={6}
          >
            <Text style={styles.link} numberOfLines={1}>
              {t('translate.openOriginal', { source: article.source })}
            </Text>
          </Pressable>
        )}
        <View style={styles.targets}>
          <Text style={styles.arrow}>→</Text>
          {TARGETS.map((x) => (
            <Pressable
              key={x.code}
              testID={`target-${x.code}`}
              onPress={() => setTarget(x.code === target ? null : x.code)}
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
        <View style={styles.actions}>
          {llm.isGenerating ? (
            <Pressable
              onPress={llm.interrupt}
              style={[styles.button, styles.stop]}
            >
              <Text style={styles.buttonText}>{t('common.stop')}</Text>
            </Pressable>
          ) : (
            <Pressable
              testID="translate-run"
              onPress={() => run()}
              disabled={!llm.isReady || !source.trim()}
              style={[
                styles.button,
                (!llm.isReady || !source.trim()) && styles.disabled,
              ]}
            >
              <Text style={styles.buttonText}>{t('translate.run')}</Text>
            </Pressable>
          )}
        </View>
        <ReplyAvatar active={llm.isGenerating} />
        <View style={[styles.box, styles.output]}>
          {hidden ? (
            <ReportedNote />
          ) : llm.isGenerating && !shown ? (
            <ActivityIndicator
              testID="translate-thinking"
              color={colors.purple}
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
          {!!output && !llm.isGenerating && !hidden && (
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

        <View style={styles.newsHeader}>
          <Text style={styles.sectionTitle}>{t('translate.news')}</Text>
          {news.loading ? (
            <ActivityIndicator size="small" color={colors.purple} />
          ) : (
            <Pressable testID="news-refresh" onPress={news.refresh} hitSlop={8}>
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
        {listed.map((item) => (
          <NewsRow
            key={item.id}
            item={item}
            t={t}
            selected={article?.id === item.id}
            onPress={() => pickNews(item)}
          />
        ))}
      </KeyboardAwareScrollView>
      <MetricsBar
        loadMs={llm.loadMs}
        stats={llm.lastStats}
        rate={charsPerSec}
        rateUnit={t('metrics.charsPerSec')}
      />
    </ScreenTemplate>
  )
}

const styles = themed((colors) => StyleSheet.create({
  thinking: { alignSelf: 'flex-start', marginVertical: 2 },
  scroll: { padding: 12, gap: 10 },
  pressed: { opacity: 0.6 },
  link: { fontSize: 13, color: colors.bluePrimary },
  newsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: colors.black },
  newsNote: { fontSize: 11, color: colors.grayThird, marginTop: -4 },
  news: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.graySixth,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  newsOn: { borderColor: colors.purple },
  newsMeta: { fontSize: 11, color: colors.grayPrimary, marginBottom: 3 },
  newsTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.black,
    lineHeight: 20,
  },
  box: { borderRadius: 12, backgroundColor: colors.graySixth, padding: 12 },
  input: { minHeight: 120, fontSize: 16, textAlignVertical: 'top' },
  output: { minHeight: 120, backgroundColor: colors.lightGrayPurple },
  outputText: { fontSize: 16, lineHeight: 23, color: colors.black },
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
    gap: 6,
  },
  arrow: { fontSize: 16, color: colors.grayPrimary, marginRight: 2 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: colors.graySixth,
  },
  chipOn: { backgroundColor: colors.darkPurple },
  chipText: { fontSize: 13, color: colors.black },
  chipTextOn: { color: colors.white },
  actions: { flexDirection: 'row' },
  button: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: colors.darkPurple,
  },
  stop: { backgroundColor: colors.pink },
  disabled: { opacity: 0.35 },
  buttonText: { color: colors.white, fontWeight: '600', fontSize: 15 },
}))
