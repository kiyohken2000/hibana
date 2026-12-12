// 「試す」タブ: やりたいこと別の画面の一覧。名前は動詞で、ジャンル名は小さく添える。
import React from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import ScreenTemplate from '../../components/ScreenTemplate'
import Mascot from '../../components/Mascot'
import { colors, fontSize, themed } from '../../theme'

// screen が null のものはまだ作っていない
export const TASKS = [
  { key: 'assistant', screen: 'Assistant', icon: '✨' },
  { key: 'chat', screen: 'Chat', icon: '💬' },
  { key: 'research', screen: 'Research', icon: '🔎' },
  { key: 'translate', screen: 'Translate', icon: '🌐' },
  { key: 'vision', screen: 'Vision', icon: '📷' },
  { key: 'extract', screen: 'Extract', icon: '🧾' },
  { key: 'draw', screen: 'Draw', icon: '🎨' },
  { key: 'decide', screen: 'Decide', icon: '🗂️' },
  { key: 'speak', screen: 'Speak', icon: '🔊' },
  { key: 'transcribe', screen: 'Transcribe', icon: '🎙️' },
]

export default function Try() {
  const { t } = useTranslation()
  const navigation = useNavigation()
  return (
    <ScreenTemplate>
      <ScrollView contentContainerStyle={styles.scroll}>
        {/* 見出しと説明の右に、にもにゃんを上に寄せて出す */}
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.title}>{t('screens.try.title')}</Text>
            <Text style={styles.lead}>{t('try.lead')}</Text>
          </View>
          <Mascot mood="hello" size={120} />
        </View>
        {TASKS.map((task) => {
          const ready = !!task.screen
          return (
            <Pressable
              key={task.key}
              testID={`task-${task.key}`}
              disabled={!ready}
              onPress={() => navigation.navigate(task.screen)}
              style={({ pressed }) => [styles.card, !ready && styles.disabled, pressed && styles.pressed]}
            >
              <Text style={styles.icon}>{task.icon}</Text>
              <View style={styles.cardBody}>
                <Text style={styles.cardTitle}>{t(`try.tasks.${task.key}.title`)}</Text>
                <Text style={styles.cardDesc}>{t(`try.tasks.${task.key}.desc`)}</Text>
                <Text style={styles.genre}>{t(`try.tasks.${task.key}.genre`)}</Text>
              </View>
              {!ready && <Text style={styles.soon}>{t('common.comingSoon')}</Text>}
            </Pressable>
          )
        })}
        <Text style={styles.offline}>{t('try.offlineHint')}</Text>
      </ScrollView>
    </ScreenTemplate>
  )
}

const styles = themed((colors) => StyleSheet.create({
  scroll: { paddingTop: 12, paddingBottom: 32, paddingHorizontal: 16 },
  title: { fontSize: fontSize.xxxLarge, fontWeight: '700', paddingHorizontal: 4 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 16 },
  headerText: { flex: 1 },
  lead: { fontSize: 14, color: colors.grayPrimary, marginTop: 4, paddingHorizontal: 4 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    marginBottom: 10,
    borderRadius: 14,
    backgroundColor: colors.graySixth,
  },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.6 },
  icon: { fontSize: 28 },
  cardBody: { flex: 1 },
  cardTitle: { fontSize: 17, fontWeight: '700', color: colors.black },
  cardDesc: { fontSize: 13, color: colors.black, marginTop: 2 },
  genre: { fontSize: 11, color: colors.grayPrimary, marginTop: 4 },
  soon: { fontSize: 11, color: colors.grayPrimary },
  offline: { fontSize: 12, color: colors.grayPrimary, marginTop: 12, paddingHorizontal: 4, lineHeight: 18 },
}))
