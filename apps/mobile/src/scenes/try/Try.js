// 「試す」タブ: やりたいこと別の画面の一覧。名前は動詞で、ジャンル名は小さく添える。
import React from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useNavigation } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import ScreenTemplate from '../../components/ScreenTemplate'
import Mascot from '../../components/Mascot'
import { useOffline } from '../../utils/network'
import { APP_MODELS, genresOf } from '../../ai/catalogView'
import { useModelStatuses } from '../../ai/modelManager'
import { colors, fontSize, themed } from '../../theme'

// needs: 使うのに要るモデルのジャンル。組ごとに、どれか 1 つを落としてあれば使える
export const TASKS = [
  { key: 'assistant', screen: 'Assistant', icon: 'sparkles', tint: '#5856d6', needs: [['decide'], ['text'], ['vlm'], ['tts'], ['stt']] },
  { key: 'chat', screen: 'Chat', icon: 'chatbubble', tint: '#34c759', needs: [['text', 'vlm']] },
  { key: 'research', screen: 'Research', icon: 'search', tint: '#007aff', needs: [['text', 'vlm']], agent: true },
  { key: 'translate', screen: 'Translate', icon: 'language', tint: '#32ade6', needs: [['translate', 'text']] },
  { key: 'vision', screen: 'Vision', icon: 'camera', tint: '#8e8e93', needs: [['vlm']] },
  { key: 'extract', screen: 'Extract', icon: 'receipt', tint: '#ff9500', needs: [['vlm']] },
  { key: 'draw', screen: 'Draw', icon: 'color-palette', tint: '#ff2d55', needs: [['image-gen'], ['guard']] },
  { key: 'decide', screen: 'Decide', icon: 'git-branch', tint: '#af52de', needs: [['decide']] },
  { key: 'speak', screen: 'Speak', icon: 'volume-high', tint: '#ff3b30', needs: [['tts']] },
  { key: 'transcribe', screen: 'Transcribe', icon: 'mic', tint: '#00a89d', needs: [['stt']] },
]

// 似た仕事ごとのまとまり。この順に並べる
const GROUPS = [
  ['assistant'],
  ['chat', 'research', 'translate'],
  ['vision', 'extract', 'draw'],
  ['decide', 'speak', 'transcribe'],
].map((keys) => keys.map((key) => TASKS.find((task) => task.key === key)))

const NO_MODELS = []

export default function Try() {
  const { t } = useTranslation()
  const navigation = useNavigation()
  // 通信できないときは、いまこの端末で使えるものが分かるようにする（モデルはもう落とせない）
  const offline = useOffline()
  const statuses = useModelStatuses(offline ? APP_MODELS : NO_MODELS)
  const usable = (task) =>
    task.needs.every((genres) =>
      APP_MODELS.some(
        (m) =>
          statuses[m.id]?.state === 'downloaded' &&
          (!task.agent || m.agent) &&
          genresOf(m).some((g) => genres.includes(g)),
      ),
    )
  return (
    <ScreenTemplate>
      <ScrollView contentContainerStyle={styles.scroll}>
        {/* 見出しと説明の右に、にもにゃんを上に寄せて出す */}
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.title} maxFontSizeMultiplier={1.5}>{t('screens.try.title')}</Text>
            <Text style={styles.lead}>{t('try.lead')}</Text>
          </View>
          <Mascot mood="hello" size={120} />
        </View>
        {offline && (
          <View style={styles.offlineBox} testID="try-offline">
            <Text style={styles.offlineTitle}><Ionicons name="cloud-offline-outline" size={17} /> {t('try.offlineNow')}</Text>
            <Text style={styles.cardDesc}>{t('try.offlineBody')}</Text>
          </View>
        )}
        {GROUPS.map((group) => (
          <View key={group[0].key} style={styles.group}>
            {group.map((task, i) => (
              <Pressable
                key={task.key}
                testID={`task-${task.key}`}
                accessibilityRole="button"
                onPress={() => navigation.navigate(task.screen)}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <View style={[styles.tile, { backgroundColor: task.tint }]}>
                  <Ionicons name={task.icon} size={21} color={colors.white} />
                </View>
                <View style={[styles.rowBody, i > 0 && styles.divider]}>
                  <View style={styles.rowText}>
                    <Text style={styles.cardTitle}>{t(`try.tasks.${task.key}.title`)}</Text>
                    <Text style={styles.cardDesc}>{t(`try.tasks.${task.key}.desc`)}</Text>
                    <Text style={styles.genre}>{t(`try.tasks.${task.key}.genre`)}</Text>
                    {offline && (
                      <Text testID={`offline-${task.key}`} style={styles.offlineState}>
                        {usable(task) ? `✓ ${t('try.offlineReady')}` : t('try.offlineNoModel')}
                      </Text>
                    )}
                  </View>
                  <Ionicons name="chevron-forward" size={17} color={colors.grayFourth} />
                </View>
              </Pressable>
            ))}
          </View>
        ))}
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
  group: {
    marginBottom: 20,
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: colors.graySixth,
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16 },
  pressed: { backgroundColor: colors.iosFill },
  tile: {
    width: 36,
    height: 36,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  // 区切り線は文字の左端から引く
  rowBody: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingRight: 14,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.grayFourth,
  },
  rowText: { flex: 1 },
  cardTitle: { fontSize: 17, fontWeight: '600', color: colors.black },
  cardDesc: { fontSize: 13, lineHeight: 18, color: colors.grayPrimary, marginTop: 2 },
  genre: { fontSize: 11, color: colors.grayPrimary, marginTop: 4 },
  offlineBox: { borderRadius: 22, padding: 16, gap: 4, marginBottom: 20, backgroundColor: colors.lightGrayPurple },
  offlineTitle: { fontSize: 16, fontWeight: '700', color: colors.black },
  offlineState: { fontSize: 13, fontWeight: '600', color: colors.accentText, marginTop: 4 },
  offline: { fontSize: 12, color: colors.grayPrimary, marginTop: 12, paddingHorizontal: 4, lineHeight: 18 },
}))
