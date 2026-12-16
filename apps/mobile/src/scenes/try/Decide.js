// 「振り分ける」: 1 つの問いで、たくさんの文や写真にまとめて答える。
// llama.rn の decide()。生成はせず、1 回の forward で選択肢の確率を読む。
// d1 は文を、d1-omni は写真を受け取る。bge-m3 zero-shot（文だけ）は、仮説の文に当てはまる確率で分ける。
//
// 上に用意した例を並べ、押すだけで始まるようにする（手入力をさせない）。
// 例に合うモデルでなければ、そのモデルに切り替えてから始める。自分で問いを書く欄は下にたたんで置く。
import React, { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { useIsFocused } from '@react-navigation/native'
import { useKeepAwake } from 'expo-keep-awake'
import ScreenTemplate from '../../components/ScreenTemplate'
import AiNotice from '../../components/ai/AiNotice'
import ModelPicker from '../../components/ai/ModelPicker'
import ModelGate from '../../components/ai/ModelGate'
import MetricsBar from '../../components/ai/MetricsBar'
import { colors, themed } from '../../theme'
import { useGenreModel } from '../../ai/useGenreModel'
import { hasMmproj, toNativePath, useLlamaRnLLM } from '../../ai/llama'
import { pickImages } from '../../utils/pickImage'
import { loadOptionsFor, prepareZeroShot, zeroShotAnswer } from '../../ai/llama/zeroShot'
import { useNews } from '../../news/useNews'
import { DECIDE_DEMOS, SAMPLE_REVIEWS } from './decideDemos'

const TEXT_MODEL_ID = 'd1-2b-q4km'
const IMAGE_MODEL_ID = 'd1-omni-600m-q8'
const NEWS_COUNT = 12

const parseOptions = (text) =>
  text
    .split(/[,、\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 10)

// decide() の questions。options は { キー: 説明 }
export function buildQuestions(mode, question, options) {
  if (mode === 'yesno') return { q: { type: 'noul', instructions: question } }
  return { q: { type: 'choice', instructions: question, criteria: options } }
}

const pct = (v) => `${Math.round((v ?? 0) * 100)}%`

// 答えを画面の文言にする。labelOf は選択肢のキー → 表示名
function answerLabel(item, mode, t, labelOf) {
  const a = item.answer
  if (item.error) return `⚠️ ${item.error}`
  if (!a) return '…'
  // はい/いいえは、選んだほうの確率を出す
  if (mode === 'yesno') return a.noul >= 0.5 ? `${t('decide.yes')} ${pct(a.noul)}` : `${t('decide.no')} ${pct(1 - a.noul)}`
  return `${labelOf(a.choice)} ${pct(a.probabilities?.[a.choice])}`
}

const answerKey = (item, mode) => {
  if (!item.answer) return null
  if (mode === 'yesno') return item.answer.noul >= 0.5 ? 'yes' : 'no'
  return item.answer.choice
}

function Result({ item, label, busy }) {
  return (
    <View style={styles.result}>
      {item.uri ? (
        <Image source={{ uri: item.uri }} style={styles.thumb} />
      ) : (
        <View style={styles.itemBody}>
          {!!item.meta && <Text style={styles.itemMeta}>{item.meta}</Text>}
          <Text style={styles.itemText} numberOfLines={3}>
            {item.text}
          </Text>
        </View>
      )}
      <View style={styles.resultRight}>
        {busy ? (
          <ActivityIndicator testID="decide-busy" color={colors.purple} />
        ) : (
          <Text style={styles.answer} testID="decide-answer">
            {label}
          </Text>
        )}
        {item.ms != null && <Text style={styles.ms}>{Math.round(item.ms)} ms</Text>}
      </View>
    </View>
  )
}

export default function Decide() {
  useKeepAwake()
  const { t } = useTranslation()
  const { models, model, select, status, downloaded } = useGenreModel(['decide', 'classify'], TEXT_MODEL_ID)
  // 別の画面に移ったら解放する（タブの画面は残り続けるので、メモリを空けておく）
  const isFocused = useIsFocused()
  const llm = useLlamaRnLLM({
    model,
    preventLoad: !downloaded || !isFocused,
    loadOptions: loadOptionsFor(model),
  })
  const isZeroShot = model?.runtime === 'rerank'
  // rerank は parallel を有効にしてから使う（読み込みごとに 1 回）
  const preparedRef = useRef(null)
  useEffect(() => {
    if (!llm.isReady) {
      preparedRef.current = null
      return
    }
    if (isZeroShot && !preparedRef.current) {
      preparedRef.current = llm.track(prepareZeroShot(llm.getContext())).catch((e) => {
        console.warn('[decide] parallel.enable failed:', e?.message ?? e)
      })
    }
  }, [llm.isReady, isZeroShot]) // eslint-disable-line react-hooks/exhaustive-deps
  const news = useNews()
  const usesImages = !!model && hasMmproj(model)

  // 実行中または最後に実行したもの: { key, mode, question, options, items, labelOf }
  const [job, setJob] = useState(null)
  const [results, setResults] = useState([])
  const [running, setRunning] = useState(false)
  const [perSec, setPerSec] = useState(null)
  const [avgMs, setAvgMs] = useState(null)
  // モデルの切り替えや読み込みを待っている仕事
  const [pending, setPending] = useState(null)
  const scrollRef = useRef(null)

  // 自分で作る
  const [customOpen, setCustomOpen] = useState(false)
  const [question, setQuestion] = useState('')
  const [mode, setMode] = useState('yesno')
  const [optionsText, setOptionsText] = useState('')
  const [textItems, setTextItems] = useState('')
  const [images, setImages] = useState([])

  const run = async (next) => {
    const ctx = llm.getContext()
    if (!ctx || running) return
    setRunning(true)
    setJob(next)
    setPerSec(null)
    setAvgMs(null)
    const questions = buildQuestions(next.mode, next.question, next.options)
    if (isZeroShot) await preparedRef.current
    const out = next.items.map((it) => ({ ...it }))
    setResults(out.map((x) => ({ ...x })))
    const startedAt = Date.now()
    let total = 0
    for (let i = 0; i < out.length; i += 1) {
      // 画面を離れたりモデルを替えたりしたら、残りはやめる
      if (llm.getContext() !== ctx) {
        setRunning(false)
        return
      }
      const t0 = Date.now()
      try {
        if (isZeroShot) {
          out[i].answer = await llm.track(zeroShotAnswer(ctx, out[i].text, next))
        } else {
          const res = await llm.track(
            ctx.decide(
              out[i].uri
                ? { state: null, questions, files: [toNativePath(out[i].uri)] }
                : { state: out[i].text, questions },
            ),
          )
          out[i].answer = res?.answers?.q
        }
      } catch (e) {
        out[i].error = e?.message ?? String(e)
      }
      out[i].ms = Date.now() - t0
      total += out[i].ms
      setResults(out.map((x) => ({ ...x })))
    }
    const sec = (Date.now() - startedAt) / 1000
    setPerSec(sec > 0 ? out.length / sec : null)
    setAvgMs(total / out.length)
    setRunning(false)
  }

  // 必要なモデルに切り替えてから実行する。読み込みが終わったら下の effect が拾う。
  const schedule = (next, neededId) => {
    scrollRef.current?.scrollTo({ y: 0, animated: true })
    setResults([])
    setJob(next)
    if (neededId && model?.id !== neededId) select(neededId)
    setPending({ ...next, neededId })
  }

  useEffect(() => {
    if (!pending || running || !llm.isReady) return
    if (pending.neededId && model?.id !== pending.neededId) return
    // 切り替えの直後は isReady が前のモデルのまま残っている。中身ができるまで待つ
    if (!llm.getContext()) return
    const next = pending
    setPending(null)
    run(next)
  }, [pending, llm.isReady, model?.id, running]) // eslint-disable-line react-hooks/exhaustive-deps

  const startDemo = async (demo) => {
    if (running) return
    const labelOf = (k) => t(`decide.demos.${demo.key}.options.${k}`, { defaultValue: k })
    let items = []
    if (demo.input === 'news') {
      items = news.items.slice(0, NEWS_COUNT).map((n) => ({
        text: n.title,
        meta: `${n.flag} ${n.source ?? t(`translate.lang.${n.lang}`)}`,
      }))
    } else if (demo.input === 'reviews') {
      items = SAMPLE_REVIEWS.map((r) => ({ text: r.text, meta: t(`translate.lang.${r.lang}`) }))
    } else {
      const picked = await pickImages({ multiple: true })
      if (!picked.length) return
      items = picked.map((p) => ({ uri: p.uri }))
    }
    if (!items.length) return
    // 今のモデルで足りればそのまま使う（写真は d1-omni、文は d1-omni 以外）
    const forPhotos = demo.input === 'photos'
    const fits = !!model && (forPhotos ? hasMmproj(model) : !hasMmproj(model))
    schedule(
      {
        key: demo.key,
        mode: demo.mode,
        question: demo.question,
        options: demo.options,
        hypothesis: demo.hypothesis,
        hypotheses: demo.hypotheses,
        items,
        labelOf,
      },
      fits ? null : forPhotos ? IMAGE_MODEL_ID : TEXT_MODEL_ID,
    )
  }

  const customOptions = parseOptions(optionsText)
  const customItems = usesImages
    ? images.map((img) => ({ uri: img.uri }))
    : textItems
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((text) => ({ text }))
  const customValid =
    question.trim() && customItems.length > 0 && (mode === 'yesno' || customOptions.length >= 2)

  const startCustom = () =>
    schedule({
      key: 'custom',
      mode,
      question: question.trim(),
      options: Object.fromEntries(customOptions.map((o) => [o, o])),
      // bge-m3 zero-shot 用。問いはそのまま仮説に、選択肢は「〜についての文だ」にする
      hypothesis: question.trim(),
      hypotheses: Object.fromEntries(customOptions.map((o) => [o, `This text is about ${o}.`])),
      items: customItems,
      labelOf: (k) => k,
    })

  const addImages = async () => {
    const picked = await pickImages({ multiple: true })
    if (picked.length) setImages((prev) => [...prev, ...picked].slice(0, 20))
  }

  // 答えごとの件数（例: 政治 3 · スポーツ 2）
  const counts = {}
  results.forEach((r) => {
    const k = answerKey(r, job?.mode)
    if (k) counts[k] = (counts[k] ?? 0) + 1
  })
  const countLabel = (k) =>
    job?.mode === 'yesno' ? t(k === 'yes' ? 'decide.yes' : 'decide.no') : job?.labelOf(k)

  const waiting = !!pending && !running
  // 1 件ずつ順に処理するので、答えのない最初の 1 件が今処理中のもの
  const busyIndex = results.findIndex((r) => !r.answer && !r.error)

  return (
    <ScreenTemplate edges={['right', 'left']}>
      <ModelPicker models={models} model={model} onSelect={select} status={status} />
      <ModelGate model={model} status={status} llm={llm} />
      <KeyboardAwareScrollView bottomOffset={16} ref={scrollRef} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {!job && <Text style={styles.lead}>{t('decide.lead')}</Text>}
        {!!job && (
          <View style={styles.jobCard}>
            <Text style={styles.jobTitle}>
              {job.key === 'custom' ? job.question : t(`decide.demos.${job.key}.title`)}
            </Text>
            {job.key !== 'custom' && <Text style={styles.jobQuestion}>{t(`decide.demos.${job.key}.question`)}</Text>}
            {waiting && (
              <View style={styles.waitingRow}>
                <ActivityIndicator size="small" color={colors.purple} />
                <Text style={styles.waiting}>{t('decide.waitingModel')}</Text>
              </View>
            )}
            {Object.keys(counts).length > 0 && (
              <View style={styles.counts}>
                {Object.entries(counts)
                  .sort((a, b) => b[1] - a[1])
                  .map(([k, n]) => (
                    <View key={k} style={styles.countChip}>
                      <Text style={styles.countText}>
                        {countLabel(k)} {n}
                      </Text>
                    </View>
                  ))}
              </View>
            )}
          </View>
        )}
        {results.map((r, i) => (
          <Result
            key={i}
            item={r}
            busy={running && i === busyIndex}
            label={answerLabel(r, job?.mode, t, job?.labelOf ?? ((k) => k))}
          />
        ))}

        <Text style={styles.sectionTitle}>{t('decide.demosTitle')}</Text>
        <View style={styles.group}>
          {DECIDE_DEMOS.map((demo, i) => {
            const disabled = running || (demo.input === 'news' && news.items.length === 0)
            return (
              <Pressable
                key={demo.key}
                testID={`decide-demo-${demo.key}`}
                disabled={disabled}
                onPress={() => startDemo(demo)}
                style={({ pressed }) => [styles.demo, disabled && styles.disabled, pressed && styles.pressed]}
              >
                <View style={[styles.demoIcon, { backgroundColor: demo.tint }]}>
                  <Ionicons name={demo.icon} size={21} color={colors.white} />
                </View>
                <View style={[styles.demoBody, i > 0 && styles.divider]}>
                  <Text style={styles.demoTitle}>{t(`decide.demos.${demo.key}.title`)}</Text>
                  <Text style={styles.demoDesc}>{t(`decide.demos.${demo.key}.desc`)}</Text>
                </View>
              </Pressable>
            )
          })}
        </View>

        <Pressable testID="decide-custom-toggle" onPress={() => setCustomOpen((v) => !v)} style={styles.customToggle}>
          <Text style={styles.link}>
            <Ionicons name={customOpen ? 'chevron-down' : 'chevron-forward'} size={14} />{' '}
            {t('decide.custom')}
          </Text>
        </Pressable>
        {customOpen && (
          <View style={styles.custom}>
            <Text style={styles.label}>{t('decide.question')}</Text>
            <TextInput
              testID="decide-question"
              style={styles.input}
              value={question}
              onChangeText={setQuestion}
              placeholder={usesImages ? t('decide.questionImageHint') : t('decide.questionTextHint')}
              placeholderTextColor={colors.grayPrimary}
            />
            <View style={styles.modes}>
              {['yesno', 'choice'].map((m) => (
                <Pressable
                  key={m}
                  testID={`decide-mode-${m}`}
                  onPress={() => setMode(m)}
                  style={[styles.chip, mode === m && styles.chipOn]}
                >
                  <Text style={[styles.chipText, mode === m && styles.chipTextOn]}>{t(`decide.modes.${m}`)}</Text>
                </Pressable>
              ))}
            </View>
            {mode === 'choice' && (
              <TextInput
                testID="decide-options"
                style={styles.input}
                value={optionsText}
                onChangeText={setOptionsText}
                placeholder={t('decide.optionsHint')}
                placeholderTextColor={colors.grayPrimary}
              />
            )}
            <Text style={styles.label}>{usesImages ? t('decide.images') : t('decide.texts')}</Text>
            {usesImages ? (
              <View style={styles.thumbs}>
                {images.map((img, i) => (
                  <Image key={`${img.uri}-${i}`} source={{ uri: img.uri }} style={styles.thumb} />
                ))}
                <Pressable testID="decide-add-images" onPress={addImages} style={[styles.thumb, styles.add]}>
                  <Text style={styles.addText}>＋</Text>
                </Pressable>
              </View>
            ) : (
              <TextInput
                testID="decide-texts"
                style={[styles.input, styles.multi]}
                value={textItems}
                onChangeText={setTextItems}
                placeholder={t('decide.textsHint')}
                placeholderTextColor={colors.grayPrimary}
                multiline
              />
            )}
            <Pressable
              testID="decide-run"
              onPress={startCustom}
              disabled={!llm.isReady || !customValid || running}
              style={[styles.button, (!llm.isReady || !customValid || running) && styles.disabled]}
            >
              <Text style={styles.buttonText}>
                {running ? t('decide.running') : t('decide.run', { count: customItems.length })}
              </Text>
            </Pressable>
          </View>
        )}
        <AiNotice />
      </KeyboardAwareScrollView>
      <MetricsBar
        loadMs={llm.loadMs}
        stats={{ ttftMs: avgMs }}
        rate={perSec}
        rateUnit={t('metrics.itemsPerSec')}
        ttftLabel={t('metrics.perItem')}
      />
    </ScreenTemplate>
  )
}

const styles = themed((colors) => StyleSheet.create({
  group: { borderRadius: 22, overflow: 'hidden', backgroundColor: colors.graySixth },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.grayFifth },
  scroll: { padding: 16, gap: 14 },
  lead: { fontSize: 14, color: colors.grayPrimary, lineHeight: 20 },
  sectionTitle: { fontSize: 22, fontWeight: '700', color: colors.black, marginTop: 10 },
  demo: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingLeft: 16 },
  demoIcon: {
    width: 36,
    height: 36,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  demoBody: { flex: 1, paddingVertical: 12, paddingRight: 16 },
  demoTitle: { fontSize: 17, fontWeight: '600', color: colors.black },
  demoDesc: { fontSize: 13, lineHeight: 18, color: colors.grayPrimary, marginTop: 2 },
  jobCard: { borderRadius: 22, backgroundColor: colors.graySixth, padding: 16, gap: 4 },
  jobTitle: { fontSize: 17, fontWeight: '600', color: colors.black },
  jobQuestion: { fontSize: 15, color: colors.grayPrimary },
  waitingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  waiting: { fontSize: 13, color: colors.grayPrimary },
  counts: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  countChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: colors.fill },
  countText: { fontSize: 13, fontWeight: '600', color: colors.accentText },
  customToggle: { marginTop: 10, paddingVertical: 4 },
  link: { fontSize: 17, color: colors.accentText },
  custom: { gap: 8 },
  label: { fontSize: 13, color: colors.grayPrimary, marginTop: 4 },
  input: {
    borderRadius: 22,
    backgroundColor: colors.graySixth,
    paddingHorizontal: 16,
    paddingVertical: 13,
    fontSize: 17,
  },
  multi: { minHeight: 110, textAlignVertical: 'top' },
  modes: { flexDirection: 'row', gap: 6 },
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: colors.graySixth,
  },
  chipOn: { backgroundColor: colors.darkPurple },
  chipText: { fontSize: 15, color: colors.black },
  chipTextOn: { color: colors.white },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  thumb: { width: 64, height: 64, borderRadius: 8, backgroundColor: colors.graySixth },
  add: { alignItems: 'center', justifyContent: 'center' },
  addText: { fontSize: 24, color: colors.grayPrimary },
  button: {
    minHeight: 50,
    borderRadius: 25,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.darkPurple,
  },
  disabled: { opacity: 0.35 },
  pressed: { opacity: 0.6 },
  buttonText: { color: colors.white, fontWeight: '600', fontSize: 17 },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 22,
    backgroundColor: colors.lightGrayPurple,
  },
  itemBody: { flex: 1 },
  itemMeta: { fontSize: 11, color: colors.grayPrimary, marginBottom: 2 },
  itemText: { fontSize: 14, color: colors.black },
  resultRight: { alignItems: 'flex-end', flexShrink: 0, maxWidth: '45%', marginLeft: 'auto' },
  answer: { fontSize: 14, fontWeight: '700', color: colors.accentText, textAlign: 'right' },
  ms: { fontSize: 11, color: colors.grayPrimary },
}))
