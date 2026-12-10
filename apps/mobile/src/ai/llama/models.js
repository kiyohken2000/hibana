// llama.rn で動かすモデルの一覧（manifest）と、端末の RAM による絞り込み。
// FeedOwn（kiyohken2000/feedown、MIT）の apps/mobile/src/ai/llama/models.js から持ってきて広げたもの。
//
// 一覧そのものは catalog.json。手で直すのは catalog.sources.json で、
// `node scripts/build-model-catalog.mjs` がリビジョン、サイズ、sha256、ライセンスを Hugging Face から引いて作る。
//
// 1 つのモデルは複数のファイルを持てる:
//   files[].role: 'model'（本体。分割 GGUF なら 00001 から順に並ぶ）か 'mmproj'（画像や音声の射影）
//   files[].url はリビジョン（コミットハッシュ）付きで固定されている。

import * as Device from 'expo-device'
import catalog from './catalog.json'

// iOS の Device.totalMemory は物理メモリの約 9 割を返す（4GB の iPhone 13 mini で 3.6GB）。
// なので、しきい値は各クラスの報告値より少し下に置く。
export const RAM_TIER = {
  TIER_4GB: 3.5 * 1024 ** 3,
  TIER_6GB: 5.3 * 1024 ** 3,
  TIER_8GB: 7.0 * 1024 ** 3,
  TIER_12GB: 10.5 * 1024 ** 3,
}

const TIER_BY_GB = {
  4: RAM_TIER.TIER_4GB,
  6: RAM_TIER.TIER_6GB,
  8: RAM_TIER.TIER_8GB,
  12: RAM_TIER.TIER_12GB,
}

export function getDeviceRamBytes() {
  return Device.totalMemory ?? null
}

export function canRunOnDevice(model, ramBytes = getDeviceRamBytes()) {
  if (model?.minDeviceRamBytes == null) return { ok: true }
  if (ramBytes == null) {
    return { ok: false, reason: 'Device RAM unknown — cannot verify capacity' }
  }
  if (ramBytes < model.minDeviceRamBytes) {
    const have = (ramBytes / 1024 ** 3).toFixed(1)
    return {
      ok: false,
      reason: `Needs ~${model.minRamGB}GB+ RAM (this device: ${have}GB)`,
      needGB: model.minRamGB,
    }
  }
  return { ok: true }
}

const toModel = (entry) => ({
  runtime: 'completion',
  ...entry,
  minDeviceRamBytes:
    TIER_BY_GB[entry.minRamGB] ?? entry.minRamGB * 0.875 * 1024 ** 3,
})

// 搭載する予定のモデル全部（llama.rn、executorch、ONNX Runtime）。engine で分かれる。
export const ALL_MODELS = catalog.models.map(toModel)

// llama.rn で動かすモデル
export const LLAMA_MODELS = ALL_MODELS.filter((m) => m.engine === 'llama.rn')

export const modelsOfEngine = (engine) =>
  ALL_MODELS.filter((m) => m.engine === engine)

export function findModel(id) {
  return LLAMA_MODELS.find((m) => m.id === id) ?? null
}

export const totalBytes = (model) =>
  model.files.reduce((sum, f) => sum + (f.bytes ?? 0), 0)

export const filesOfRole = (model, role) =>
  model.files.filter((f) => f.role === role)

export const hasMmproj = (model) => filesOfRole(model, 'mmproj').length > 0

// シミュレーターでの動作確認に使う小さいモデル
export const SMOKE_TEST_MODEL_ID = 'qwen3-0.6b-q4km'
