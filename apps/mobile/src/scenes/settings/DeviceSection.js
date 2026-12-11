// 設定の「この端末」: 機種名、OS、搭載メモリ。
import React from 'react'
import { Platform, StyleSheet, Text, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { themed } from '../../theme'
import { getDeviceInfo } from '../../utils/deviceInfo'

function Row({ label, value, first }) {
  return (
    <View style={[styles.row, !first && styles.divider]}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value} numberOfLines={1} selectable>
        {value ?? '—'}
      </Text>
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
    marginLeft: 4,
  },
  card: {
    backgroundColor: colors.graySixth,
    borderRadius: 12,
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
    borderTopColor: colors.grayFourth,
  },
  label: { fontSize: 15, color: colors.black },
  value: { fontSize: 15, color: colors.grayPrimary, flexShrink: 1 },
}))
