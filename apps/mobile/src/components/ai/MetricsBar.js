// 実行中と実行後の数値を画面の下に出す（読み込み、最初の出力まで、速さ、メモリ）。
import React, { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { colors, themed } from '../../theme'
import { getDeviceStats } from '../../../modules/device-stats'

const fmtMs = (ms) => (ms == null ? '—' : ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`)
const fmtRate = (v, unit) => (v == null || !isFinite(v) ? '—' : `${v.toFixed(v < 1 ? 2 : 1)} ${unit}`)
const fmtMem = (b) => (b == null ? '—' : `${Math.round(b / 1024 ** 2)} MB`)

function Cell({ label, value, testID }) {
  return (
    <View style={styles.cell}>
      <Text style={styles.value} testID={testID} numberOfLines={1}>
        {value}
      </Text>
      <Text style={styles.label} numberOfLines={1}>
        {label}
      </Text>
    </View>
  )
}

// stats: useLlamaRnLLM の lastStats。rateUnit で速さの単位を、ttftLabel で 2 つ目の欄の名前を変えられる
export default function MetricsBar({ loadMs, stats, rate, rateUnit = 'tok/s', ttftLabel }) {
  const { t } = useTranslation()
  const [memory, setMemory] = useState(null)

  useEffect(() => {
    const read = () => setMemory(getDeviceStats()?.appMemoryBytes ?? null)
    read()
    const id = setInterval(read, 2000)
    return () => clearInterval(id)
  }, [])

  return (
    <View style={styles.bar} testID="metrics-bar">
      <Cell label={t('metrics.load')} value={fmtMs(loadMs)} testID="metric-load" />
      <Cell label={ttftLabel ?? t('metrics.ttft')} value={fmtMs(stats?.ttftMs)} testID="metric-ttft" />
      <Cell
        label={t('metrics.speed')}
        value={fmtRate(rate ?? stats?.predictedPerSec, rateUnit)}
        testID="metric-speed"
      />
      <Cell label={t('metrics.memory')} value={fmtMem(memory)} testID="metric-memory" />
    </View>
  )
}

const styles = themed((colors) => StyleSheet.create({
  bar: {
    flexDirection: 'row',
    paddingVertical: 6,
    paddingHorizontal: 8,
    backgroundColor: colors.lightGrayPurple,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.grayFifth,
  },
  cell: { flex: 1, alignItems: 'center' },
  value: { fontSize: 13, fontWeight: '700', color: colors.accentText, fontVariant: ['tabular-nums'] },
  label: { fontSize: 10, color: colors.grayPrimary, marginTop: 1 },
}))
