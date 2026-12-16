// 設定の「ウェブ検索」。Tavily と Exa の API キーをそれぞれ保存でき、上の切り替えで使う方を選ぶ。
// キーは端末の中（SecureStore）にだけ置く。保存のときに 1 回検索して、キーが使えるか確かめる。
import React, { useState } from 'react'
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { colors, themed } from '../../theme'
import {
  SEARCH_PROVIDERS,
  clearWebSearch,
  saveWebSearch,
  setWebSearchProvider,
  useWebSearchSettings,
} from '../../ai/agent/webSearch'

const IDS = Object.keys(SEARCH_PROVIDERS)

export default function WebSearchSection() {
  const { t } = useTranslation()
  const { active, saved, ready } = useWebSearchSettings()
  const [key, setKey] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const name = SEARCH_PROVIDERS[active]?.label ?? active

  const pick = (id) => {
    if (id === active) return
    setKey('')
    setError('')
    setWebSearchProvider(id)
  }

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      await saveWebSearch(active, key)
      setKey('')
    } catch (e) {
      setError(e?.message ?? String(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{t('settings.webSearch.title')}</Text>
      <View style={styles.card}>
        <Text style={styles.hint}>{t('settings.webSearch.hint')}</Text>
        <View style={styles.segment}>
          {IDS.map((id) => {
            const on = active === id
            return (
              <Pressable
                key={id}
                testID={`settings-websearch-${id}`}
                onPress={() => pick(id)}
                style={[styles.option, on && styles.optionOn]}
              >
                <Text maxFontSizeMultiplier={1.6} style={[styles.optionText, on && styles.optionTextOn]}>
                  {saved[id] ? '✓ ' : ''}
                  {SEARCH_PROVIDERS[id].label}
                </Text>
              </Pressable>
            )
          })}
        </View>
        {ready ? (
          <>
            <Text style={styles.status} testID="settings-websearch-status">
              {t('settings.webSearch.on', { name })}
            </Text>
            <Pressable
              testID="settings-websearch-clear"
              onPress={() => clearWebSearch(active)}
              style={({ pressed }) => [styles.button, pressed && styles.pressed]}
            >
              <Text style={[styles.buttonText, styles.danger]}>
                {t('settings.webSearch.clear', { name })}
              </Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={styles.status} testID="settings-websearch-off">
              {t('settings.webSearch.noKey', { name })}
            </Text>
            <Pressable onPress={() => Linking.openURL(SEARCH_PROVIDERS[active].signup)}>
              <Text style={styles.link}>{t('settings.webSearch.getKey', { name })}</Text>
            </Pressable>
            <TextInput
              testID="settings-websearch-key"
              value={key}
              onChangeText={setKey}
              placeholder={t('settings.webSearch.placeholder', { name })}
              placeholderTextColor={colors.grayPrimary}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
              textContentType="none"
              style={styles.input}
            />
            {!!error && <Text style={styles.error}>{t('settings.webSearch.failed', { error })}</Text>}
            <Pressable
              testID="settings-websearch-save"
              disabled={saving || !key.trim()}
              onPress={save}
              style={({ pressed }) => [
                styles.button,
                (pressed || saving || !key.trim()) && styles.pressed,
              ]}
            >
              {saving ? (
                <ActivityIndicator size="small" color={colors.purple} />
              ) : (
                <Text style={styles.buttonText}>{t('settings.webSearch.save')}</Text>
              )}
            </Pressable>
          </>
        )}
      </View>
    </View>
  )
}

const styles = themed((colors) => StyleSheet.create({
  section: { marginTop: 24, paddingHorizontal: 16 },
  sectionTitle: { fontSize: 13, color: colors.grayPrimary, marginBottom: 8, marginLeft: 16 },
  card: { backgroundColor: colors.graySixth, borderRadius: 22, padding: 16, gap: 12 },
  hint: { fontSize: 13, color: colors.grayPrimary, lineHeight: 19, marginHorizontal: 4 },
  status: { fontSize: 17, color: colors.black, marginHorizontal: 4 },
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
  link: { fontSize: 14, color: colors.purple, marginHorizontal: 4 },
  input: {
    backgroundColor: colors.fill,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.black,
  },
  error: { fontSize: 13, color: colors.pink, marginHorizontal: 4 },
  button: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.grayFifth,
    paddingTop: 12,
    paddingBottom: 2,
    alignItems: 'center',
  },
  pressed: { opacity: 0.5 },
  buttonText: { fontSize: 17, color: colors.purple, fontWeight: '600' },
  danger: { color: colors.pink },
}))
