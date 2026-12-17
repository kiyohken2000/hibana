// executorch の文字起こし（Whisper、Qwen3-ASR）と読み上げ（Kokoro、Supertonic）。
// ファイルは llama.rn のモデルと同じ仕組みで落とす（ai/modelManager）。executorch には落としたファイルのパスを渡すので、
// executorch 自身のダウンロード（と、それに付く利用統計の送信）は使わない。
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  WHISPER_LANGUAGES,
  setTelemetryEnabled,
  useSpeechToText,
  useTextToSpeech,
} from 'react-native-executorch'
import { filePathFor, toNativePath } from '../llama/download'
import { loadIrodori } from '../onnx/irodori'
import { isIrodoriCpu, loadIrodoriCpu } from '../irodoriCpu'

// 念のため止めておく（ローカルのパスしか渡さないので、もともと送られない）
setTelemetryEnabled(false)

// 声のある区間を見つける VAD の既定値（react-native-executorch 1.0.0 の FSMN_VAD_XNNPACK_FP32 と同じ）
const VAD_OPTIONS = {
  speechThreshold: 0.6,
  minSpeechDurationMs: 250,
  minSilenceDurationMs: 100,
  speechPadMs: 30,
  mergeGapMs: 0,
}

export const STT_SAMPLE_RATE = 16000

// Supertonic 3 が読める言語（Hibana の画面で選べるもの）。Kokoro は英語だけ
export const SUPERTONIC_LANGS = ['ja', 'en', 'ko', 'fr', 'es', 'de']
export const KOKORO_LANGS = ['en']

const pathOf = (model, file) => toNativePath(filePathFor(model, file))
const fileOf = (model, pred) => model.files.find(pred)
const byName = (model, end) => {
  const f = fileOf(model, (x) => x.name.endsWith(end))
  if (!f) throw new Error(`${model.id}: no file ending in ${end}`)
  return pathOf(model, f)
}
const baseName = (name) =>
  name
    .split('/')
    .pop()
    .replace(/\.[^.]+$/, '')

export const isWhisper = (model) => model?.executorch === 'speechToText.WHISPER'

export function sttConfigFor(model) {
  const modelFile = fileOf(model, (f) => f.role === 'model')
  const tokenizer = fileOf(model, (f) => f.role === 'tokenizer')
  const vad = fileOf(model, (f) => f.role === 'vad')
  const common = {
    modelPath: pathOf(model, modelFile),
    tokenizerPath: pathOf(model, tokenizer),
    vadModel: { modelPath: pathOf(model, vad), defaultOptions: VAD_OPTIONS },
  }
  if (isWhisper(model))
    return { name: 'whisper', ...common, supportedLanguages: WHISPER_LANGUAGES }
  return { name: 'qwen3-asr', ...common }
}

export function ttsConfigFor(model) {
  const voices = Object.fromEntries(
    model.files
      .filter((f) => f.role === 'voice')
      .map((f) => [baseName(f.name), pathOf(model, f)]),
  )
  if (model.executorch === 'textToSpeech.KOKORO') {
    return {
      name: 'kokoro',
      modelPaths: {
        durationPredictor: byName(
          model,
          'duration_predictor_std_xnnpack_fp32.pte',
        ),
        synthesizer: byName(model, 'synthesizer_std_xnnpack_fp32.pte'),
      },
      phonemizer: {
        lang: 'en-us',
        taggerSource: byName(model, 'en-us/tags.json'),
        lexiconSource: byName(model, 'en-us/lexicon.json'),
        neuralModelSource: byName(model, 'phonemizer_en_us.pte'),
      },
      voices,
    }
  }
  return {
    name: 'supertonic',
    modelPaths: {
      durationPredictor: byName(model, 'duration_predictor_xnnpack_fp32.pte'),
      vectorEstimator: byName(model, 'vector_estimator_xnnpack_int8.pte'),
      textEncoder: byName(model, 'text_encoder_xnnpack_fp32.pte'),
      vocoder: byName(model, 'vocoder_xnnpack_int8.pte'),
    },
    unicodeIndexerPath: byName(model, 'unicode_indexer.json'),
    voiceStyles: voices,
  }
}

export const voicesOf = (model) =>
  (model?.files ?? [])
    .filter((f) => f.role === 'voice')
    .map((f) => baseName(f.name))

// irodori-TTS。v4.1 は ONNX Runtime、v5 は irodori-cpu で動かす。どちらも声の一覧がなく、声の説明の文で指定する
export const isIrodori = (model) =>
  model?.engine === 'onnxruntime' || isIrodoriCpu(model)

export const loadIrodoriEngine = (model) =>
  isIrodoriCpu(model) ? loadIrodoriCpu(model) : loadIrodori(model)

export const ttsLangsOf = (model) =>
  isIrodori(model)
    ? ['ja']
    : model?.executorch === 'textToSpeech.KOKORO'
    ? KOKORO_LANGS
    : SUPERTONIC_LANGS

// 読み込みにかかった時間（設定を渡してから isReady になるまで）
function useLoadMs(config, isReady) {
  const startRef = useRef(null)
  const [loadMs, setLoadMs] = useState(null)
  useEffect(() => {
    startRef.current = config ? Date.now() : null
    setLoadMs(null)
  }, [config])
  useEffect(() => {
    if (isReady && startRef.current != null)
      setLoadMs(Date.now() - startRef.current)
  }, [isReady])
  return loadMs
}

// 落としてあるときだけ読み込む。ModelGate に渡せるよう { isReady, error } の形にそろえる
export function useStt(model, downloaded) {
  const config = useMemo(
    () => (model && downloaded ? sttConfigFor(model) : undefined),
    [model?.id, downloaded],
  ) // eslint-disable-line react-hooks/exhaustive-deps
  const stt = useSpeechToText(config)
  return { ...stt, loadMs: useLoadMs(config, stt.isReady) }
}

// irodori-TTS（ONNX Runtime か irodori-cpu）。useTextToSpeech と同じ形 { isReady, error, synthesize, synthesizeStop } で返す
function useIrodoriTts(model, enabled) {
  const [state, setState] = useState({
    isReady: false,
    error: null,
    loadMs: null,
  })
  const engineRef = useRef(null)
  useEffect(() => {
    if (!enabled || !model) return undefined
    let cancelled = false
    setState({ isReady: false, error: null, loadMs: null })
    loadIrodoriEngine(model)
      .then((engine) => {
        if (cancelled) return engine.release()
        engineRef.current = engine
        setState({ isReady: true, error: null, loadMs: engine.loadMs })
        return null
      })
      .catch((e) => {
        if (!cancelled) setState({ isReady: false, error: e, loadMs: null })
      })
    return () => {
      cancelled = true
      engineRef.current?.release()
      engineRef.current = null
    }
  }, [enabled, model?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  return {
    ...state,
    synthesize: (text, options) => engineRef.current.synthesize(text, options),
    synthesizeStop: () => engineRef.current?.synthesizeStop(),
  }
}

export function useTts(model, downloaded) {
  const irodori = isIrodori(model)
  const config = useMemo(
    () => (model && downloaded && !irodori ? ttsConfigFor(model) : undefined),
    [model?.id, downloaded],
  ) // eslint-disable-line react-hooks/exhaustive-deps
  const tts = useTextToSpeech(config)
  const loadMs = useLoadMs(config, tts.isReady)
  const ort = useIrodoriTts(model, irodori && downloaded)
  if (irodori) return ort
  return { ...tts, loadMs }
}

// 1 回の読み上げ。チャンクをつないだ波形と、作るのにかかった時間を返す
export async function synthesizeAll(
  tts,
  model,
  text,
  { voice, lang, onChunk } = {},
) {
  const kokoro = model.executorch === 'textToSpeech.KOKORO'
  // irodori は声の一覧がなく、voice に声の説明の文を入れる
  const options = isIrodori(model)
    ? { caption: voice }
    : kokoro
    ? { voice }
    : { voiceStyle: voice, lang }
  const parts = []
  let sampleRate = kokoro ? 24000 : 44100
  const t0 = Date.now()
  let firstMs = null
  for await (const chunk of tts.synthesize(text, options)) {
    if (firstMs == null) firstMs = Date.now() - t0
    parts.push(chunk.audio)
    sampleRate = chunk.sampleRate
    onChunk?.(chunk)
  }
  const total = parts.reduce((s, p) => s + p.length, 0)
  const audio = new Float32Array(total)
  let at = 0
  parts.forEach((p) => {
    audio.set(p, at)
    at += p.length
  })
  return {
    audio,
    sampleRate,
    ms: Date.now() - t0,
    firstMs,
    seconds: total / sampleRate,
  }
}
