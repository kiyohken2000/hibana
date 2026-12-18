// ツール呼び出しテスト（bench/toolcall.js）の画面。「測る」タブから開く。
// モデルを選んで決まった問題を流し、道具の選び方・引数・速さをモデルごとの表で比べる。
import React, { useCallback, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import { useKeepAwake } from 'expo-keep-awake'
import ScreenTemplate from '../../components/ScreenTemplate'
import Mascot from '../../components/Mascot'
import ModelPicker from '../../components/ai/ModelPicker'
import ModelGate from '../../components/ai/ModelGate'
import { colors, themed } from '../../theme'
import { useGenreModel } from '../../ai/useGenreModel'
import { TOOLBENCH_CASES, TOOLBENCH_VERSION, runToolBench } from '../../bench/toolcall'
import { clearToolResults, latestToolResults, saveToolResult } from '../../bench/history'

const DEFAULT_MODEL_ID = 'qwen3.5-2b-q4km'
// 道具は合っているが引数が違うときの色（iOS のオレンジ）
const PARTIAL = '#ff9500'

function KeepAwake() {
  useKeepAwake()
  return null
}

const argsLine = (args) => {
  if (!args) return ''
  const s = JSON.stringify(args)
  return s === '{}' ? '' : s.length > 60 ? `${s.slice(0, 60)}…` : s
}

function CaseRow({ item, result, lang, t }) {
  const mark = result.argsOk ? '✓' : result.toolOk ? '△' : '✗'
  const tint = result.argsOk ? colors.success : result.toolOk ? PARTIAL : colors.redSecondary
  return (
    <View style={styles.caseRow} testID={`toolbench-case-${item.id}`}>
      <Text style={[styles.caseMark, { color: tint }]}>{mark}</Text>
      <View style={styles.flex}>
        <Text style={styles.caseQ} numberOfLines={2}>{item[lang] ?? item.en}</Text>
        <Text style={styles.caseA} numberOfLines={2}>
          {result.called
            ? `${result.called} ${argsLine(result.args)}${result.format === 'repaired' ? ` ${t('toolBench.repaired')}` : ''}`
            : result.error
              ? t('toolBench.error')
              : t('toolBench.noTool')}
          {' · '}
          {(result.ms / 1000).toFixed(1)} s
        </Text>
      </View>
    </View>
  )
}

export default function ToolBench() {
  const { t, i18n } = useTranslation()
  const lang = i18n.language?.startsWith('ja') ? 'ja' : 'en'
  const { models, model, select, status, downloaded } = useGenreModel(['text', 'vlm'], DEFAULT_MODEL_ID, {
    prefKey: 'toolbench',
  })
  const [step, setStep] = useState(null)
  const [done, setDone] = useState([])
  const [error, setError] = useState(null)
  const [latest, setLatest] = useState(null)
  const [table, setTable] = useState([])
  const stopRef = useRef(false)
  const running = step != null

  const reload = useCallback(() => {
    latestToolResults(TOOLBENCH_VERSION)
      .then((rows) => setTable(rows.filter((r) => r.lang === lang)))
      .catch((e) => console.warn('[toolbench] history:', e?.message ?? e))
  }, [lang])
  useFocusEffect(reload)

  const start = async () => {
    if (!model || running) return
    stopRef.current = false
    setError(null)
    setLatest(null)
    setDone([])
    try {
      const r = await runToolBench(model, {
        lang,
        onStep: setStep,
        onProgress: (_n, _total, c) => setDone((prev) => [...prev, c]),
        shouldStop: () => stopRef.current,
      })
      if (!r.stopped) await saveToolResult(r)
      setLatest(r)
      reload()
    } catch (e) {
      setError(e?.message ?? String(e))
    } finally {
      setStep(null)
    }
  }

  const confirmClear = () =>
    Alert.alert(t('toolBench.clearTitle'), t('toolBench.clearBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('measure.clear'), style: 'destructive', onPress: () => clearToolResults().then(reload) },
    ])

  const shown = running ? done : latest?.cases ?? []
  const sorted = [...table].sort((a, b) => b.argsRate - a.argsRate || b.toolRate - a.toolRate || a.avgMs - b.avgMs)

  return (
    <ScreenTemplate edges={['right', 'left']}>
      {running && <KeepAwake />}
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.lead}>{t('toolBench.lead', { count: TOOLBENCH_CASES.length })}</Text>
        <View style={styles.pickerWrap} pointerEvents={running ? 'none' : 'auto'}>
          <ModelPicker models={models} model={model} onSelect={select} status={status} />
          <ModelGate model={model} status={status} />
        </View>
        {!!model && !model.agent && <Text style={styles.note}>{t('toolBench.notAgent')}</Text>}

        {running ? (
          <View style={styles.progress}>
            <View style={styles.progressRow}>
              <ActivityIndicator size="small" color={colors.purple} />
              <Text style={styles.progressText}>
                {step === 'load' || step === 'warm'
                  ? t('toolBench.loading')
                  : t('toolBench.progress', { done: done.length, total: TOOLBENCH_CASES.length })}
              </Text>
            </View>
            <Pressable testID="toolbench-stop" onPress={() => (stopRef.current = true)} style={[styles.button, styles.stop]}>
              <Text style={styles.buttonText}>{t('common.stop')}</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable
            testID="toolbench-start"
            onPress={start}
            disabled={!downloaded}
            style={[styles.button, !downloaded && styles.disabled]}
          >
            <Text style={styles.buttonText}>{t('toolBench.start')}</Text>
          </Pressable>
        )}
        {!!error && (
          <>
            <Mascot mood="error" size={120} style={styles.mascot} />
            <Text style={styles.error}>{t('measure.failed', { error })}</Text>
          </>
        )}

        {!!latest && !running && (
          <View style={styles.summary} testID="toolbench-summary">
            <Text style={styles.summaryTitle}>
              {latest.model.name} {latest.model.quant}
              {latest.stopped ? ` · ${t('toolBench.stopped')}` : ''}
            </Text>
            <View style={styles.scoreRow}>
              <Score label={t('toolBench.toolRate')} value={`${latest.toolRate}%`} />
              <Score label={t('toolBench.argsRate')} value={`${latest.argsRate}%`} />
              <Score label={t('toolBench.avg')} value={`${(latest.avgMs / 1000).toFixed(1)} s`} />
            </View>
            {latest.nativeRate != null && (
              <Text style={styles.note}>{t(latest.nativeRate < 100 ? 'toolBench.nativeRateSome' : 'toolBench.nativeRate', { value: latest.nativeRate })}</Text>
            )}
          </View>
        )}

        {shown.length > 0 && (
          <View style={styles.group}>
            {shown.map((c, i) => {
              const item = TOOLBENCH_CASES.find((x) => x.id === c.id)
              return (
                <View key={c.id} style={i > 0 && styles.divider}>
                  <CaseRow item={item} result={c} lang={lang} t={t} />
                </View>
              )
            })}
          </View>
        )}
        {shown.length > 0 && <Text style={styles.note}>{t('toolBench.legend')}</Text>}

        <View style={styles.tableHeader}>
          <Text style={styles.sectionTitle}>{t('toolBench.compare')}</Text>
          {table.length > 0 && (
            <Pressable onPress={confirmClear} hitSlop={8}>
              <Text style={styles.clear}>{t('measure.clear')}</Text>
            </Pressable>
          )}
        </View>
        {sorted.length === 0 ? (
          <Text style={styles.note}>{t('toolBench.noResults')}</Text>
        ) : (
          <View style={styles.group} testID="toolbench-table">
            <View style={[styles.tableRow, styles.tableHead]}>
              <Text style={[styles.cellModel, styles.headText]}>{t('toolBench.model')}</Text>
              <Text style={[styles.cell, styles.headText]}>{t('toolBench.toolShort')}</Text>
              <Text style={[styles.cell, styles.headText]}>{t('toolBench.argsShort')}</Text>
              <Text style={[styles.cell, styles.headText]}>{t('toolBench.avgShort')}</Text>
            </View>
            {sorted.map((r) => (
              <View key={r.id} style={[styles.tableRow, styles.divider]}>
                <Text style={styles.cellModel} numberOfLines={2}>{r.model.name}</Text>
                <Text style={styles.cell}>{r.toolRate}%</Text>
                <Text style={[styles.cell, styles.cellStrong]}>{r.argsRate}%</Text>
                <Text style={styles.cell}>{(r.avgMs / 1000).toFixed(1)}s</Text>
              </View>
            ))}
          </View>
        )}
        <Text style={styles.note}>{t('toolBench.offlineNote')}</Text>
      </ScrollView>
    </ScreenTemplate>
  )
}

function Score({ label, value }) {
  return (
    <View style={styles.score}>
      <Text style={styles.scoreValue}>{value}</Text>
      <Text style={styles.scoreLabel}>{label}</Text>
    </View>
  )
}

const styles = themed((colors) => StyleSheet.create({
  scroll: { paddingTop: 12, paddingBottom: 40, paddingHorizontal: 16, gap: 14 },
  flex: { flex: 1 },
  lead: { fontSize: 14, color: colors.grayPrimary, paddingHorizontal: 4, lineHeight: 20 },
  note: { fontSize: 13, color: colors.grayPrimary, paddingHorizontal: 4, lineHeight: 19 },
  pickerWrap: { marginHorizontal: -16, marginVertical: -8 },
  group: { borderRadius: 22, overflow: 'hidden', backgroundColor: colors.graySixth },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.grayFifth },
  button: {
    minHeight: 50,
    borderRadius: 25,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.darkPurple,
  },
  stop: { backgroundColor: colors.pink },
  disabled: { opacity: 0.35 },
  buttonText: { color: colors.white, fontWeight: '600', fontSize: 17 },
  mascot: { alignSelf: 'center', marginBottom: 8 },
  error: { color: colors.redSecondary, fontSize: 13 },
  progress: { borderRadius: 22, backgroundColor: colors.lightGrayPurple, padding: 16, gap: 12 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  progressText: { fontSize: 15, color: colors.black, fontWeight: '600' },
  summary: { borderRadius: 22, backgroundColor: colors.lightGrayPurple, padding: 16, gap: 10 },
  summaryTitle: { fontSize: 17, fontWeight: '600', color: colors.black },
  scoreRow: { flexDirection: 'row', gap: 8 },
  score: { flex: 1, alignItems: 'center', gap: 2 },
  scoreValue: { fontSize: 24, fontWeight: '700', color: colors.accentText, fontVariant: ['tabular-nums'] },
  scoreLabel: { fontSize: 12, color: colors.grayPrimary, textAlign: 'center' },
  caseRow: { flexDirection: 'row', gap: 10, paddingVertical: 10, paddingHorizontal: 16, alignItems: 'flex-start' },
  caseMark: { fontSize: 17, fontWeight: '700', width: 18, textAlign: 'center' },
  caseQ: { fontSize: 15, color: colors.black },
  caseA: { fontSize: 12, color: colors.grayPrimary, marginTop: 2 },
  tableHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 },
  sectionTitle: { fontSize: 22, fontWeight: '700', color: colors.black, paddingHorizontal: 4 },
  clear: { color: colors.pink, fontSize: 15 },
  tableRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 16, gap: 6 },
  tableHead: { paddingVertical: 8 },
  headText: { fontSize: 12, color: colors.grayPrimary, fontWeight: '600' },
  cellModel: { flex: 2.2, fontSize: 14, color: colors.black },
  cell: { flex: 1, fontSize: 14, color: colors.black, textAlign: 'right', fontVariant: ['tabular-nums'] },
  cellStrong: { fontWeight: '700', color: colors.accentText },
}))
