// irodori-cpu（Irodori-TTS v5 を CPU で動かす C++ のランタイム）をアプリから呼ぶ。
// モデルは GGUF（例: sakasegawa/Irodori-TTS-v5-Small-PDD-4step-GGUF の Q8_0）。
import { requireOptionalNativeModule } from 'expo-modules-core'

const native = requireOptionalNativeModule('IrodoriCpu')

export const isIrodoriCpuAvailable = () => !!native && native.isAvailable()

// モデルを開く。前に開いていたものは閉じる。threads が 0 なら性能コアの数
export async function openIrodori(modelPath, { threads = 0, lowMemory = false } = {}) {
  if (!native) throw new Error('irodori-cpu: the native module is not in this build')
  return JSON.parse(await native.open(modelPath, threads, lowMemory))
}

// text を読み上げて outPath に WAV（48 kHz、16 bit）を書く。
// options は irodori-cpu のリクエストのオプション（voiceCaption、instructions、seed、speed、codecDecoder など）
export async function sayIrodori(text, outPath, options = {}) {
  if (!native) throw new Error('irodori-cpu: the native module is not in this build')
  const request = { text }
  for (const [key, value] of Object.entries(options)) {
    if (value === undefined || value === null || value === '') continue
    request[key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)] = value
  }
  return JSON.parse(await native.say(JSON.stringify(request), outPath))
}

export const cancelIrodori = () => native?.cancel()

export async function closeIrodori() {
  if (native) await native.close()
}
