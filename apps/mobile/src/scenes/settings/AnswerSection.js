// 設定の「答え方」の行。今の選び方を短く見せ、押すと答え方の画面を開く。
import React from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { colors, themed } from '../../theme'
import { ANSWER_OPTIONS, useAnswerSettings } from '../../ai/answerSettings'

export default function AnswerSection() {
  const { t } = useTranslation()
  const navigation = useNavigation()
  const [value] = useAnswerSettings()
  // 「ふつう」以外に変えたものだけを並べる（考えるはオンのときだけ）
  const changed = Object.keys(ANSWER_OPTIONS)
    .filter((k) => value[k] !== (k === 'thinking' ? 'off' : 'normal'))
    .map((k) => (k === 'thinking' ? t('settings.answer.thinking.short') : t(`settings.answer.${k}.${value[k]}`)))
  // なんでもの irodori の声も、指定したときだけ
  if (value.irodoriVoice && value.irodoriVoice !== 'none') changed.push(t(`speak.voices.${value.irodoriVoice}`))
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{t('settings.answer.title')}</Text>
      <Pressable
        testID="settings-answer"
        accessibilityRole="button"
        onPress={() => navigation.navigate('AnswerSettings')}
        style={styles.card}
      >
        <View style={styles.body}>
          <Text style={styles.label}>{t('settings.answer.row')}</Text>
          <Text style={styles.summary} numberOfLines={1}>
            {changed.length ? changed.join('・') : t('settings.answer.default')}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.grayPrimary} />
      </Pressable>
    </View>
  )
}

const styles = themed((colors) => StyleSheet.create({
  section: { marginTop: 24, paddingHorizontal: 16 },
  sectionTitle: { fontSize: 13, color: colors.grayPrimary, marginBottom: 8, marginLeft: 16 },
  card: {
    backgroundColor: colors.graySixth,
    borderRadius: 22,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  body: { flex: 1, gap: 2 },
  label: { fontSize: 17, color: colors.black },
  summary: { fontSize: 13, color: colors.grayPrimary },
}))
