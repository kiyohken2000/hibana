// irodori-TTS v5 を irodori-cpu（npm の expo-irodori-cpu、C++ の CPU ランタイム）で読み上げる。
// onnx/irodori.js の loadIrodori と同じ形 { loadMs, synthesize, synthesizeStop, release } で返すので、
// 読み上げる画面となんでも画面はどちらのエンジンでも同じように使える。
// ネイティブ側はモデルを 1 つしか開けないので、開いている数を数えて、最後の 1 つが手放したら閉じる。
import * as FileSystem from 'expo-file-system/legacy'
import {
  cancel as cancelIrodori,
  closeModel as closeIrodori,
  isAvailable as isIrodoriCpuAvailable,
  openModel as openIrodori,
  say as sayIrodori,
} from 'expo-irodori-cpu'
import { filePathFor, toNativePath } from './llama/download'
import { splitSentences } from './onnx/irodori'

export const isIrodoriCpu = (model) => model?.engine === 'irodori-cpu'
export const irodoriCpuAvailable = () => {
  try {
    return isIrodoriCpuAvailable()
  } catch {
    return false
  }
}

// 同じ文と声の説明なら同じ声になるよう、種は決めておく
const SEED = 1

let opened = null // { path, users, ready: Promise }

async function acquire(path) {
  if (opened?.path === path) {
    opened.users += 1
    await opened.ready
    return
  }
  const prev = opened
  opened = { path, users: 1, ready: null }
  opened.ready = (async () => {
    if (prev) await prev.ready.catch(() => {})
    await openIrodori(path)
  })()
  try {
    await opened.ready
  } catch (e) {
    opened = null
    throw e
  }
}

async function releaseOne(path) {
  if (opened?.path !== path) return
  opened.users -= 1
  if (opened.users > 0) return
  opened = null
  await closeIrodori().catch(() => {})
}

// WAV（16 bit PCM）を読んで Float32Array にする
async function readWav(uri) {
  const b64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  })
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i)
  const view = new DataView(bytes.buffer)
  const tag = (at) => String.fromCharCode(...bytes.subarray(at, at + 4))
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('irodori-cpu: not a WAV file')
  let at = 12
  let sampleRate = 48000
  let bits = 16
  while (at + 8 <= bytes.length) {
    const id = tag(at)
    const size = view.getUint32(at + 4, true)
    const body = at + 8
    if (id === 'fmt ') {
      sampleRate = view.getUint32(body + 4, true)
      bits = view.getUint16(body + 14, true)
    } else if (id === 'data') {
      if (bits !== 16) throw new Error(`irodori-cpu: ${bits}-bit WAV is not supported`)
      const n = Math.floor(Math.min(size, bytes.length - body) / 2)
      const audio = new Float32Array(n)
      for (let i = 0; i < n; i += 1) audio[i] = view.getInt16(body + i * 2, true) / 32768
      return { audio, sampleRate }
    }
    at = body + size + (size % 2)
  }
  throw new Error('irodori-cpu: no audio in the WAV file')
}

export async function loadIrodoriCpu(model) {
  if (!irodoriCpuAvailable()) throw new Error('irodori-cpu: the native module is not in this build')
  const t0 = Date.now()
  const file = model.files.find((f) => f.role === 'model') ?? model.files[0]
  const path = toNativePath(filePathFor(model, file))
  await acquire(path)
  let stopped = false
  let released = false
  const out = `${FileSystem.cacheDirectory}irodori-cpu-say.wav`

  return {
    loadMs: Date.now() - t0,
    // options.caption: 声の説明。空なら説明なし
    async *synthesize(text, { caption } = {}) {
      if (released) return
      stopped = false
      // ほかの画面が別のモデルを開いていたら、開き直す
      if (opened?.path !== path) await acquire(path)
      for (const sentence of splitSentences(text)) {
        if (stopped || released) return
        const started = Date.now()
        try {
          // eslint-disable-next-line no-await-in-loop
          await sayIrodori(sentence, out, { voiceCaption: caption, seed: SEED })
        } catch (e) {
          // 止めたときは、ネイティブ側が cancelled で終わる
          if (stopped || released) return
          throw e
        }
        if (stopped || released) return
        // eslint-disable-next-line no-await-in-loop
        const wav = await readWav(out)
        yield { ...wav, ms: Date.now() - started }
      }
    },
    synthesizeStop() {
      stopped = true
      cancelIrodori()
    },
    async release() {
      if (released) return
      released = true
      stopped = true
      cancelIrodori()
      await releaseOne(path)
    },
  }
}
