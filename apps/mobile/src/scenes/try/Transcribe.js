// 「文字にする」: executorch の文字起こし（Whisper、Qwen3-ASR）。
// - 押して話し、もう一度押すと文字にする（expo-audio の useAudioStream で 16 kHz の float32 を受け取る）
// - 見本: 読み上げる（Supertonic）で作った声を、そのまま文字にして元の文と比べる。マイクも手入力もいらない
import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import {
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioStream,
} from 'expo-audio'
import { useKeepAwake } from 'expo-keep-awake'
import ScreenTemplate from '../../components/ScreenTemplate'
import ReplyAvatar from '../../components/ai/ReplyAvatar'
import ModelPicker from '../../components/ai/ModelPicker'
import ModelGate from '../../components/ai/ModelGate'
import MetricsBar from '../../components/ai/MetricsBar'
import { colors, themed } from '../../theme'
import { useGenreModel } from '../../ai/useGenreModel'
import {
  STT_SAMPLE_RATE,
  isWhisper,
  synthesizeAll,
  useStt,
  useTts,
} from '../../ai/executorch/speech'
import { ALL_MODELS } from '../../ai/llama/models'
import { modelSize } from '../../ai/catalogView'
import { startDownload, useModelStatus } from '../../ai/modelManager'
import { resample, stopPlayback } from '../../utils/audio'
import { DEFAULT_TTS_MODEL_ID, SPEAK_SAMPLES } from './Speak'
import CopyButton from '../../components/ai/CopyButton'
import AiNotice from '../../components/ai/AiNotice'

const DEFAULT_STT_MODEL_ID = 'whisper-tiny'
const LANGS = ['ja', 'en', 'ko', 'fr', 'es', 'de']
// 見本の声を作る言語（Supertonic が読めて、Whisper が聞けるもの）
const SAMPLE_LANGS = ['ja', 'en']
// カタログは起動時に入れ替わることがあるので、使うときに探す
const ttsModel = () => ALL_MODELS.find((m) => m.id === DEFAULT_TTS_MODEL_ID)

function KeepAwake() {
  useKeepAwake()
  return null
}

// 句読点と空白を除いて、1 文字ずつ比べたときに合っている割合（1 − 文字誤り率）
export function charAccuracy(reference, hypothesis) {
  const norm = (s) => [...s.toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '')]
  const a = norm(reference)
  const b = norm(hypothesis)
  if (a.length === 0) return null
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i]
    for (let j = 1; j <= b.length; j += 1) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      )
    }
    prev = cur
  }
  return Math.max(0, 1 - prev[b.length] / a.length)
}

const concat = (parts) => {
  const out = new Float32Array(parts.reduce((s, p) => s + p.length, 0))
  let at = 0
  parts.forEach((p) => {
    out.set(p, at)
    at += p.length
  })
  return out
}

export default function Transcribe() {
  const { t, i18n } = useTranslation()
  const { models, model, select, status, downloaded } = useGenreModel(
    'stt',
    DEFAULT_STT_MODEL_ID,
  )
  const stt = useStt(model, downloaded)
  const [lang, setLang] = useState(
    i18n.language?.startsWith('ja') ? 'ja' : 'en',
  )
  const [phase, setPhase] = useState(null) // 'recording' | 'making' | 'transcribing'
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const [recSeconds, setRecSeconds] = useState(0)

  // 見本の声を作る TTS は、見本を押したときだけ読み込む
  const TTS_MODEL = useMemo(ttsModel, [])
  const ttsStatus = useModelStatus(TTS_MODEL)
  const ttsDownloaded = ttsStatus?.state === 'downloaded'
  const [ttsWanted, setTtsWanted] = useState(false)
  const tts = useTts(ttsWanted ? TTS_MODEL : null, ttsDownloaded)
  const [pendingSample, setPendingSample] = useState(null)

  // マイク
  const partsRef = useRef([])
  const rateRef = useRef(STT_SAMPLE_RATE)
  const { stream } = useAudioStream({
    sampleRate: STT_SAMPLE_RATE,
    channels: 1,
    encoding: 'float32',
    onBuffer: (buf) => {
      rateRef.current = buf.sampleRate
      partsRef.current.push(new Float32Array(buf.data.slice(0)))
      setRecSeconds(buf.timestamp)
    },
  })

  useEffect(() => () => stopPlayback(), [])

  const transcribe = async (audio, extra, language = lang) => {
    setPhase('transcribing')
    const t0 = Date.now()
    let firstMs = null
    let live = ''
    const text = await stt.transcribe(
      audio,
      isWhisper(model) ? { language } : undefined,
      (tok) => {
        if (firstMs == null) firstMs = Date.now() - t0
        live += tok
        setResult((r) => ({ ...r, text: live }))
      },
    )
    const ms = Date.now() - t0
    const seconds = audio.length / STT_SAMPLE_RATE
    setResult((r) => ({
      ...r,
      ...extra,
      text: text.trim(),
      ms,
      firstMs,
      seconds,
    }))
  }

  const startRecording = async () => {
    setError(null)
    const perm = await requestRecordingPermissionsAsync()
    if (!perm.granted) {
      setError(t('transcribe.noMic'))
      return
    }
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true })
    partsRef.current = []
    setRecSeconds(0)
    setResult(null)
    await stream.start()
    setPhase('recording')
  }

  const stopRecording = async () => {
    stream.stop()
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true })
    const raw = concat(partsRef.current)
    partsRef.current = []
    const audio = resample(raw, rateRef.current, STT_SAMPLE_RATE)
    if (audio.length < STT_SAMPLE_RATE * 0.3) {
      setPhase(null)
      setError(t('transcribe.tooShort'))
      return
    }
    setResult({ source: 'mic', text: '' })
    try {
      await transcribe(audio)
    } catch (e) {
      setError(e?.message ?? String(e))
    } finally {
      setPhase(null)
    }
  }

  // 見本: TTS で声を作ってから文字にする。TTS の読み込みを待つ
  const runSample = (sampleLang) => {
    setError(null)
    setResult(null)
    setTtsWanted(true)
    setPendingSample(sampleLang)
  }

  useEffect(() => {
    if (!pendingSample || !tts.isReady || !stt.isReady || phase) return
    const sampleLang = pendingSample
    setPendingSample(null)
    const reference = SPEAK_SAMPLES[sampleLang]
    ;(async () => {
      try {
        setPhase('making')
        setLang(sampleLang)
        setResult({ source: 'sample', reference, text: '' })
        const voice = sampleLang === 'ja' ? 'F1' : 'M1'
        const r = await synthesizeAll(tts, TTS_MODEL, reference, {
          voice,
          lang: sampleLang,
        })
        const audio = resample(r.audio, r.sampleRate, STT_SAMPLE_RATE)
        setLang(sampleLang)
        await transcribe(audio, { reference }, sampleLang)
      } catch (e) {
        setError(e?.message ?? String(e))
      } finally {
        setPhase(null)
      }
    })()
  }, [pendingSample, tts.isReady, stt.isReady]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (tts.error && pendingSample) {
      setPendingSample(null)
      setError(tts.error?.message ?? String(tts.error))
    }
  }, [tts.error]) // eslint-disable-line react-hooks/exhaustive-deps

  const busy = !!phase || !!pendingSample
  const ready = stt.isReady && !busy
  const accuracy =
    result?.reference && result?.ms
      ? charAccuracy(result.reference, result.text)
      : null

  return (
    <ScreenTemplate edges={['right', 'left']}>
      {busy && <KeepAwake />}
      <ModelPicker
        models={models}
        model={model}
        onSelect={select}
        status={status}
      />
      <ModelGate model={model} status={status} llm={stt} />
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.lead}>{t('transcribe.lead')}</Text>
        {isWhisper(model) && (
          <View style={styles.chips}>
            <Text style={styles.label}>{t('transcribe.language')}</Text>
            {LANGS.map((l) => (
              <Pressable
                key={l}
                testID={`transcribe-lang-${l}`}
                disabled={busy}
                onPress={() => setLang(l)}
                style={[styles.chip, lang === l && styles.chipOn]}
              >
                <Text
                  style={[styles.chipText, lang === l && styles.chipTextOn]}
                >
                  {t(`translate.lang.${l}`)}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        <Pressable
          testID="transcribe-mic"
          disabled={!stt.isReady || (busy && phase !== 'recording')}
          onPress={phase === 'recording' ? stopRecording : startRecording}
          style={({ pressed }) => [
            styles.mic,
            phase === 'recording' && styles.micOn,
            (!stt.isReady || (busy && phase !== 'recording')) &&
              styles.disabled,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name={phase === 'recording' ? 'stop' : 'mic'} size={22} color={colors.white} />
          <Text style={styles.micText}>
            {phase === 'recording'
              ? t('transcribe.recording', { seconds: recSeconds.toFixed(1) })
              : t('transcribe.record')}
          </Text>
        </Pressable>

        {(!!result || busy) && phase !== 'recording' && (
          <ReplyAvatar active={busy} />
        )}
        {(!!result || busy) && phase !== 'recording' && (
          <View style={styles.resultCard} testID="transcribe-result">
            {!!result?.reference && (
              <>
                <Text style={styles.meta}>{t('transcribe.reference')}</Text>
                <Text style={styles.reference}>{result.reference}</Text>
                <Text style={styles.meta}>{t('transcribe.heard')}</Text>
              </>
            )}
            {busy && !result?.text ? (
              <View style={styles.row}>
                <ActivityIndicator
                  testID="transcribe-busy"
                  color={colors.purple}
                />
                <Text style={styles.meta}>
                  {phase === 'making' || (pendingSample && !tts.isReady)
                    ? t('transcribe.makingSample')
                    : t('transcribe.transcribing')}
                </Text>
              </View>
            ) : (
              <Text style={styles.text} testID="transcribe-text" selectable>
                {result?.text || ' '}
              </Text>
            )}
            {!!result?.ms && (
              <View style={styles.metaRow}>
                <Text
                  style={[styles.meta, styles.grow]}
                  testID="transcribe-meta"
                >
                  {t('transcribe.meta', {
                    seconds: result.seconds.toFixed(1),
                    ms: (result.ms / 1000).toFixed(1),
                    rtf: (result.seconds / (result.ms / 1000)).toFixed(1),
                  })}
                  {accuracy != null
                    ? ` · ${t('transcribe.accuracy', {
                        pct: Math.round(accuracy * 100),
                      })}`
                    : ''}
                </Text>
                {!!result?.text && (
                  <CopyButton testID="transcribe-copy" text={result.text} />
                )}
              </View>
            )}
          </View>
        )}
        {!!result?.text && <AiNotice />}
        {!!error && <Text style={styles.error}>{error}</Text>}

        <Text style={styles.sectionTitle}>{t('transcribe.samples')}</Text>
        <Text style={styles.note}>{t('transcribe.samplesNote')}</Text>
        {!ttsDownloaded ? (
          <View style={[styles.group, styles.card]}>
            <Text style={styles.cardText}>
              {t('transcribe.needTts', {
                name: TTS_MODEL.displayName,
                size: modelSize(TTS_MODEL),
              })}
            </Text>
            {ttsStatus?.state === 'downloading' ? (
              <ActivityIndicator color={colors.purple} style={styles.left} />
            ) : (
              <Pressable
                testID="transcribe-tts-download"
                onPress={() => startDownload(TTS_MODEL)}
                style={styles.small}
              >
                <Text style={styles.link}>{t('models.download')}</Text>
              </Pressable>
            )}
          </View>
        ) : (
          <View style={styles.group}>
            {SAMPLE_LANGS.map((l, i) => (
            <Pressable
              key={l}
              testID={`transcribe-sample-${l}`}
              disabled={!ready}
              onPress={() => runSample(l)}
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
        )}
      </ScrollView>
      <MetricsBar
        loadMs={stt.loadMs}
        stats={result?.firstMs != null ? { ttftMs: result.firstMs } : null}
        ttftLabel={t('transcribe.firstText')}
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
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  scroll: { padding: 16, gap: 14, paddingBottom: 40 },
  lead: { fontSize: 14, color: colors.grayPrimary, lineHeight: 20 },
  sectionTitle: { fontSize: 22, fontWeight: '700', color: colors.black, marginTop: 10 },
  note: { fontSize: 12, color: colors.grayPrimary, marginTop: -4 },
  label: { fontSize: 13, color: colors.grayPrimary, marginRight: 4 },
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
  mic: {
    flexDirection: 'row',
    gap: 8,
    minHeight: 56,
    borderRadius: 28,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.darkPurple,
  },
  micOn: { backgroundColor: colors.pink },
  micText: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.white,
    fontVariant: ['tabular-nums'],
  },
  resultCard: {
    borderRadius: 22,
    backgroundColor: colors.lightGrayPurple,
    padding: 16,
    gap: 6,
  },
  reference: { fontSize: 14, color: colors.grayPrimary, lineHeight: 20 },
  text: { fontSize: 16, lineHeight: 23, color: colors.black },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  meta: { fontSize: 12, color: colors.grayPrimary },
  error: { color: colors.redSecondary, fontSize: 13 },
  card: { paddingHorizontal: 16, paddingVertical: 12 },
  cardMeta: { fontSize: 13, color: colors.grayPrimary, marginBottom: 3 },
  cardText: { fontSize: 17, color: colors.black, lineHeight: 24 },
  small: { marginTop: 8, alignSelf: 'flex-start' },
  left: { alignSelf: 'flex-start', marginTop: 8 },
  link: { fontSize: 17, color: colors.accentText },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.6 },
}))
