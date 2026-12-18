// 「調べもの」: エージェントの画面。モデルが Wikipedia の検索や計算の道具を自分で呼び、答えが出るまでループを回す。
// 1 周ごとの「考えたこと → 呼んだ道具 → 結果」をカードで見せ、最後に周回数や道具の呼び出しの正確さを出す。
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
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { useIsFocused } from '@react-navigation/native'
import { needsWeb } from '../../ai/agent/skills'
import { useWebSearchSettings } from '../../ai/agent/webSearch'
import { useKeepAwake } from 'expo-keep-awake'
import { EnrichedMarkdownText } from 'react-native-enriched-markdown'
import ScreenTemplate from '../../components/ScreenTemplate'
import ReplyAvatar from '../../components/ai/ReplyAvatar'
import ModelPicker from '../../components/ai/ModelPicker'
import ModelGate from '../../components/ai/ModelGate'
import MetricsBar from '../../components/ai/MetricsBar'
import CopyButton from '../../components/ai/CopyButton'
import AiNotice from '../../components/ai/AiNotice'
import ReportButton, { ReportedNote } from '../../components/ai/ReportButton'
import { colors, themed, resolveThemed } from '../../theme'
import { useGenreModel } from '../../ai/useGenreModel'
import { useLlamaRnLLM } from '../../ai/llama'
import { agentStart, runAgent, stripToolCalls } from '../../ai/agent/runAgent'
import {
  researchAnswerLine,
  researchSteps,
  useAnswerSettings,
} from '../../ai/answerSettings'
import { MARKDOWN_STYLE } from './Chat'
import { useOffline } from '../../utils/network'
import { agentModelIds } from '../../ai/agent/models'
import { placeNeeds, useLocationPermission } from '../../ai/place'
import PlaceMap from '../../components/ai/PlaceMap'

const DEFAULT_MODEL_ID = 'qwen3.5-2b-q4km'

const TOOL_ICONS = {
  wiki_search: 'search',
  wiki_read: 'book-outline',
  read_url: 'link',
  calculator: 'calculator-outline',
  now: 'time-outline',
  weather: 'partly-sunny-outline',
  nearby: 'location-outline',
  facts: 'stats-chart-outline',
  currency: 'cash-outline',
  dictionary: 'library-outline',
  books: 'book-outline',
  papers: 'document-text-outline',
  web_search: 'globe-outline',
}

const argsLabel = (args) =>
  Object.values(args ?? {})
    .map((v) => String(v))
    .join(', ')

function StepCard({ step, index }) {
  const { t } = useTranslation()
  if (step.kind === 'skill') {
    return (
      <View style={styles.step} testID={`research-step-${index}`}>
        <Text style={styles.stepLabel}>
          <Ionicons name="list" size={16} color={colors.accentText} /> {t('research.skill', { name: t(`research.skills.${step.id}`) })}
        </Text>
      </View>
    )
  }
  if (step.kind === 'nudge') {
    return (
      <View style={styles.step} testID={`research-step-${index}`}>
        <Text style={styles.warn}><Ionicons name="arrow-forward" size={13} /> {t(`research.nudge.${step.reason}`)}</Text>
      </View>
    )
  }
  if (step.kind === 'think') {
    return (
      <View style={styles.step} testID={`research-step-${index}`}>
        <Text style={styles.stepLabel}><Ionicons name="bulb-outline" size={16} color={colors.accentText} /> {t('research.thought')}</Text>
        <Text style={styles.stepText}>{step.text}</Text>
      </View>
    )
  }
  return (
    <View style={styles.step} testID={`research-step-${index}`}>
      <View style={styles.stepHead}>
        <Text style={styles.stepLabel}>
          <Ionicons name={TOOL_ICONS[step.name] ?? 'construct-outline'} size={16} color={colors.accentText} />{' '}
          {t(`research.tools.${step.name}`, { defaultValue: step.name })}
        </Text>
        {step.network ? (
          <Text style={[styles.badge, styles.badgeNet]}>
            <Ionicons name="globe-outline" size={12} /> {t('research.network')}
          </Text>
        ) : (
          <Text style={styles.badge}><Ionicons name="phone-portrait-outline" size={12} /> {t('research.onDevice')}</Text>
        )}
      </View>
      <Text style={styles.args} numberOfLines={2}>
        {argsLabel(step.args) || '—'}
      </Text>
      {!step.valid && !step.repaired && (
        <Text style={styles.warn}>{t('research.looseCall')}</Text>
      )}
      {step.repaired && (
        <Text style={styles.warn}>{t('research.repaired')}</Text>
      )}
      {step.refused && (
        <Text style={styles.warn}>{t('research.refused')}</Text>
      )}
      {step.held && (
        <Text style={styles.warn}>{t('research.held')}</Text>
      )}
      {step.skipped && (
        <Text style={styles.warn}>{t('research.skipped')}</Text>
      )}
      {step.hint && <Text style={styles.warn}>{t('research.hint')}</Text>}
      {step.running ? (
        <ActivityIndicator
          size="small"
          color={colors.purple}
          style={styles.left}
        />
      ) : (
        <Text
          style={[styles.result, step.error && styles.error]}
          numberOfLines={4}
        >
          {step.result}
        </Text>
      )}
    </View>
  )
}

// 回しているあいだは画面を消さない
function KeepAwake() {
  useKeepAwake()
  return null
}

// 入力が止まってから、先に読み込みを始めるまで
const WARM_DELAY_MS = 600

export default function Research() {
  const locationOk = useLocationPermission().status === 'granted'
  const webReady = useWebSearchSettings().ready
  const offline = useOffline()
  const { t, i18n } = useTranslation()
  const lang = i18n.language === 'ja' ? 'ja' : 'en'
  const { models, model, select, status, downloaded } = useGenreModel(
    ['text', 'vlm'],
    DEFAULT_MODEL_ID,
    // 選んだモデルは「なんでも」の会話（と「話す」）にも使う
    { only: agentModelIds(), prefKey: 'research', alsoKeys: ['chat'] },
  )
  const isFocused = useIsFocused()
  // 画像は使わないので mmproj は読まない
  const llm = useLlamaRnLLM({
    model,
    preventLoad: !downloaded || !isFocused,
    useMultimodal: false,
  })
  const [question, setQuestion] = useState(null)
  const [steps, setSteps] = useState([])
  const [result, setResult] = useState(null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState(null)
  const [customOpen, setCustomOpen] = useState(false)
  const [input, setInput] = useState('')
  const [hidden, setHidden] = useState(false)
  // 周の上限は設定の「調べものの粘り強さ」。走らせたときの値を、打ち切りの知らせに使う
  const [answer] = useAnswerSettings()
  const maxSteps = researchSteps(answer)
  const [ranMax, setRanMax] = useState(maxSteps)
  const stoppedRef = useRef(false)
  const scrollRef = useRef(null)

  useEffect(() => {
    llm.configure({
      generationConfig: { enableThinking: false, maxNewTokens: 512 },
    })
  }, [llm.configure]) // eslint-disable-line react-hooks/exhaustive-deps

  const reset = () => {
    setQuestion(null)
    setSteps([])
    setResult(null)
    setError(null)
    setHidden(false)
  }

  // モデルを替えたら最初から
  useEffect(reset, [model?.id])

  const run = async (q) => {
    const text = (q ?? '').trim()
    if (!text || !llm.isReady || running) return
    reset()
    setRanMax(maxSteps)
    setQuestion(text)
    setRunning(true)
    stoppedRef.current = false
    try {
      const out = await runAgent({
        question: text,
        lang,
        complete: (messages, opts) =>
          llm.generate(messages, { ...opts, full: true }),
        onUpdate: setSteps,
        isStopped: () => stoppedRef.current,
        maxSteps,
        answerLine: researchAnswerLine(answer),
      })
      setResult(out)
      // 計測用（docs/PLAN_agent-context.md の手順 1）。Metro のログで拾う
      if (__DEV__) {
        console.log(
          '[agent-stats]',
          JSON.stringify({ model: model?.id, question: text, offline: out.offline, live: out.live, ...out.stats, answer: out.answer, unsupported: out.unsupported, wrongSums: out.wrongSums }),
        )
      }
    } catch (e) {
      setError(e?.message ?? String(e))
    } finally {
      setRunning(false)
    }
  }

  // 入力が止まったら、その質問で使う指示文と道具の一覧を先に読み込んでおく（答えが出るまでの待ち時間を減らす）。
  // 質問の種類が変わらなければ、読み直さない
  const { prewarm, isReady } = llm
  const answerLine = researchAnswerLine(answer)
  useEffect(() => {
    const text = input.trim()
    if (!isReady || running || question || !customOpen || text.length < 2) return undefined
    const timer = setTimeout(() => {
      const { messages, tools } = agentStart({ question: text, lang, answerLine, offline })
      prewarm(messages, { tools }).catch(() => {})
    }, WARM_DELAY_MS)
    return () => clearTimeout(timer)
  }, [prewarm, isReady, running, question, customOpen, input, lang, answerLine, offline])

  const stop = () => {
    stoppedRef.current = true
    llm.interrupt()
  }

  const live = running && llm.isGenerating ? llm.response : ''
  const liveText = stripToolCalls(live)
  const choosingTool = /<tool_call>|"name"\s*:/.test(live)
  // 位置を許可するまでは、近くの見本は出さない
  // ウェブ検索のキーを入れるまでは、ウェブ検索の見本も出さない
  // 通信できないときは、通信なしで答えられる見本に替える
  const examples = offline
    ? t('research.offlineExamples', { returnObjects: true })
    : t('research.examples', { returnObjects: true }).filter(
        (q) => (locationOk || !placeNeeds(q)) && (webReady || !needsWeb(q)),
      )
  const stats = result?.stats

  return (
    <ScreenTemplate edges={['right', 'left']}>
      {running && <KeepAwake />}
      <KeyboardAwareScrollView
        bottomOffset={16}
        ref={scrollRef}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() =>
          running && scrollRef.current?.scrollToEnd({ animated: true })
        }
      >
        <ModelPicker
          models={models}
          model={model}
          onSelect={select}
          status={status}
        />
        <ModelGate model={model} status={status} llm={llm} />
        <MetricsBar loadMs={llm.loadMs} stats={llm.lastStats} />
        {!offline && (
          <Text style={styles.lead}>
            {t('research.lead', { max: maxSteps })}
          </Text>
        )}
        {offline && !question && (
          <View style={styles.offline} testID="research-offline">
            <Text style={styles.offlineText}><Ionicons name="cloud-offline-outline" size={16} /> {t('research.offlineNow')}</Text>
          </View>
        )}

        {!question && llm.isReady && (
          <View style={styles.examples}>
            {Array.isArray(examples) &&
              examples.map((q, i) => (
                <Pressable
                  key={q}
                  testID={`research-example-${i}`}
                  style={({ pressed }) => [
                    styles.example,
                    pressed && styles.pressed,
                  ]}
                  onPress={() => run(q)}
                >
                  <Text style={styles.exampleText}>{q}</Text>
                </Pressable>
              ))}
            <Pressable
              testID="research-custom-toggle"
              onPress={() => setCustomOpen((o) => !o)}
            >
              <Text style={styles.link}>
                <Ionicons name={customOpen ? 'chevron-down' : 'chevron-forward'} size={14} /> {t('research.custom')}
              </Text>
            </Pressable>
            {customOpen && (
              <View style={styles.customRow}>
                <TextInput
                  testID="research-input"
                  style={styles.input}
                  value={input}
                  onChangeText={setInput}
                  placeholder={t('research.placeholder')}
                  placeholderTextColor={colors.grayPrimary}
                  multiline
                />
                <Pressable
                  testID="research-run"
                  onPress={() => run(input)}
                  disabled={!input.trim()}
                  style={[styles.button, styles.runButton, !input.trim() && styles.disabled]}
                >
                  <Text style={styles.buttonText}>{t('research.run')}</Text>
                </Pressable>
              </View>
            )}
          </View>
        )}

        {!!question && (
          <View style={styles.question} testID="research-question">
            <Text style={styles.questionText}>{question}</Text>
          </View>
        )}

        {steps.map((s, i) => (
          <StepCard key={i} step={s} index={i} />
        ))}

        {(running || !!result || !!error) && (
          <View style={styles.avatar}>
            <ReplyAvatar active={running} failed={!!error} />
          </View>
        )}
        {running && llm.isGenerating && (
          <View style={styles.step} testID="research-live">
            <View style={styles.stepHead}>
              <ActivityIndicator size="small" color={colors.purple} />
              <Text style={styles.stepLabel}>
                {choosingTool
                  ? t('research.choosingTool')
                  : t('research.thinking')}
              </Text>
            </View>
            {!!liveText && <Text style={styles.stepText}>{liveText}</Text>}
          </View>
        )}

        {!!error && (
          <Text style={[styles.result, styles.error]}>⚠️ {error}</Text>
        )}

        {result && (
          <View style={styles.answer} testID="research-answer">
            {result.stopped ? (
              <Text style={styles.muted}>{t('research.stopped')}</Text>
            ) : hidden ? (
              <ReportedNote />
            ) : (
              <>
                {result.offline && !result.live && (
                  <View testID="research-offline-answer">
                    <Text style={styles.offlineText}><Ionicons name="cloud-offline-outline" size={16} /> {t('research.offlineAnswer')}</Text>
                  </View>
                )}
                <Text style={styles.answerLabel}>{t('research.answer')}</Text>
                {result.live ? (
                  <Text style={styles.offlineText} testID="research-offline-live">
                    {t(`research.offlineLive.${result.live}`)}
                  </Text>
                ) : result.answer ? (
                  <EnrichedMarkdownText
                    markdown={result.answer}
                    markdownStyle={resolveThemed(MARKDOWN_STYLE)}
                  />
                ) : (
                  <Text style={styles.muted}>{t('research.noAnswer')}</Text>
                )}
                {result.unsupported?.length > 0 && (
                  <Text style={styles.warn} testID="research-unsupported">
                    {t('research.unsupported', {
                      list: result.unsupported.slice(0, 5).join(lang === 'ja' ? '、' : ', '),
                    })}
                  </Text>
                )}
                {result.wrongSums?.length > 0 && (
                  <Text style={styles.warn} testID="research-wrong-sum">
                    {t('research.wrongSum', {
                      list: result.wrongSums.map((x) => `${x.text} = ${x.right}`).join(', '),
                    })}
                  </Text>
                )}
                {result.capped && (
                  <Text style={styles.warn}>
                    {t('research.capped', { max: ranMax })}
                  </Text>
                )}
                {result.sources.map((s) => (
                  <Pressable key={s.url} onPress={() => Linking.openURL(s.url)}>
                    <Text style={styles.source}><Ionicons name="link" size={15} /> {s.title}</Text>
                  </Pressable>
                ))}
                {!!result.places && <PlaceMap places={result.places} t={t} />}
                {!!result.answer && (
                  <View style={styles.actions}>
                    <CopyButton testID="research-copy" text={result.answer} />
                    <ReportButton
                      testID="research-report"
                      getReport={() => ({
                        screen: 'research',
                        kind: 'text',
                        output: result.answer,
                        input: question,
                        model,
                      })}
                      onReported={() => setHidden(true)}
                    />
                  </View>
                )}
              </>
            )}
            {stats && (
              <Text style={styles.stats} testID="research-stats">
                {t('research.stats', {
                  rounds: stats.rounds,
                  seconds: (stats.ms / 1000).toFixed(1),
                  valid: stats.validCalls,
                  calls: stats.calls,
                  network: stats.networkCalls,
                })}
                {stats.repeatNotes > 0 &&
                  t('research.statsRepeat', { count: stats.repeatNotes })}
                {stats.trimmed > 0 &&
                  t('research.statsTrimmed', { count: stats.trimmed })}
                {stats.shortened > 0 &&
                  t('research.statsShortened', { count: stats.shortened })}
                {stats.repaired > 0 &&
                  t('research.statsRepaired', { count: stats.repaired })}
                {stats.nudges > 0 &&
                  t('research.statsNudges', { count: stats.nudges })}
                {stats.loopCut && t('research.statsLoopCut')}
                {stats.perRound?.length > 0 &&
                  t('research.statsPrompt', {
                    read: stats.promptTokens,
                    cached: stats.cachedTokens,
                    promptSec: (stats.promptMs / 1000).toFixed(1),
                    genSec: (stats.predictedMs / 1000).toFixed(1),
                    rounds: stats.perRound
                      .map((r) => `${r.prompt}/${r.cached}`)
                      .join(' '),
                  })}
              </Text>
            )}
          </View>
        )}

        {!!result?.answer && !hidden && <AiNotice />}

        {running ? (
          <Pressable
            testID="research-stop"
            onPress={stop}
            style={[styles.button, styles.stop]}
          >
            <Text style={styles.buttonText}>{t('common.stop')}</Text>
          </Pressable>
        ) : (
          !!question && (
            <Pressable
              testID="research-again"
              onPress={reset}
              style={styles.button}
            >
              <Text style={styles.buttonText}>{t('research.again')}</Text>
            </Pressable>
          )
        )}
      </KeyboardAwareScrollView>
    </ScreenTemplate>
  )
}

const styles = themed((colors) => StyleSheet.create({
  avatar: { marginHorizontal: 16, marginTop: 10 },
  runButton: { marginHorizontal: 0, marginTop: 4 },
  scroll: { paddingBottom: 40 },
  lead: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.grayPrimary,
    marginHorizontal: 16,
    marginTop: 8,
  },
  examples: { marginHorizontal: 16, marginTop: 12, gap: 10 },
  example: {
    borderRadius: 22,
    backgroundColor: colors.graySixth,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  exampleText: { fontSize: 16, color: colors.black },
  pressed: { opacity: 0.6 },
  link: { fontSize: 17, color: colors.accentText, marginTop: 4, paddingHorizontal: 4 },
  customRow: { gap: 8 },
  input: {
    minHeight: 50,
    maxHeight: 120,
    borderRadius: 22,
    backgroundColor: colors.graySixth,
    paddingHorizontal: 16,
    paddingTop: 13,
    paddingBottom: 13,
    fontSize: 16,
  },
  offline: { marginHorizontal: 16, marginTop: 8, borderRadius: 22, padding: 16, backgroundColor: colors.graySixth },
  offlineText: { fontSize: 15, lineHeight: 22, color: colors.black },
  question: {
    alignSelf: 'flex-end',
    maxWidth: '85%',
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 20,
    borderBottomRightRadius: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: colors.darkPurple,
  },
  questionText: { fontSize: 16, color: colors.white, lineHeight: 23 },
  step: {
    marginHorizontal: 16,
    marginTop: 10,
    padding: 16,
    borderRadius: 22,
    backgroundColor: colors.graySixth,
    gap: 6,
  },
  stepHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepLabel: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.black },
  stepText: { fontSize: 14, lineHeight: 20, color: colors.black },
  badge: {
    fontSize: 11,
    color: colors.grayPrimary,
    borderRadius: 8,
    overflow: 'hidden',
    paddingHorizontal: 6,
    paddingVertical: 2,
    backgroundColor: colors.fill,
  },
  badgeNet: { color: colors.accentText },
  args: { fontSize: 15, color: colors.black },
  result: { fontSize: 13, lineHeight: 18, color: colors.grayPrimary },
  error: { color: colors.pink },
  warn: { fontSize: 12, color: colors.pink },
  left: { alignSelf: 'flex-start' },
  answer: {
    marginHorizontal: 16,
    marginTop: 12,
    padding: 16,
    borderRadius: 22,
    backgroundColor: colors.graySixth,
    gap: 6,
  },
  answerLabel: { fontSize: 13, fontWeight: '700', color: colors.grayPrimary },
  muted: { fontSize: 14, color: colors.grayPrimary },
  source: { fontSize: 15, color: colors.bluePrimary, paddingVertical: 2 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 16 },
  stats: { fontSize: 12, color: colors.grayPrimary, marginTop: 4 },
  button: {
    marginHorizontal: 16,
    marginTop: 16,
    minHeight: 50,
    borderRadius: 25,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.darkPurple,
  },
  stop: { backgroundColor: colors.pink },
  buttonText: { color: colors.white, fontWeight: '600', fontSize: 17 },
  disabled: { opacity: 0.35 },
}))
