// irodori-TTS v4.1 Small MF を ONNX Runtime で動かす（参照音声なし、話し方の指示なし）。
// モデルは raratu/Onsei-iOS-Models の v4.1-small-mf。
// 手順は Corvelis/irodori-tts-coreml（Apache-2.0）の ONNX の経路にならった:
//   文 → トークン → text_encoder → duration（長さ）→ context_kv → dit_step を 4 回（MeanFlow）→ dacvae_decode（48 kHz）
/* global BigInt, BigInt64Array */
import * as FileSystem from 'expo-file-system/legacy'
import { filePathFor, toNativePath } from '../llama/download'

export const IRODORI_SAMPLE_RATE = 48000
const LATENT_DIM = 32
const MIN_FRAMES = 13
const MAX_FRAMES = 768
const MAX_TOKENS = 256
// MeanFlow の 4 段。長い 1 文だけ前に寄せた刻みを使う（元の実装と同じ）
const LINEAR = [
  { time: 1, delta: 0.25 },
  { time: 0.75, delta: 0.25 },
  { time: 0.5, delta: 0.25 },
  { time: 0.25, delta: 0.25 },
]
const FRONT_LOADED = [
  { time: 1, delta: 0.125 },
  { time: 0.875, delta: 0.125 },
  { time: 0.75, delta: 0.25 },
  { time: 0.5, delta: 0.5 },
]
const SESSIONS = [
  'text_encoder',
  'speaker_encoder',
  'duration',
  'context_kv',
  'dit_step',
  'dacvae_decode',
]

const fileUri = (model, name) => {
  const file = model.files.find((f) => f.name.endsWith(`/${name}`))
  if (!file) throw new Error(`irodori: ${name} is missing from the catalog`)
  return filePathFor(model, file)
}

// ---- トークン化（Unigram、知らない文字は UTF-8 のバイトに落とす）----
function loadTokenizer(json) {
  const vocab = new Map()
  let maxLen = 1
  json.model.vocab.forEach(([piece, score], id) => {
    vocab.set(piece, [id, score])
    if (piece.length > maxLen) maxLen = piece.length
  })
  return { vocab, maxLen }
}

const normalize = (text) => {
  let s = text
  for (const [a, b] of [
    ['？', '?'],
    ['！', '!'],
    ['　', ''],
    ['\t', ''],
    ['[n]', ''],
    ['〜', 'ー'],
  ])
    s = s.split(a).join(b)
  s = s.normalize('NFKC')
  for (const [a, b] of [
    ['...', '…'],
    ['..', '…'],
    [' ', '▁'],
  ])
    s = s.split(a).join(b)
  return s
}

const utf8 = (ch) => {
  const out = []
  const c = ch.codePointAt(0)
  if (c < 0x80) out.push(c)
  else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63))
  else if (c < 0x10000)
    out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63))
  else
    out.push(
      0xf0 | (c >> 18),
      0x80 | ((c >> 12) & 63),
      0x80 | ((c >> 6) & 63),
      0x80 | (c & 63),
    )
  return out
}

function tokenize(tok, text) {
  const chars = Array.from(normalize(text))
  const n = chars.length
  const best = new Array(n + 1).fill(-Infinity)
  const prev = new Array(n + 1).fill(0)
  const chosen = new Array(n + 1).fill(0)
  best[0] = 0
  for (let i = 0; i < n; i++) {
    if (!Number.isFinite(best[i])) continue
    let piece = ''
    for (let j = i + 1; j <= n && j - i <= tok.maxLen; j++) {
      piece += chars[j - 1]
      const hit = tok.vocab.get(piece)
      if (!hit) continue
      const score = best[i] + hit[1]
      if (score > best[j]) {
        best[j] = score
        prev[j] = i
        chosen[j] = hit[0]
      }
    }
    if (!Number.isFinite(best[i + 1])) {
      best[i + 1] = best[i] - 100
      prev[i + 1] = i
      chosen[i + 1] = 0
    }
  }
  const ids = []
  for (let p = n; p > 0; p = prev[p]) {
    if (chosen[p] !== 0) {
      ids.push(chosen[p])
      continue
    }
    const bytes = chars.slice(prev[p], p).flatMap(utf8).reverse()
    for (const b of bytes) {
      const hit = tok.vocab.get(
        `<0x${b.toString(16).toUpperCase().padStart(2, '0')}>`,
      )
      ids.push(hit ? hit[0] : 0)
    }
  }
  ids.reverse()
  return [1, ...ids] // 先頭に BOS、EOS は付けない（元の実装と同じ）
}

// 短い日本語の 1 文は、末尾の「。」があると長さが伸びすぎることがある。元の実装と同じく外す
const JA = /[぀-ヿ㐀-鿿]/
function forConditioning(text, tokenCount) {
  const t = text.trim()
  if (tokenCount <= 1 || tokenCount > 8 || !t.endsWith('。') || t.length < 2)
    return text
  const body = t.slice(0, -1)
  if (/[。！？!?\n\r]/.test(body) || !JA.test(body)) return text
  return body
}
function useFrontLoaded(text, frames) {
  if (frames < 250) return false
  let body = text.trim().replace(/[。！？!?]$/, '')
  return !/[。！？!?\n\r]/.test(body) && /[぀-ヿ]/.test(body)
}

// onnxruntime-react-native は読み込んだ時点でネイティブを初期化する。使うときまで読み込まない
let ort = null
const ortApi = () => {
  if (!ort) ort = require('onnxruntime-react-native') // eslint-disable-line global-require
  return ort
}

// ---- 数値 ----
const f32 = (data, dims) => new (ortApi().Tensor)('float32', data, dims)
const ones = (n) => new Float32Array(n).fill(1)
// 乱数の元を固定する（mulberry32）。同じ文と同じ声の説明なら、毎回同じ声になる
const SEED = 12345
function seeded(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let x = a
    x = Math.imul(x ^ (x >>> 15), x | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}
function randn(n, random) {
  const out = new Float32Array(n)
  for (let i = 0; i < n; i += 2) {
    const u = random() || 1e-12
    const v = random()
    const r = Math.sqrt(-2 * Math.log(u))
    out[i] = r * Math.cos(2 * Math.PI * v)
    if (i + 1 < n) out[i + 1] = r * Math.sin(2 * Math.PI * v)
  }
  return out
}
// 文の長さに合わせて [1, len, dim] を [1, to, dim] に 0 で伸ばす
function padState(t, to) {
  const [, len, dim] = t.dims
  if (len >= to) return t
  const data = new Float32Array(to * dim)
  data.set(t.data.subarray(0, len * dim))
  return f32(data, [1, to, dim])
}

// 前後の無音を削る（20 ms ごとの音量で見る。話し始めの子音を切らないよう少し残す）
function trimSilence(wave) {
  const block = 960
  let first = -1
  let last = -1
  for (let b = 0; b < wave.length; b += block) {
    let e = 0
    const end = Math.min(b + block, wave.length)
    for (let i = b; i < end; i++) e += wave[i] * wave[i]
    if (Math.sqrt(e / (end - b)) > 0.002) {
      if (first < 0) first = b
      last = end
    }
  }
  if (first < 0) return wave
  const lead = 0.08 * IRODORI_SAMPLE_RATE
  const tail = 0.15 * IRODORI_SAMPLE_RATE
  return wave.slice(
    Math.max(0, first - lead),
    Math.min(wave.length, last + tail),
  )
}

// 文に分ける（1 回に読めるのは 256 トークン、約 30 秒まで）
export function splitSentences(text) {
  return (
    text
      .replace(/\r/g, '')
      .match(/[^。！？!?\n]+[。！？!?]*|\n+/g)
      ?.map((s) => s.trim())
      .filter(Boolean) ?? []
  )
}

// ---- 本体 ----
export async function loadIrodori(model, { threads = 4 } = {}) {
  const t0 = Date.now()
  const json = JSON.parse(
    await FileSystem.readAsStringAsync(fileUri(model, 'tokenizer.json')),
  )
  const tok = loadTokenizer(json)
  const options = {
    executionProviders: ['cpu'],
    intraOpNumThreads: threads,
    graphOptimizationLevel: 'all',
  }
  const s = {}
  try {
    for (const name of SESSIONS)
      s[name] = await ortApi().InferenceSession.create(
        toNativePath(fileUri(model, `${name}.onnx`)),
        options,
      )
  } catch (e) {
    await Promise.all(Object.values(s).map((x) => x.release?.()))
    throw e
  }
  // 参照音声なしの話者（0 を入れた結果）を先に作っておく
  const noRef = await s.speaker_encoder.run({
    ref_latent: f32(new Float32Array(4 * LATENT_DIM), [1, 4, LATENT_DIM]),
    mask: f32(new Float32Array(4), [1, 4]),
  })
  let stopped = false

  // 声の説明（「落ち着いた低い声の男性」など）。本文と同じ文章のエンコーダーで読み、caption_state を使う。
  // 同じ説明が続くことが多いので、最後の 1 つを取っておく
  let cachedCaption = { text: null, state: null }
  async function encodeCaption(caption) {
    const text = caption?.trim()
    if (!text) return null
    if (cachedCaption.text === text) return cachedCaption.state
    const ids = tokenize(tok, text)
    if (ids.length <= 1) return null
    if (ids.length > MAX_TOKENS)
      throw new Error('irodori: voice description is too long')
    const out = await s.text_encoder.run({
      input_ids: new (ortApi().Tensor)(
        'int64',
        BigInt64Array.from(ids.map(BigInt)),
        [1, ids.length],
      ),
      mask: f32(ones(ids.length), [1, ids.length]),
    })
    cachedCaption = { text, state: out.caption_state }
    return out.caption_state
  }

  // 1 文を声にする。返り値は 48 kHz の波形と、段ごとの時間
  async function speakSentence(sentence, caption, random) {
    let ids = tokenize(tok, sentence)
    const cond = forConditioning(sentence, ids.length)
    if (cond !== sentence) ids = tokenize(tok, cond)
    if (ids.length <= 1) return null
    if (ids.length > MAX_TOKENS) ids = ids.slice(0, MAX_TOKENS)
    const L = ids.length
    const ms = {}
    let mark = Date.now()
    const textOut = await s.text_encoder.run({
      input_ids: new (ortApi().Tensor)(
        'int64',
        BigInt64Array.from(ids.map(BigInt)),
        [1, L],
      ),
      mask: f32(ones(L), [1, L]),
    })
    ms.text = Date.now() - mark
    const textState = textOut.text_state
    const textMask = f32(ones(L), [1, L])
    mark = Date.now()
    const described = await encodeCaption(caption)
    ms.caption = Date.now() - mark
    // 説明がなければ、本文の caption_state を中身なし（mask 0、has_caption 0）で渡す
    const captionState = described ?? textOut.caption_state
    const Lc = captionState.dims[1]
    const captionMask = f32(described ? ones(Lc) : new Float32Array(Lc), [
      1,
      Lc,
    ])
    const hasCaption = f32(new Float32Array([described ? 1 : 0]), [1])

    mark = Date.now()
    const dur = await s.duration.run({
      text_state: textState,
      text_mask: textMask,
      speaker_state: noRef.speaker_state,
      has_speaker: f32(new Float32Array([0]), [1]),
      caption_state: captionState,
      caption_mask: captionMask,
      has_caption: hasCaption,
    })
    const predicted = Math.expm1(dur.log_frames.data[0])
    if (!Number.isFinite(predicted)) throw new Error('irodori: bad duration')
    const frames = Math.round(
      Math.min(MAX_FRAMES, Math.max(MIN_FRAMES, predicted)),
    )
    ms.duration = Date.now() - mark

    mark = Date.now()
    const condLen = Math.max(L, captionState.dims[1])
    const ctx = await s.context_kv.run({
      text_state: padState(textState, condLen),
      speaker_state: noRef.speaker_state,
      caption_state: padState(captionState, condLen),
    })
    ms.context = Date.now() - mark
    if (stopped) return null

    mark = Date.now()
    const schedule = useFrontLoaded(cond, frames) ? FRONT_LOADED : LINEAR
    let latent = randn(frames * LATENT_DIM, random)
    const fixed = {
      ...ctx,
      text_mask: f32(
        (() => {
          const m = new Float32Array(condLen)
          m.fill(1, 0, L)
          return m
        })(),
        [1, condLen],
      ),
      speaker_mask: noRef.speaker_mask,
      caption_mask: f32(
        (() => {
          const m = new Float32Array(condLen)
          if (described) m.fill(1, 0, Lc)
          return m
        })(),
        [1, condLen],
      ),
      speaker_kv_scales: f32(ones(12), [12]),
    }
    for (const step of schedule) {
      if (stopped) return null
      const out = await s.dit_step.run({
        ...fixed,
        t: f32(new Float32Array([step.time]), [1]),
        delta_t: f32(new Float32Array([step.delta]), [1]),
        x_t: f32(latent, [1, frames, LATENT_DIM]),
      })
      const v = out.v_pred.data
      const next = new Float32Array(latent.length)
      for (let i = 0; i < latent.length; i++)
        next[i] = latent[i] - step.delta * v[i]
      latent = next
    }
    ms.dit = Date.now() - mark

    mark = Date.now()
    const dec = await s.dacvae_decode.run({
      latent: f32(latent, [1, frames, LATENT_DIM]),
    })
    ms.decode = Date.now() - mark
    const wave = trimSilence(Float32Array.from(dec.waveform.data))
    return { audio: wave, sampleRate: IRODORI_SAMPLE_RATE, frames, ms }
  }

  return {
    loadMs: Date.now() - t0,
    // executorch の useTextToSpeech と同じ形（文ごとに波形を返す）
    // options.caption: 声の説明。空なら説明なし
    async *synthesize(text, { caption } = {}) {
      stopped = false
      const random = seeded(SEED)
      for (const sentence of splitSentences(text)) {
        if (stopped) return
        const r = await speakSentence(sentence, caption, random)
        if (r) yield r
      }
    },
    synthesizeStop() {
      stopped = true
    },
    async release() {
      stopped = true
      await Promise.all(Object.values(s).map((x) => x.release?.()))
    },
  }
}
