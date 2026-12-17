// 画面に出すためのモデル一覧の見せ方（ジャンルの並び、名前、量子化、サイズ）。
import { ALL_MODELS, onCatalogChange, totalBytes } from './llama/models'
import { irodoriCpuAvailable } from './irodoriCpu'

// executorch でいま画面につないでいるジャンル（ほかは後で）
const EXECUTORCH_GENRES = ['stt', 'tts', 'image-gen', 'ocr']

// アプリの画面で選べるモデル。
// - llama.rn のものと、executorch の文字起こし・読み上げ・画像生成・文字の読み取りと、ONNX Runtime の irodori-TTS
// - irodori-cpu の irodori-TTS v5 は、ネイティブモジュールが入っている（arm64 の）ビルドだけ
// - llama.cpp のパッチが要るもの（Unlimited-SVG）は出さない
// - licenseAction: 'register' は配る側の手続き（商用の登録など）が済むまで出さない。'accept' は
//   ダウンロードの前にライセンスへの同意をもらう形で出す（src/ai/license.js。PLaMo は登録済み）。PLaMo は minLevel 2 なので、
//   PLaMo 用の頼み方（translateStyle）を知らない古いアプリには出ない
// - hidden のもの（使う画面がまだないもの。カタログには残す）も出さない
// カタログが入れ替わったら中身だけを作り直す（同じ配列を持ち続けられるように）
const inApp = (m) =>
  (m.engine === 'llama.rn' ||
    (m.engine === 'executorch' && EXECUTORCH_GENRES.includes(m.genre)) ||
    (m.engine === 'onnxruntime' && m.genre === 'tts') ||
    (m.engine === 'irodori-cpu' && m.genre === 'tts' && irodoriCpuAvailable())) &&
  !m.requiresPatch &&
  (!m.licenseAction || m.licenseAction === 'accept') &&
  !m.hidden
export const APP_MODELS = ALL_MODELS.filter(inApp)
onCatalogChange(() => APP_MODELS.splice(0, APP_MODELS.length, ...ALL_MODELS.filter(inApp)))

// モデルのタブでの並び。辞書のキーは models.genres.<genre>
export const GENRE_ORDER = [
  'text',
  'vlm',
  'translate',
  'stt',
  'tts',
  'image-gen',
  'decide',
  'ocr',
  'embed',
  'classify',
  'guard',
  'function',
]

// genre は主なジャンル（モデルのタブで並べる場所、検証ラボの分け方）。
// genres があれば、ほかのジャンルの画面でも選べる（Gemma 4 は画像も文章もこなす）。
export const genresOf = (model) => model.genres ?? [model.genre]

export const modelsOfGenre = (genre) =>
  APP_MODELS.filter((m) => genresOf(m).includes(genre))

// ファイル名から量子化の種類（Q4_K_M、Q8_0、F16 など）を拾う
export function quantOf(model) {
  const name = model.files.find((f) => f.role === 'model')?.name ?? ''
  const m = name.match(/(UD-)?(IQ\d\w*|Q\d(?:_[A-Z0-9]+)*|BF16|F16|f16|F32)/)
  if (m) return m[0].toUpperCase()
  // executorch の .pte（whisper_tiny_xnnpack_int8.pte など）
  const pte = model.files
    .map((f) => f.name.match(/_(int8|8da4w|fp16|fp32)\.pte$/)?.[1])
    .find(Boolean)
  return pte ? pte.toUpperCase() : ''
}

export function fmtBytes(bytes) {
  if (bytes == null) return '—'
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  return `${Math.round(bytes / 1024 ** 2)} MB`
}

export const modelSize = (model) => fmtBytes(totalBytes(model))

// 端末の言語に合わせたメモ（catalog の note は { en, ja }）
export function noteOf(model, language) {
  const note = model.note
  if (!note) return ''
  if (typeof note === 'string') return note
  return note[language] ?? note.en ?? ''
}
