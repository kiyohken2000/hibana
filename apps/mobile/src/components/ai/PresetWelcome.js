// 初めて開いたときに 1 回だけ出す、おすすめセットの選択。
// 「あとで」で閉じられ、モデルのタブの先頭からいつでも入れられる。落とし始めたら閉じる。
import React, { useEffect, useState } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useTranslation } from 'react-i18next'
import { colors, fontSize, themed } from '../../theme'
import PresetSets from './PresetSets'
import { showToast } from '../../utils/showToast'

const KEY = '@hibana_preset_prompted_v1'

export default function PresetWelcome() {
  const { t } = useTranslation()
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => setVisible(v == null))
      .catch(() => {})
  }, [])

  const close = () => {
    setVisible(false)
    AsyncStorage.setItem(KEY, '1').catch(() => {})
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={close}
    >
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title}>{t('presets.welcomeTitle')}</Text>
          <Text style={styles.body}>{t('presets.welcomeBody')}</Text>
          <Text style={styles.hint}>{t('common.wifiHint')}</Text>
          <PresetSets
            onStarted={() => {
              close()
              showToast({
                title: t('presets.startedTitle'),
                body: t('presets.startedBody'),
              })
            }}
          />
        </ScrollView>
        <View style={styles.footer}>
          <Pressable
            testID="preset-skip"
            onPress={close}
            style={({ pressed }) => [styles.skip, pressed && styles.pressed]}
          >
            <Text style={styles.skipText}>{t('presets.later')}</Text>
          </Pressable>
          <Text style={styles.hint}>{t('presets.laterNote')}</Text>
        </View>
      </SafeAreaView>
    </Modal>
  )
}

const styles = themed((colors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.lightGrayPurple },
  content: { padding: 20, gap: 8 },
  title: { fontSize: fontSize.xxxLarge, fontWeight: '700', color: colors.black },
  body: { fontSize: 14, color: colors.black, lineHeight: 20 },
  hint: { fontSize: 12, color: colors.grayPrimary, marginBottom: 8 },
  footer: { paddingHorizontal: 20, paddingTop: 8, alignItems: 'center' },
  skip: { paddingVertical: 12, paddingHorizontal: 24 },
  skipText: { fontSize: 15, fontWeight: '600', color: colors.accentText },
  pressed: { opacity: 0.6 },
}))
