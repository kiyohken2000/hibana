// 実行中と実行後の数値を画面の下に出す（読み込み、最初の出力まで、速さ、メモリ）。
import React, { useEffect, useState } from 'react'
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useTranslation } from 'react-i18next'
import { colors, themed } from '../../theme'
import { getDeviceStats } from '../../../modules/device-stats'

const fmtMs = (ms) => (ms == null ? '—' : ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`)
const fmtRate = (v, unit) => (v == null || !isFinite(v) ? '—' : `${v.toFixed(v < 1 ? 2 : 1)} ${unit}`)
const fmtMem = (b) => (b == null ? '—' : `${Math.round(b / 1024 ** 2)} MB`)

// 文字が大きいときは 2 列 2 段にする。バーが画面を占めすぎないように、拡大は 2 倍まで
const MAX_SCALE = 2

function Cell({ label, value, testID, wide, ios }) {
  return (
    <View style={[styles.cell, wide && styles.cellWide]} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={[styles.value, ios && styles.iosValue]} testID={testID} numberOfLines={1} maxFontSizeMultiplier={MAX_SCALE}>
        {value}
      </Text>
      <Text style={styles.label} numberOfLines={1} maxFontSizeMultiplier={MAX_SCALE}>
        {label}
      </Text>
    </View>
  )
}

// stats: useLlamaRnLLM の lastStats。rateUnit で速さの単位を、ttftLabel で 2 つ目の欄の名前を変えられる
// ios: Apple 風の画面で使う配色
export default function MetricsBar({ loadMs, stats, rate, rateUnit = 'tok/s', ttftLabel, ios }) {
  const { t } = useTranslation()
  const wide = useWindowDimensions().fontScale > 1.2
  const [memory, setMemory] = useState(null)

  useEffect(() => {
    const read = () => setMemory(getDeviceStats()?.appMemoryBytes ?? null)
    read()
    const id = setInterval(read, 2000)
    return () => clearInterval(id)
  }, [])

  return (
    <View style={[styles.bar, wide && styles.barWide, ios && styles.iosBar]} testID="metrics-bar">
      <Cell label={t('metrics.load')} value={fmtMs(loadMs)} testID="metric-load" wide={wide} ios={ios} />
      <Cell label={ttftLabel ?? t('metrics.ttft')} value={fmtMs(stats?.ttftMs)} testID="metric-ttft" wide={wide} ios={ios} />
      <Cell
        label={t('metrics.speed')}
        value={fmtRate(rate ?? stats?.predictedPerSec, rateUnit)}
        testID="metric-speed"
        wide={wide}
        ios={ios}
      />
      <Cell label={t('metrics.memory')} value={fmtMem(memory)} testID="metric-memory" wide={wide} ios={ios} />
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
  iosBar: { backgroundColor: colors.iosCell, borderTopColor: colors.iosSeparator },
  iosValue: { color: colors.black, fontWeight: '600' },
  barWide: { flexWrap: 'wrap', rowGap: 4 },
  cell: { flex: 1, alignItems: 'center' },
  cellWide: { flex: 0, width: '50%' },
  value: { fontSize: 13, fontWeight: '700', color: colors.accentText, fontVariant: ['tabular-nums'] },
  label: { fontSize: 10, color: colors.grayPrimary, marginTop: 1 },
}))
