// 「測る」タブ: 標準ベンチ。条件を固定して、読み込み、最初の出力まで、速さ、メモリを測り、履歴に残す。
// 決定モデル（d1、bge-m3）は文章を作らないので、別の測り方（bench/decision.js）で 1 件あたりの時間を測る。
// クラウド相当テスト（固定問題）は後で足す。
import React, { useCallback, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { useKeepAwake } from 'expo-keep-awake'
import ScreenTemplate from '../../components/ScreenTemplate'
import Mascot from '../../components/Mascot'
import ModelPicker from '../../components/ai/ModelPicker'
import ModelGate from '../../components/ai/ModelGate'
import { colors, fontSize, themed } from '../../theme'
import { useGenreModel } from '../../ai/useGenreModel'
import { SMOKE_TEST_MODEL_ID } from '../../ai/llama/models'
import { STANDARD_CONDITIONS, runStandardBench } from '../../bench/standard'
import {
  DECISION_CONDITIONS,
  isDecisionModel,
  runDecisionBench,
} from '../../bench/decision'
import { clearResults, listResults, saveResult } from '../../bench/history'
import BenchResultCard from './BenchResultCard'
import { deviceSummary } from '../../utils/deviceInfo'

const DEVICE_LINE = deviceSummary()

const STEPS = ['load', 'short', 'long', 'sustained']
const DECISION_STEPS = ['load', 'yesno', 'choice']

// 一覧の右に出す数字。文章のモデルは tok/s、決定モデルは件/秒
export const headlineRate = (r, t) =>
  r.kind === 'decision'
    ? t('measure.result.itemsPerSec', { value: r.perSec ?? '—' })
    : `${r.short?.predictedPerSec ?? '—'} tok/s`

function KeepAwake() {
  useKeepAwake()
  return null
}

export default function Measure() {
  const { t } = useTranslation()
  const navigation = useNavigation()
  const { models, model, select, status, downloaded } = useGenreModel(
    ['text', 'vlm', 'translate', 'decide', 'classify'],
    SMOKE_TEST_MODEL_ID,
  )
  const [sustained, setSustained] = useState(false)
  const [step, setStep] = useState(null)
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState(null)
  const [latest, setLatest] = useState(null)
  const [history, setHistory] = useState([])
  const [openId, setOpenId] = useState(null)
  const stopRef = useRef(false)
  const running = step != null
  const decision = isDecisionModel(model)
  const steps = decision
    ? DECISION_STEPS
    : STEPS.filter((s) => s !== 'sustained' || sustained)

  const reload = useCallback(() => {
    listResults()
      .then(setHistory)
      .catch((e) => console.warn('[measure] history:', e?.message ?? e))
  }, [])
  useFocusEffect(reload)

  const start = async () => {
    if (!model || running) return
    stopRef.current = false
    setError(null)
    setLatest(null)
    setElapsed(0)
    try {
      const r = decision
        ? await runDecisionBench(model, { onStep: (s) => setStep(s) })
        : await runStandardBench(model, {
            sustained,
            onStep: (s) => setStep(s),
            onTick: ({ elapsedMs }) => setElapsed(elapsedMs),
            shouldStop: () => stopRef.current,
          })
      const localId = await saveResult(r)
      setLatest({ ...r, id: localId })
      reload()
    } catch (e) {
      setError(e?.message ?? String(e))
    } finally {
      setStep(null)
    }
  }

  const confirmClear = () =>
    Alert.alert(t('measure.clearTitle'), t('measure.clearBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('measure.clear'),
        style: 'destructive',
        onPress: () => clearResults().then(reload),
      },
    ])

  const stepIndex = steps.indexOf(step)

  return (
    <ScreenTemplate>
      {running && <KeepAwake />}
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title} maxFontSizeMultiplier={1.5}>{t('screens.measure.title')}</Text>
        <Text style={styles.lead}>{t('measure.lead')}</Text>
        {!!DEVICE_LINE && (
          <Text style={styles.device} selectable>
            <Ionicons name="phone-portrait-outline" size={13} /> {DEVICE_LINE}
          </Text>
        )}
        {/* ツール呼び出しテスト（scenes/measure/ToolBench.js）への入口 */}
        <Pressable
          testID="open-toolbench"
          accessibilityRole="button"
          disabled={running}
          onPress={() => navigation.navigate('ToolBench')}
          style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}
        >
          <View style={styles.linkTile}>
            <Ionicons name="construct" size={19} color={colors.white} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.linkTitle}>{t('toolBench.title')}</Text>
            <Text style={styles.linkDesc}>{t('toolBench.entry')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={17} color={colors.grayFourth} />
        </Pressable>
        <View
          style={styles.pickerWrap}
          pointerEvents={running ? 'none' : 'auto'}
        >
          <ModelPicker
            models={models}
            model={model}
            onSelect={select}
            status={status}
          />
          <ModelGate model={model} status={status} />
        </View>
        <View style={styles.conditions}>
          <Text style={styles.condTitle}>{t('measure.conditionsTitle')}</Text>
          <Text style={styles.condText}>
            {decision
              ? t('measure.decisionConditions', {
                  count: DECISION_CONDITIONS.items,
                })
              : t('measure.conditions', {
                  ctx: STANDARD_CONDITIONS.nCtx,
                  tokens: STANDARD_CONDITIONS.nPredict,
                  seed: STANDARD_CONDITIONS.seed,
                })}
          </Text>
          {!decision && (
            <View style={styles.switchRow}>
              <View style={styles.flex}>
                <Text style={styles.switchLabel}>{t('measure.sustained')}</Text>
                <Text style={styles.switchHint}>
                  {t('measure.sustainedHint')}
                </Text>
              </View>
              <Switch
                testID="bench-sustained"
                value={sustained}
                onValueChange={setSustained}
                disabled={running}
                trackColor={{ true: colors.switchOn }}
              />
            </View>
          )}
        </View>

        {running ? (
          <View style={styles.progress}>
            <Mascot mood="wait" size={120} style={styles.mascot} />
            {steps.map((s, i) => (
              <View key={s} style={styles.stepRow}>
                {i < stepIndex ? (
                  <Ionicons name="checkmark" size={20} color={colors.purple} />
                ) : i === stepIndex ? (
                  <ActivityIndicator size="small" color={colors.purple} />
                ) : (
                  <Text style={styles.todo}>・</Text>
                )}
                <Text
                  style={[styles.stepText, i === stepIndex && styles.stepNow]}
                >
                  {t(`measure.steps.${s}`)}
                  {s === 'sustained' && i === stepIndex
                    ? ` ${Math.floor(elapsed / 1000)} s`
                    : ''}
                </Text>
              </View>
            ))}
            {sustained && !decision && (
              <Pressable
                testID="bench-stop"
                onPress={() => (stopRef.current = true)}
                style={[styles.button, styles.stop]}
              >
                <Text style={styles.buttonText}>{t('common.stop')}</Text>
              </Pressable>
            )}
          </View>
        ) : (
          <Pressable
            testID="bench-start"
            onPress={start}
            disabled={!downloaded}
            style={[styles.button, !downloaded && styles.disabled]}
          >
            <Text style={styles.buttonText}>{t('measure.start')}</Text>
          </Pressable>
        )}
        {!!error && (
          <>
            <Mascot mood="error" size={120} style={styles.mascot} />
            <Text style={styles.error}>{t('measure.failed', { error })}</Text>
          </>
        )}
        {!!latest && !running && (
          <Mascot mood="done" size={120} style={styles.mascot} />
        )}
        {!!latest && (
          <BenchResultCard
            result={latest}
            onChanged={(next) => {
              setLatest(next)
              reload()
            }}
          />
        )}

        <View style={styles.historyHeader}>
          <Text style={styles.sectionTitle}>{t('measure.history')}</Text>
          {history.length > 0 && (
            <Pressable onPress={confirmClear} hitSlop={8}>
              <Text style={styles.clear}>{t('measure.clear')}</Text>
            </Pressable>
          )}
        </View>
        {history.length === 0 && (
          <Text style={styles.empty}>{t('measure.noHistory')}</Text>
        )}
        <View style={styles.group}>
        {history.map((r, i) => (
          <View key={r.id} style={i > 0 && styles.divider}>
            <Pressable
              onPress={() => setOpenId(openId === r.id ? null : r.id)}
              style={({ pressed }) => [
                styles.historyRow,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.flex}>
                <Text style={styles.historyModel} numberOfLines={1}>
                  {r.model.name} {r.model.quant}
                </Text>
                <Text style={styles.historyMeta} numberOfLines={1}>
                  {new Date(r.startedAt).toLocaleString()} · {r.env.device}
                  {r.sustained ? ` · ${t('measure.withSustained')}` : ''}
                </Text>
              </View>
              <Text style={styles.historyRate}>{headlineRate(r, t)}</Text>
            </Pressable>
            {openId === r.id && (
              <BenchResultCard result={r} onChanged={reload} />
            )}
          </View>
        ))}
        </View>
      </ScrollView>
    </ScreenTemplate>
  )
}

const styles = themed((colors) => StyleSheet.create({
  group: { borderRadius: 22, overflow: 'hidden', backgroundColor: colors.graySixth },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.grayFifth },
  scroll: { paddingTop: 12, paddingBottom: 40, paddingHorizontal: 16, gap: 14 },
  flex: { flex: 1 },
  title: {
    fontSize: fontSize.xxxLarge,
    fontWeight: '700',
    paddingHorizontal: 4,
  },
  lead: {
    fontSize: 14,
    color: colors.grayPrimary,
    paddingHorizontal: 4,
    lineHeight: 20,
  },
  device: {
    fontSize: 13,
    color: colors.grayPrimary,
    paddingHorizontal: 4,
  },
  pickerWrap: { marginHorizontal: -16, marginVertical: -8 },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 22,
    backgroundColor: colors.graySixth,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  linkTile: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#5856d6',
  },
  linkTitle: { fontSize: 17, fontWeight: '600', color: colors.black },
  linkDesc: { fontSize: 13, color: colors.grayPrimary, marginTop: 2, lineHeight: 18 },
  conditions: {
    borderRadius: 22,
    backgroundColor: colors.graySixth,
    padding: 16,
    gap: 4,
  },
  condTitle: { fontSize: 17, fontWeight: '600', color: colors.black },
  condText: { fontSize: 13, color: colors.grayPrimary, lineHeight: 19 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
  },
  switchLabel: { fontSize: 17, color: colors.black },
  switchHint: { fontSize: 13, color: colors.grayPrimary },
  button: {
    minHeight: 50,
    borderRadius: 25,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.darkPurple,
  },
  stop: { backgroundColor: colors.pink, marginTop: 6 },
  disabled: { opacity: 0.35 },
  pressed: { opacity: 0.6 },
  buttonText: { color: colors.white, fontWeight: '600', fontSize: 17 },
  mascot: { alignSelf: 'center', marginBottom: 8 },
  progress: {
    borderRadius: 22,
    backgroundColor: colors.lightGrayPurple,
    padding: 16,
    gap: 8,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 22,
  },
  todo: { width: 20, textAlign: 'center', color: colors.grayThird },
  stepText: { fontSize: 14, color: colors.grayPrimary },
  stepNow: { color: colors.black, fontWeight: '600' },
  error: { color: colors.redSecondary, fontSize: 13 },
  historyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.black,
    paddingHorizontal: 4,
  },
  clear: { color: colors.pink, fontSize: 15 },
  empty: { fontSize: 13, color: colors.grayPrimary, paddingHorizontal: 4 },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  historyModel: { fontSize: 17, color: colors.black },
  historyMeta: { fontSize: 13, color: colors.grayPrimary, marginTop: 2 },
  historyRate: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.accentText,
    fontVariant: ['tabular-nums'],
  },
}))
