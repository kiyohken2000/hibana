import React from 'react'
import { ScrollView, StyleSheet, Text, TouchableOpacity } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import ScreenTemplate from '../../components/ScreenTemplate'
import { colors, fontSize, themed } from '../../theme'
import AboutSection from './AboutSection'
import AnswerSection from './AnswerSection'
import AppearanceSection from './AppearanceSection'
import DeviceSection from './DeviceSection'
import LocationSection from './LocationSection'
import MascotSection from './MascotSection'

export default function Settings() {
  const { t } = useTranslation()
  const navigation = useNavigation()
  return (
    <ScreenTemplate>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>{t('screens.settings.title')}</Text>
        <DeviceSection />
        <LocationSection />
        <AnswerSection />
        <AppearanceSection />
        <MascotSection />
        <AboutSection />
        {__DEV__ && (
          <TouchableOpacity
            style={styles.labButton}
            onPress={() => navigation.navigate('VerifyLab')}
          >
            <Text style={styles.labButtonText}>Open Verify Lab (dev)</Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    </ScreenTemplate>
  )
}

const styles = themed((colors) => StyleSheet.create({
  scroll: {
    paddingTop: 12,
    paddingBottom: 32,
  },
  title: {
    fontSize: fontSize.xxxLarge,
    fontWeight: '700',
    paddingHorizontal: 20,
  },
  labButton: {
    alignSelf: 'center',
    marginTop: 24,
    backgroundColor: colors.darkPurple,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  labButtonText: {
    color: colors.white,
    fontWeight: '600',
  },
}))
