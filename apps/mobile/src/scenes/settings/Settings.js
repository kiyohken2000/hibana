import React from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import ScreenTemplate from '../../components/ScreenTemplate'
import { colors, fontSize } from '../../theme'
import LlamaSmokeTest from './dev/LlamaSmokeTest'

export default function Settings() {
  const { t } = useTranslation()
  return (
    <ScreenTemplate>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.root}>
          <Text style={styles.title}>{t('screens.settings.title')}</Text>
          <Text style={styles.note}>{t('common.comingSoon')}</Text>
        </View>
        {__DEV__ && <LlamaSmokeTest />}
      </ScrollView>
    </ScreenTemplate>
  )
}

const styles = StyleSheet.create({
  scroll: {
    paddingVertical: 24,
  },
  root: {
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
