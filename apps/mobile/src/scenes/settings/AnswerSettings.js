// 設定の中の「答え方」の画面。答えの長さ、考えてから答えるか、答え方の傾向、調べものの粘り強さ、
// なんでもで irodori-TTS が読み上げるときの声（読み上げる画面の声とは別）。
import React, { useState } from 'react'
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import ScreenTemplate from '../../components/ScreenTemplate'
import { themed } from '../../theme'
import { ANSWER_OPTIONS, useAnswerSettings } from '../../ai/answerSettings'
import { IRODORI_VOICES, irodoriCaption } from '../../ai/onnx/irodoriVoices'

export default function AnswerSettings() {
  const { t } = useTranslation()
  const [value, set] = useAnswerSettings()
  return (
    <ScreenTemplate edges={['right', 'left']}>
      {/* 声を言葉で説明する欄がキーボードに隠れないよう、入力中は欄が見えるところまで送る */}
      <KeyboardAwareScrollView
        bottomOffset={16}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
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
        <IrodoriVoice value={value} set={set} />
      </KeyboardAwareScrollView>
    </ScreenTemplate>
  )
}

// なんでもで irodori-TTS が読み上げるときの声。候補から選ぶか、言葉で説明する
function IrodoriVoice({ value, set }) {
  const { t } = useTranslation()
  const custom = value.irodoriVoice === 'custom'
  const [open, setOpen] = useState(custom)
  const caption = irodoriCaption(value.irodoriVoice, value.irodoriCustom)
  return (
    <View style={styles.card}>
      <Text style={styles.label}>{t('settings.answer.irodori.label')}</Text>
      <View style={styles.chips}>
        {IRODORI_VOICES.map((v) => {
          const on = value.irodoriVoice === v.key
          return (
            <Pressable
              key={v.key}
              testID={`settings-irodori-${v.key}`}
              onPress={() => {
                set('irodoriVoice', v.key)
                setOpen(false)
              }}
              style={[styles.chip, on && styles.chipOn]}
            >
              <Text maxFontSizeMultiplier={1.6} style={[styles.chipText, on && styles.chipTextOn]}>
                {t(`speak.voices.${v.key}`)}
              </Text>
            </Pressable>
          )
        })}
      </View>
      {!!caption && !custom && (
        <Text style={styles.hint} testID="settings-irodori-caption">
          {t('speak.captionShown', { caption })}
        </Text>
      )}
      <Pressable
        testID="settings-irodori-custom"
        onPress={() => {
          setOpen((o) => !o)
          set('irodoriVoice', 'custom')
        }}
      >
        <Text style={styles.link}>
          <Ionicons name={open ? 'chevron-down' : 'chevron-forward'} size={14} /> {t('speak.captionCustom')}
        </Text>
      </Pressable>
      {open && (
        <TextInput
          testID="settings-irodori-input"
          value={value.irodoriCustom}
          onChangeText={(text) => set('irodoriCustom', text)}
          placeholder={t('speak.captionPlaceholder')}
          placeholderTextColor={styles.placeholder.color}
          multiline
          style={styles.input}
        />
      )}
      <Text style={styles.hint}>{t('settings.answer.irodori.hint')}</Text>
    </View>
  )
}

const styles = themed((colors) => StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 32, gap: 16 },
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 16, backgroundColor: colors.fill },
  chipOn: { backgroundColor: colors.darkPurple },
  chipText: { fontSize: 14, color: colors.black },
  chipTextOn: { color: colors.white, fontWeight: '600' },
  link: { fontSize: 15, color: colors.accentText, marginHorizontal: 4 },
  input: {
    minHeight: 72,
    borderRadius: 12,
    padding: 12,
    fontSize: 16,
    color: colors.black,
    backgroundColor: colors.fill,
    textAlignVertical: 'top',
  },
  placeholder: { color: colors.grayPrimary },
}))
