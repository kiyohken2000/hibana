// 設定の「マスコット」。にもにゃんを出すかどうかを切り替える。
import React from 'react'
import { StyleSheet, Switch, Text, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { colors, themed } from '../../theme'
import Mascot, { useMascotSetting } from '../../components/Mascot'

export default function MascotSection() {
  const { t } = useTranslation()
  const [on, setOn] = useMascotSetting()
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{t('settings.mascot.title')}</Text>
      <View style={styles.card}>
        <View style={styles.row}>
          <View style={styles.text}>
            <Text style={styles.label}>{t('settings.mascot.show')}</Text>
            <Text style={styles.hint}>{t('settings.mascot.hint')}</Text>
          </View>
          <Switch
            testID="settings-mascot"
            value={on}
            onValueChange={setOn}
            trackColor={{ true: colors.switchOn }}
          />
        </View>
        {on && <Mascot mood="hello" size={160} style={styles.preview} />}
      </View>
    </View>
  )
}

const styles = themed((colors) => StyleSheet.create({
  section: { marginTop: 24, paddingHorizontal: 16 },
  sectionTitle: { fontSize: 13, color: colors.grayPrimary, marginBottom: 8, marginLeft: 16 },
  card: { backgroundColor: colors.graySixth, borderRadius: 22, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  text: { flex: 1 },
  label: { fontSize: 17, color: colors.black },
  hint: { fontSize: 13, color: colors.grayPrimary, marginTop: 2 },
  preview: { alignSelf: 'center', marginBottom: 14 },
}))
