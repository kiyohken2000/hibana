// 設定の「この端末」: 機種名、OS、搭載メモリ。Android では NPU を使うかの切り替えも（試験的）。
import React from 'react'
import { Platform, StyleSheet, Switch, Text, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { colors, themed } from '../../theme'
import { NPU_SUPPORTED_PLATFORM, useNpuSetting } from '../../ai/llama/accelerator'
import { getDeviceInfo } from '../../utils/deviceInfo'

function Row({ label, value, first }) {
  return (
    <View style={[styles.row, !first && styles.divider]}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value} numberOfLines={2} maxFontSizeMultiplier={2} selectable>
        {value ?? '—'}
      </Text>
    </View>
  )
}

function NpuRow() {
  const { t } = useTranslation()
  const [on, setOn] = useNpuSetting()
  return (
    <View style={[styles.row, styles.divider]}>
      <View style={styles.text}>
        <Text style={styles.label}>{t('settings.device.npu')}</Text>
        <Text style={styles.hint}>{t('settings.device.npuHint')}</Text>
      </View>
      <Switch
        testID="settings-npu"
        value={on}
        onValueChange={setOn}
        trackColor={{ true: colors.switchOn }}
      />
    </View>
  )
}

export default function DeviceSection() {
  const { t } = useTranslation()
  const info = getDeviceInfo()
  // シミュレータは機種名が「Simulator iOS」のように自分で名乗るので、そのときは足さない
  const model = info.isDevice || /simulator|emulator/i.test(info.model ?? '')
    ? info.model
    : `${info.model ?? '—'} ${t(Platform.OS === 'android' ? 'settings.device.emulator' : 'settings.device.simulator')}`
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{t('settings.device.title')}</Text>
      <View style={styles.card}>
        <Row first label={t('settings.device.model')} value={model} />
        <Row label={t('settings.device.os')} value={info.os} />
        <Row
          label={t('settings.device.ram')}
          value={info.ramGB ? `${info.ramGB} GB` : null}
        />
        {NPU_SUPPORTED_PLATFORM && <NpuRow />}
      </View>
    </View>
  )
}

const styles = themed((colors) => StyleSheet.create({
  section: { marginTop: 24, paddingHorizontal: 16 },
  sectionTitle: {
    fontSize: 13,
    color: colors.grayPrimary,
    marginBottom: 8,
    marginLeft: 16,
  },
  card: {
    backgroundColor: colors.graySixth,
    borderRadius: 22,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.grayFifth,
  },
  label: { fontSize: 17, color: colors.black },
  value: { fontSize: 17, color: colors.grayPrimary, flexShrink: 1 },
  text: { flex: 1 },
  hint: { fontSize: 12, color: colors.grayPrimary, marginTop: 4, lineHeight: 17 },
}))
