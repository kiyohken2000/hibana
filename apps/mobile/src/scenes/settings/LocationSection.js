// 設定の「位置情報」。位置の許可は、ここのボタンを押したときだけ求める。
// 許可するまでは、天気や近くの見本も、これ何？の 📍 も出さない。
import React, { useState } from 'react'
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { colors, themed } from '../../theme'
import { requestLocation, useLocationPermission } from '../../ai/place'

export default function LocationSection() {
  const { t } = useTranslation()
  const { status, canAskAgain } = useLocationPermission()
  const [asking, setAsking] = useState(false)

  const allow = async () => {
    setAsking(true)
    try {
      await requestLocation()
    } finally {
      setAsking(false)
    }
  }

  const granted = status === 'granted'
  // 一度断ると、iOS ではもうダイアログを出せない。設定アプリを開いてもらう
  const openSettings = status === 'denied' && !canAskAgain

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{t('settings.location.title')}</Text>
      <View style={styles.card}>
        <View style={styles.body}>
          <Text style={styles.hint}>{t('settings.location.hint')}</Text>
          <Text style={styles.status} testID="settings-location-status">
            {t(
              `settings.location.status.${
                granted ? 'granted' : status === 'denied' ? 'denied' : 'off'
              }`,
            )}
          </Text>
        </View>
        {!granted && status !== 'unknown' && (
          <Pressable
            testID="settings-location-allow"
            disabled={asking}
            onPress={openSettings ? () => Linking.openSettings() : allow}
            style={({ pressed }) => [
              styles.button,
              (pressed || asking) && styles.pressed,
            ]}
          >
            <Text style={styles.buttonText}>
              {t(
                openSettings
                  ? 'settings.location.openSettings'
                  : 'settings.location.allow',
              )}
            </Text>
          </Pressable>
        )}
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
  body: { paddingHorizontal: 16, paddingVertical: 14 },
  hint: { fontSize: 13, color: colors.grayPrimary, lineHeight: 19 },
  status: { fontSize: 17, color: colors.black, marginTop: 8 },
  button: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.grayFifth,
    paddingVertical: 14,
    alignItems: 'center',
  },
  pressed: { opacity: 0.5 },
  buttonText: { fontSize: 17, color: colors.purple, fontWeight: '600' },
}))
