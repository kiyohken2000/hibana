// 設定の「外観」。端末に合わせる / ライト / ダーク を選ぶ。
import React from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { themed } from '../../theme'
import { APPEARANCES, useAppearanceSetting } from '../../theme/ThemeProvider'

export default function AppearanceSection() {
  const { t } = useTranslation()
  const [value, setValue] = useAppearanceSetting()
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{t('settings.appearance.title')}</Text>
      <View style={styles.card}>
        <View style={styles.segment}>
          {APPEARANCES.map((a) => {
            const on = value === a
            return (
              <Pressable
                key={a}
                testID={`settings-appearance-${a}`}
                onPress={() => !on && setValue(a)}
                style={[styles.option, on && styles.optionOn]}
              >
                <Text maxFontSizeMultiplier={1.6} style={[styles.optionText, on && styles.optionTextOn]}>
                  {t(`settings.appearance.${a}`)}
                </Text>
              </Pressable>
            )
          })}
        </View>
        <Text style={styles.hint}>{t('settings.appearance.hint')}</Text>
      </View>
    </View>
  )
}

const styles = themed((colors) => StyleSheet.create({
  section: { marginTop: 24, paddingHorizontal: 16 },
  sectionTitle: { fontSize: 13, color: colors.grayPrimary, marginBottom: 8, marginLeft: 16 },
  card: { backgroundColor: colors.graySixth, borderRadius: 22, padding: 16, gap: 12 },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.grayFifth,
    borderRadius: 18,
    padding: 2,
  },
  option: { flex: 1, paddingVertical: 8, borderRadius: 16, alignItems: 'center' },
  optionOn: { backgroundColor: colors.segmentOn },
  optionText: { textAlign: 'center', fontSize: 14, color: colors.grayPrimary },
  optionTextOn: { color: colors.black, fontWeight: '600' },
  hint: { fontSize: 13, color: colors.grayPrimary, marginHorizontal: 4 },
}))
