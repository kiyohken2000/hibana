// 「読み上げる」: executorch の TTS（Supertonic は日本語も、Kokoro は英語だけ）。
// 見本の文とニュースの見出しを押すだけで読み上げる。好きな文は下に畳んである。
import React, { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { Ionicons } from '@expo/vector-icons'
import Toast from 'react-native-toast-message'
import { useKeepAwake } from 'expo-keep-awake'
import { useTranslation } from 'react-i18next'
import ScreenTemplate from '../../components/ScreenTemplate'
import ReplyAvatar from '../../components/ai/ReplyAvatar'
import ModelPicker from '../../components/ai/ModelPicker'
import ModelGate from '../../components/ai/ModelGate'
import MetricsBar from '../../components/ai/MetricsBar'
import ReportButton, { ReportedNote } from '../../components/ai/ReportButton'
import { colors, themed } from '../../theme'
import { useGenreModel } from '../../ai/useGenreModel'
import {
  isIrodori,
  synthesizeAll,
  ttsLangsOf,
  useTts,
  voicesOf,
} from '../../ai/executorch/speech'
import { playSamples, stopPlayback } from '../../utils/audio'
import { saveVoiceVideo } from '../../utils/saveVoiceVideo'
import { isAvailable as videoAvailable } from '../../../modules/still-video'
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

// irodori の声の説明（モデルには日本語の文で渡す）。key は画面の名前（speak.voices.<key>）に使う
export const IRODORI_VOICES = [
  { key: 'none', caption: '' },
  {
    key: 'brightWoman',
    caption: '明るく元気な若い女性の声で、はきはきと話す。',
  },
  {
    key: 'calmMan',
    caption: '落ち着いた低い声の男性が、ゆっくりと穏やかに話す。',
  },
  {
    key: 'announcer',
    caption:
      'ニュースを読むアナウンサーのように、はっきりと聞き取りやすく話す。',
  },
  {
    key: 'gentle',
    caption: 'やさしく柔らかい声で、語りかけるように静かに話す。',
  },
  {
    key: 'whisper',
    caption: '耳元でささやくような、小さく息の多い声で話す。',
  },
  {
    key: 'energetic',
    caption: 'テンションが高く、楽しそうに弾んだ声で話す。',
  },
]

// 文字の種類から言語をおおまかに当てる（自由入力のとき）
// 声を作っているあいだと、動画を作っているあいだは画面を消さない
function KeepAwake() {
  useKeepAwake()
  return null
}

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
  const irodori = isIrodori(model)
  // irodori の声の説明。preset は IRODORI_VOICES の key、'custom' なら captionText を使う
  const [preset, setPreset] = useState('none')
  const [captionOpen, setCaptionOpen] = useState(false)
  const [captionText, setCaptionText] = useState('')
  const caption =
    preset === 'custom'
      ? captionText.trim()
      : IRODORI_VOICES.find((v) => v.key === preset)?.caption ?? ''
  const [busyKey, setBusyKey] = useState(null)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const [customOpen, setCustomOpen] = useState(false)
  const [text, setText] = useState('')
  const stoppedRef = useRef(false)
  // 最後に作った声（もう一度聞くため）。大きいので state には入れない
  const lastAudioRef = useRef(null)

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
    lastAudioRef.current = null
    try {
      const r = await synthesizeAll(tts, model, body, {
        voice: irodori ? caption : voice ?? voices[0],
        lang,
      })
      if (stoppedRef.current) return
      lastAudioRef.current = { audio: r.audio, sampleRate: r.sampleRate }
      setResult({
        key,
        text: body,
        lang,
        caption: irodori ? caption : '',
        ...r,
        audio: undefined,
      })
      await playSamples(r.audio, r.sampleRate)
    } catch (e) {
      setError(e?.message ?? String(e))
    } finally {
      setBusyKey(null)
    }
  }

  const [saving, setSaving] = useState(false)
  const saveVideo = async () => {
    if (!lastAudioRef.current || saving) return
    setSaving(true)
    try {
      const r = await saveVoiceVideo(
        lastAudioRef.current.audio,
        lastAudioRef.current.sampleRate,
      )
      Toast.show({
        type: r === 'saved' ? 'success' : 'error',
        text1: r === 'saved' ? t('speak.videoSaved') : t('speak.videoDenied'),
        visibilityTime: 2500,
      })
    } catch (e) {
      Toast.show({
        type: 'error',
        text1: t('speak.videoFailed'),
        text2: e?.message ?? String(e),
      })
    } finally {
      setSaving(false)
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
      {(!!busyKey || saving) && <KeepAwake />}
      <ModelPicker
        models={models}
        model={model}
        onSelect={select}
        status={status}
      />
      <ModelGate model={model} status={status} llm={tts} />
      <KeyboardAwareScrollView
        bottomOffset={16}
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
        {irodori && (
          <View style={styles.voiceBox}>
            <View style={styles.chips}>
              <Text style={styles.label}>{t('speak.voice')}</Text>
              {IRODORI_VOICES.map((v) => (
                <Pressable
                  key={v.key}
                  testID={`speak-caption-${v.key}`}
                  disabled={!!busyKey}
                  onPress={() => {
                    setPreset(v.key)
                    setCaptionOpen(false)
                  }}
                  style={[styles.chip, preset === v.key && styles.chipOn]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      preset === v.key && styles.chipTextOn,
                    ]}
                  >
                    {t(`speak.voices.${v.key}`)}
                  </Text>
                </Pressable>
              ))}
            </View>
            {!!caption && preset !== 'custom' && (
              <Text style={styles.captionNote} testID="speak-caption-text">
                {t('speak.captionShown', { caption })}
              </Text>
            )}
            <Pressable
              testID="speak-caption-toggle"
              onPress={() => {
                setCaptionOpen((o) => !o)
                setPreset('custom')
              }}
            >
              <Text style={styles.link}>
                <Ionicons name={captionOpen ? 'chevron-down' : 'chevron-forward'} size={14} /> {t('speak.captionCustom')}
              </Text>
            </Pressable>
            {captionOpen && (
              <TextInput
                testID="speak-caption-input"
                value={captionText}
                onChangeText={setCaptionText}
                placeholder={t('speak.captionPlaceholder')}
                multiline
                style={[styles.box, styles.input]}
              />
            )}
            <Text style={styles.captionNote}>{t('speak.captionNote')}</Text>
          </View>
        )}

        {!!result && <ReplyAvatar active={!!busyKey} size={140} />}
        {!!result && (
          <View style={styles.resultCard} testID="speak-result">
            {result.hidden ? (
              <ReportedNote />
            ) : (
              <Text style={styles.resultText}>{result.text}</Text>
            )}
            {!!result.caption && !result.hidden && (
              <Text style={styles.meta}>
                {t('speak.captionShown', { caption: result.caption })}
              </Text>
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
                      input: result.caption
                        ? `${result.text}\n[${result.caption}]`
                        : result.text,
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
            {!busyKey && !result.hidden && !!lastAudioRef.current && (
              <View style={styles.actionRow}>
                <Pressable
                  testID="speak-replay"
                  onPress={() =>
                    playSamples(
                      lastAudioRef.current.audio,
                      lastAudioRef.current.sampleRate,
                    ).catch((e) => setError(e?.message ?? String(e)))
                  }
                  hitSlop={8}
                  accessibilityRole="button"
                  style={styles.replay}
                >
                  <Ionicons name="play" size={14} color={colors.purple} />
                  <Text style={styles.replayText}>{t('speak.replay')}</Text>
                </Pressable>
                {videoAvailable && (
                  <Pressable
                    testID="speak-save-video"
                    onPress={saveVideo}
                    disabled={saving}
                    hitSlop={8}
                    accessibilityRole="button"
                    style={styles.replay}
                  >
                    {saving ? (
                      <ActivityIndicator size="small" color={colors.purple} />
                    ) : (
                      <Ionicons
                        name="download-outline"
                        size={15}
                        color={colors.purple}
                      />
                    )}
                    <Text style={styles.replayText}>
                      {saving ? t('speak.savingVideo') : t('speak.saveVideo')}
                    </Text>
                  </Pressable>
                )}
              </View>
            )}
          </View>
        )}
        {!!error && (
          <Text style={styles.error}>{t('speak.failed', { error })}</Text>
        )}

        <Text style={styles.sectionTitle}>{t('speak.samples')}</Text>
        <View style={styles.group}>
          {samples.map((l, i) => (
            <Pressable
              key={l}
              testID={`speak-sample-${l}`}
              disabled={!ready}
              onPress={() => speak(`sample-${l}`, SPEAK_SAMPLES[l], l)}
              style={({ pressed }) => [
                styles.card,
                i > 0 && styles.divider,
                !ready && styles.disabled,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.cardMeta}>{t(`translate.lang.${l}`)}</Text>
              <Text style={styles.cardText}>{SPEAK_SAMPLES[l]}</Text>
            </Pressable>
          ))}
        </View>

        {headlines.length > 0 && (
          <Text style={styles.sectionTitle}>{t('speak.news')}</Text>
        )}
        <View style={styles.group}>
          {headlines.map((item, i) => (
            <Pressable
              key={item.id}
              testID={`speak-news-${i}`}
              disabled={!ready}
              onPress={() => speak(item.id, item.title, item.lang)}
              style={({ pressed }) => [
                styles.card,
                i > 0 && styles.divider,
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
        </View>

        <Pressable
          testID="speak-custom-toggle"
          onPress={() => setCustomOpen((v) => !v)}
          style={styles.customToggle}
        >
          <Text style={styles.link}>
            <Ionicons name={customOpen ? 'chevron-down' : 'chevron-forward'} size={14} /> {t('speak.custom')}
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
      </KeyboardAwareScrollView>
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

const styles = themed((colors) => StyleSheet.create({
  group: { borderRadius: 22, overflow: 'hidden', backgroundColor: colors.graySixth },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.grayFifth },
  scroll: { padding: 16, gap: 14, paddingBottom: 40 },
  lead: { fontSize: 14, color: colors.grayPrimary, lineHeight: 20 },
  sectionTitle: { fontSize: 22, fontWeight: '700', color: colors.black, marginTop: 10 },
  label: { fontSize: 13, color: colors.grayPrimary, marginRight: 4 },
  voiceBox: { gap: 8 },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  replay: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  replayText: { fontSize: 13, color: colors.purple, fontWeight: '600' },
  captionNote: { fontSize: 12, color: colors.grayPrimary, lineHeight: 17 },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: colors.graySixth,
  },
  chipOn: { backgroundColor: colors.darkPurple },
  chipText: { fontSize: 15, color: colors.black },
  chipTextOn: { color: colors.white },
  resultCard: {
    borderRadius: 22,
    backgroundColor: colors.lightGrayPurple,
    padding: 16,
    gap: 8,
  },
  resultText: { fontSize: 16, lineHeight: 23, color: colors.black },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  push: { marginLeft: 'auto' },
  flex: { flex: 1 },
  meta: { fontSize: 12, color: colors.grayPrimary },
  error: { color: colors.redSecondary, fontSize: 13 },
  card: { paddingHorizontal: 16, paddingVertical: 12 },
  cardMeta: { fontSize: 13, color: colors.grayPrimary, marginBottom: 3 },
  cardText: { fontSize: 17, color: colors.black, lineHeight: 24 },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.6 },
  customToggle: { paddingVertical: 8 },
  link: { fontSize: 17, color: colors.accentText },
  box: {
    borderRadius: 22,
    backgroundColor: colors.graySixth,
    padding: 16,
    gap: 10,
  },
  input: { minHeight: 90, fontSize: 16, textAlignVertical: 'top' },
  button: {
    minHeight: 50,
    borderRadius: 25,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.darkPurple,
  },
  buttonText: { color: colors.white, fontWeight: '600', fontSize: 17 },
}))
