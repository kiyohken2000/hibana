import React from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import ScreenTemplate from '../../components/ScreenTemplate'
import { colors, fontSize } from '../../theme'

export default function Measure() {
  const { t } = useTranslation()
  return (
    <ScreenTemplate>
      <View style={styles.root}>
        <Text style={styles.title}>{t('screens.measure.title')}</Text>
        <Text style={styles.note}>{t('common.comingSoon')}</Text>
      </View>
    </ScreenTemplate>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: fontSize.xxxLarge,
    marginBottom: 8,
  },
  note: {
    color: colors.gray,
  },
})
