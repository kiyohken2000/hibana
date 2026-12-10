// 「読み上げる」: executorch の TTS（Supertonic は日本語も、Kokoro は英語だけ）。
// 見本の文とニュースの見出しを押すだけで読み上げる。好きな文は下に畳んである。
import React, { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useTranslation } from 'react-i18next'
import ScreenTemplate from '../../components/ScreenTemplate'
import ModelPicker from '../../components/ai/ModelPicker'
import ModelGate from '../../components/ai/ModelGate'
import MetricsBar from '../../components/ai/MetricsBar'
import ReportButton, { ReportedNote } from '../../components/ai/ReportButton'
import { colors } from '../../theme'
import { useGenreModel } from '../../ai/useGenreModel'
import {
  synthesizeAll,
  ttsLangsOf,
  useTts,
  voicesOf,
} from '../../ai/executorch/speech'
import { playSamples, stopPlayback } from '../../utils/audio'
import { useNews } from '../../news/useNews'

export const DEFAULT_TTS_MODEL_ID = 'supertonic'

// 見本の文（Hibana のために書いたもの）。言語ごと
export const SPEAK_SAMPLES = {
  ja: 'こんにちは。この声は、インターネットにつながず、この端末の中だけで作っています。',
  en: 'Hello. This voice is made entirely on this phone, without an internet connection.',
  ko: '안녕하세요. 이 목소리는 인터넷 없이 이 기기 안에서만 만들어집니다.',
  fr: 'Bonjour. Cette voix est créée sur ce téléphone, sans connexion internet.',
  es: 'Hola. Esta voz se crea en este teléfono, sin conexión a internet.',
  de: 'Hallo. Diese Stimme entsteht auf diesem Telefon, ganz ohne Internet.',
}

// 文字の種類から言語をおおまかに当てる（自由入力のとき）
const guessLang = (text, langs) => {
  if (/[぀-ヿ]/.test(text) && langs.includes('ja')) return 'ja'
  if (/[가-힯]/.test(text) && langs.includes('ko')) return 'ko'
  return langs.includes('en') ? 'en' : langs[0]
}

export default function Speak() {
  const { t, i18n } = useTranslation()
  const { models, model, select, status, downloaded } = useGenreModel(
    'tts',
    DEFAULT_TTS_MODEL_ID,
  )
  const tts = useTts(model, downloaded)
  const news = useNews()
  const langs = ttsLangsOf(model)
  const voices = voicesOf(model)
  const [voice, setVoice] = useState(null)
  const [busyKey, setBusyKey] = useState(null)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const [customOpen, setCustomOpen] = useState(false)
  const [text, setText] = useState('')
  const stoppedRef = useRef(false)

  // モデルを変えたら声を選び直す
  useEffect(() => {
    setVoice(voices[0] ?? null)
  }, [model?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => stopPlayback(), [])

  const speak = async (key, body, lang) => {
    if (!tts.isReady || busyKey) return
    stopPlayback()
    stoppedRef.current = false
    setBusyKey(key)
    setError(null)
    setResult({ key, text: body, lang })
    try {
      const r = await synthesizeAll(tts, model, body, {
        voice: voice ?? voices[0],
        lang,
      })
      if (stoppedRef.current) return
      setResult({ key, text: body, lang, ...r, audio: undefined })
      await playSamples(r.audio, r.sampleRate)
    } catch (e) {
      setError(e?.message ?? String(e))
    } finally {
      setBusyKey(null)
    }
  }

  const stop = () => {
    stoppedRef.current = true
    tts.synthesizeStop?.()
    stopPlayback()
    setBusyKey(null)
  }

  const ui = i18n.language?.startsWith('ja') ? 'ja' : 'en'
  const samples = [ui, ...langs.filter((l) => l !== ui)].filter(
    (l) => langs.includes(l) && SPEAK_SAMPLES[l],
  )
  const headlines = news.items
    .filter((it) => langs.includes(it.lang))
    .slice(0, 8)
  const ready = tts.isReady && !busyKey

  return (
    <ScreenTemplate edges={['right', 'left']}>
      <ModelPicker
        models={models}
        model={model}
        onSelect={select}
        status={status}
      />
      <ModelGate model={model} status={status} llm={tts} />
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.lead}>{t('speak.lead')}</Text>
        {voices.length > 1 && (
          <View style={styles.chips}>
            <Text style={styles.label}>{t('speak.voice')}</Text>
            {voices.map((v) => (
              <Pressable
                key={v}
                testID={`speak-voice-${v}`}
                onPress={() => setVoice(v)}
                style={[styles.chip, voice === v && styles.chipOn]}
              >
                <Text
                  style={[styles.chipText, voice === v && styles.chipTextOn]}
                >
                  {v}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        {!!result && (
          <View style={styles.resultCard} testID="speak-result">
            {result.hidden ? (
              <ReportedNote />
            ) : (
              <Text style={styles.resultText}>{result.text}</Text>
            )}
            {busyKey ? (
              <View style={styles.row}>
                <ActivityIndicator testID="speak-busy" color={colors.purple} />
                <Text style={styles.meta}>{t('speak.making')}</Text>
                <Pressable
                  testID="speak-stop"
                  onPress={stop}
                  hitSlop={8}
                  style={styles.push}
                >
                  <Text style={styles.link}>{t('common.stop')}</Text>
                </Pressable>
              </View>
            ) : result.seconds ? (
              <View style={styles.row}>
                <Text style={[styles.meta, styles.flex]} testID="speak-meta">
                  {t('speak.meta', {
                    seconds: result.seconds.toFixed(1),
                    ms: (result.ms / 1000).toFixed(1),
                    rtf: (result.seconds / (result.ms / 1000)).toFixed(1),
                  })}
                </Text>
                {!result.hidden && (
                  <ReportButton
                    testID="speak-report"
                    getReport={() => ({
                      screen: 'speak',
                      kind: 'audio',
                      output: result.text,
                      input: result.text,
                      model,
                    })}
                    onReported={() => {
                      stopPlayback()
                      setResult((r) => ({ ...r, hidden: true }))
                    }}
                  />
                )}
              </View>
            ) : null}
          </View>
        )}
        {!!error && (
          <Text style={styles.error}>{t('speak.failed', { error })}</Text>
        )}

        <Text style={styles.sectionTitle}>{t('speak.samples')}</Text>
        {samples.map((l) => (
          <Pressable
            key={l}
            testID={`speak-sample-${l}`}
            disabled={!ready}
            onPress={() => speak(`sample-${l}`, SPEAK_SAMPLES[l], l)}
            style={({ pressed }) => [
              styles.card,
              !ready && styles.disabled,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.cardMeta}>🔊 {t(`translate.lang.${l}`)}</Text>
            <Text style={styles.cardText}>{SPEAK_SAMPLES[l]}</Text>
          </Pressable>
        ))}

        {headlines.length > 0 && (
          <Text style={styles.sectionTitle}>{t('speak.news')}</Text>
        )}
        {headlines.map((item, i) => (
          <Pressable
            key={item.id}
            testID={`speak-news-${i}`}
            disabled={!ready}
            onPress={() => speak(item.id, item.title, item.lang)}
            style={({ pressed }) => [
              styles.card,
              !ready && styles.disabled,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.cardMeta}>
              {item.flag} {t(`translate.lang.${item.lang}`)} · {item.source}
            </Text>
            <Text style={styles.cardText}>{item.title}</Text>
          </Pressable>
        ))}

        <Pressable
          testID="speak-custom-toggle"
          onPress={() => setCustomOpen((v) => !v)}
          style={styles.customToggle}
        >
          <Text style={styles.link}>
            {customOpen ? '▾' : '▸'} {t('speak.custom')}
          </Text>
        </Pressable>
        {customOpen && (
          <View style={styles.box}>
            <TextInput
              testID="speak-input"
              value={text}
              onChangeText={setText}
              placeholder={t('speak.placeholder')}
              multiline
              style={styles.input}
            />
            <Pressable
              testID="speak-run"
              disabled={!ready || !text.trim()}
              onPress={() =>
                speak('custom', text.trim(), guessLang(text, langs))
              }
              style={[
                styles.button,
                (!ready || !text.trim()) && styles.disabled,
              ]}
            >
              <Text style={styles.buttonText}>{t('speak.run')}</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
      <MetricsBar
        loadMs={tts.loadMs}
        stats={result?.firstMs != null ? { ttftMs: result.firstMs } : null}
        ttftLabel={t('speak.firstAudio')}
        rate={
          result?.seconds && result?.ms
            ? result.seconds / (result.ms / 1000)
            : null
        }
        rateUnit={t('speak.rtfUnit')}
      />
    </ScreenTemplate>
  )
}

const styles = StyleSheet.create({
  scroll: { padding: 12, gap: 10, paddingBottom: 40 },
  lead: { fontSize: 14, color: colors.grayPrimary, lineHeight: 20 },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.black,
    marginTop: 8,
  },
  label: { fontSize: 13, color: colors.grayPrimary, marginRight: 4 },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: colors.graySixth,
  },
  chipOn: { backgroundColor: colors.darkPurple },
  chipText: { fontSize: 13, color: colors.black },
  chipTextOn: { color: colors.white },
  resultCard: {
    borderRadius: 12,
    backgroundColor: colors.lightGrayPurple,
    padding: 12,
    gap: 8,
  },
  resultText: { fontSize: 16, lineHeight: 23, color: colors.black },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  push: { marginLeft: 'auto' },
  flex: { flex: 1 },
  meta: { fontSize: 12, color: colors.grayPrimary },
  error: { color: colors.redSecondary, fontSize: 13 },
  card: { padding: 12, borderRadius: 12, backgroundColor: colors.graySixth },
  cardMeta: { fontSize: 11, color: colors.grayPrimary, marginBottom: 3 },
  cardText: { fontSize: 15, color: colors.black, lineHeight: 21 },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.6 },
  customToggle: { paddingVertical: 8 },
  link: { fontSize: 14, color: colors.bluePrimary },
  box: {
    borderRadius: 12,
    backgroundColor: colors.graySixth,
    padding: 12,
    gap: 10,
  },
  input: { minHeight: 90, fontSize: 16, textAlignVertical: 'top' },
  button: {
    alignItems: 'center',
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: colors.darkPurple,
  },
  buttonText: { color: colors.white, fontWeight: '600', fontSize: 15 },
})
