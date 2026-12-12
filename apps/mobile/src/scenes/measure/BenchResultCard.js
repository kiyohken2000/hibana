// 標準ベンチの結果 1 件分の表示
import React from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { colors, themed } from '../../theme'
import SubmitResult from './SubmitResult'
import { backendLabel } from '../../ai/llama/accelerator'

const fmtMs = (ms) =>
  ms == null
    ? '—'
    : ms >= 1000
    ? `${(ms / 1000).toFixed(1)} s`
    : `${Math.round(ms)} ms`
const fmtRate = (v) => (v == null ? '—' : `${v} tok/s`)
const fmtMem = (b) =>
  b == null
    ? '—'
    : b >= 1024 ** 3
    ? `${(b / 1024 ** 3).toFixed(2)} GB`
    : `${Math.round(b / 1024 ** 2)} MB`
const fmtBattery = (a, b) =>
  a == null || b == null || a < 0 || b < 0
    ? '—'
    : `${Math.round(a * 100)}% → ${Math.round(b * 100)}%`

function Row({ label, value, strong }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.value, strong && styles.strong]}>{value}</Text>
    </View>
  )
}

const fmtPct = (v) => (v == null ? '—' : `${Math.round(v * 100)}%`)

// 決定モデル（d1、bge-m3）の結果。tok/s はないので、1 件あたりの時間と件/秒を出す
function DecisionRows({ r, t }) {
  const set = (key) => {
    const s = r[key]
    return (
      <>
        <Row label={t(`measure.result.${key}Avg`)} value={fmtMs(s?.avgMs)} />
        <Row
          label={t(`measure.result.${key}First`)}
          value={fmtMs(s?.firstMs)}
        />
        <Row
          label={t(`measure.result.${key}Accuracy`)}
          value={
            s?.accuracy == null
              ? '—'
              : `${fmtPct(s.accuracy)} (${Math.round(s.accuracy * s.items)}/${
                  s.items
                })`
          }
        />
      </>
    )
  }
  return (
    <>
      <Row label={t('measure.result.load')} value={fmtMs(r.loadMs)} />
      <Row
        label={t('measure.result.itemsPerSecLabel')}
        value={t('measure.result.itemsPerSec', { value: r.perSec ?? '—' })}
        strong
      />
      {set('yesno')}
      {set('choice')}
      <Row
        label={t('measure.result.peakMemory')}
        value={fmtMem(r.peakMemoryBytes)}
      />
    </>
  )
}

// onChanged: 登録や取り消しをしたあとに呼ぶ（履歴を読み直す）
export default function BenchResultCard({ result, onChanged }) {
  const { t, i18n } = useTranslation()
  const r = result
  const date = new Date(r.startedAt).toLocaleString(i18n.language)
  if (r.kind === 'decision') {
    return (
      <View style={styles.card} testID="bench-result">
        <Text style={styles.headline}>
          {r.env.device} · {r.model.name} {r.model.quant}
        </Text>
        <Text style={styles.big} testID="bench-tg">
          {t('measure.result.itemsPerSec', { value: r.perSec ?? '—' })}
        </Text>
        <Text style={styles.sub}>
          {date} · {backendLabel(r)} · {r.env.runtime}{' '}
          {r.env.runtimeVersion.split(' ')[0]}
        </Text>
        <View style={styles.rows}>
          <DecisionRows r={r} t={t} />
        </View>
        {!r.env.isDevice && (
          <Text style={styles.note}>{t('measure.result.simulator')}</Text>
        )}
        {r.id != null && <SubmitResult result={r} onChanged={onChanged} />}
      </View>
    )
  }
  return (
    <View style={styles.card} testID="bench-result">
      <Text style={styles.headline}>
        {r.env.device} · {r.model.name} {r.model.quant}
      </Text>
      <Text style={styles.big} testID="bench-tg">
        {fmtRate(r.short?.predictedPerSec)}
      </Text>
      <Text style={styles.sub}>
        {date} · {backendLabel(r)} · {r.env.runtime}{' '}
        {r.env.runtimeVersion.split(' ')[0]}
      </Text>
      <View style={styles.rows}>
        <Row label={t('measure.result.load')} value={fmtMs(r.loadMs)} />
        <Row label={t('measure.result.ttft')} value={fmtMs(r.short?.ttftMs)} />
        <Row
          label={t('measure.result.tgShort')}
          value={fmtRate(r.short?.predictedPerSec)}
          strong
        />
        <Row
          label={t('measure.result.ppLong', {
            tokens: r.long?.promptTokens ?? '—',
          })}
          value={fmtRate(r.long?.promptPerSec)}
        />
        <Row
          label={t('measure.result.tgLong')}
          value={fmtRate(r.long?.predictedPerSec)}
        />
        <Row
          label={t('measure.result.peakMemory')}
          value={fmtMem(r.peakMemoryBytes)}
        />
        {r.sustained && (
          <>
            <Row
              label={t('measure.result.sustainedAvg')}
              value={fmtRate(r.sustained.avgTokPerSec)}
            />
            <Row
              label={t('measure.result.retention')}
              value={
                r.sustained.retention == null
                  ? '—'
                  : `${Math.round(r.sustained.retention * 100)}%`
              }
            />
            <Row
              label={t('measure.result.perMinute')}
              value={r.sustained.perMinute.join(' · ')}
            />
            <Row
              label={t('measure.result.battery')}
              value={fmtBattery(
                r.sustained.batteryStart,
                r.sustained.batteryEnd,
              )}
            />
            <Row
              label={t('measure.result.thermal')}
              value={`${r.env.thermalAtStart} → ${r.sustained.thermalEnd}`}
            />
          </>
        )}
      </View>
      {!r.env.isDevice && (
        <Text style={styles.note}>{t('measure.result.simulator')}</Text>
      )}
      {r.id != null && <SubmitResult result={r} onChanged={onChanged} />}
    </View>
  )
}

const styles = themed((colors) => StyleSheet.create({
  card: {
    borderRadius: 14,
    backgroundColor: colors.lightGrayPurple,
    padding: 14,
  },
  headline: { fontSize: 14, fontWeight: '600', color: colors.accentText },
  big: {
    fontSize: 34,
    fontWeight: '800',
    color: colors.accentText,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  sub: { fontSize: 11, color: colors.grayPrimary },
  rows: { marginTop: 10 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 5,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.grayFifth,
  },
  label: { fontSize: 13, color: colors.grayPrimary, flexShrink: 1 },
  value: {
    fontSize: 13,
    color: colors.black,
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
    flexShrink: 1,
  },
  strong: { fontWeight: '700' },
  note: { fontSize: 11, color: colors.grayPrimary, marginTop: 8 },
}))
