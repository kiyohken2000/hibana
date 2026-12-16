// 設定の中の「答え方」の画面。答えの長さ、考えてから答えるか、答え方の傾向、調べものの粘り強さ。
import React from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import ScreenTemplate from '../../components/ScreenTemplate'
import { themed } from '../../theme'
import { ANSWER_OPTIONS, useAnswerSettings } from '../../ai/answerSettings'

export default function AnswerSettings() {
  const { t } = useTranslation()
  const [value, set] = useAnswerSettings()
  return (
    <ScreenTemplate edges={['right', 'left']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.lead}>{t('settings.answer.lead')}</Text>
        {Object.entries(ANSWER_OPTIONS).map(([key, options]) => (
          <View key={key} style={styles.card}>
            <Text style={styles.label}>{t(`settings.answer.${key}.label`)}</Text>
            <View style={styles.segment}>
              {options.map((o) => {
                const on = value[key] === o
                return (
                  <Pressable
                    key={o}
                    testID={`settings-answer-${key}-${o}`}
                    onPress={() => !on && set(key, o)}
                    style={[styles.option, on && styles.optionOn]}
                  >
                    <Text maxFontSizeMultiplier={1.6} style={[styles.optionText, on && styles.optionTextOn]}>
                      {t(`settings.answer.${key}.${o}`)}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
            <Text style={styles.hint}>{t(`settings.answer.${key}.hint`)}</Text>
          </View>
        ))}
      </ScrollView>
    </ScreenTemplate>
  )
}

const styles = themed((colors) => StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 32, gap: 16 },
  lead: { fontSize: 14, lineHeight: 20, color: colors.grayPrimary, marginHorizontal: 4 },
  card: { backgroundColor: colors.graySixth, borderRadius: 22, padding: 16, gap: 10 },
  label: { fontSize: 17, fontWeight: '600', color: colors.black, marginHorizontal: 4 },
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
