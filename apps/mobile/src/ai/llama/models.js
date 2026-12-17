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

// このアプリが読めるカタログの機能レベル。
// カタログは外（hibana.pages.dev/models.json）からも取ってくるので、古いアプリに読めないモデルが届かないよう、
// 各モデルの minLevel（なければ 1）がこれ以下のものだけを使う。
// 上げるとき: llama.rn を上げて新しいアーキテクチャのモデルが動くようになった、
// カタログに新しい項目（その項目がないと正しく動かないもの）を足した、など。
// 上げたら、それを必要とするモデルの catalog.sources.json に minLevel を書く。
export const CATALOG_LEVEL = 2

const ENGINES = ['llama.rn', 'executorch', 'onnxruntime', 'irodori-cpu']
// ダウンロード先は Hugging Face の、コミットハッシュで固定した URL だけ
const PINNED_HF_URL = /^https:\/\/huggingface\.co\/[^/]+\/[^/]+\/resolve\/[0-9a-f]{40}\//

// このアプリで使えるモデルか（書式が合っていて、機能レベルが足りている）
export function usableEntry(entry) {
  return (
    typeof entry?.id === 'string' &&
    typeof entry.displayName === 'string' &&
    ENGINES.includes(entry.engine) &&
    (entry.minLevel ?? 1) <= CATALOG_LEVEL &&
    Array.isArray(entry.files) &&
    entry.files.length > 0 &&
    entry.files.every(
      (f) =>
        typeof f?.name === 'string' &&
        typeof f.url === 'string' &&
        PINNED_HF_URL.test(f.url) &&
        (f.sha256 == null || /^[0-9a-f]{64}$/.test(f.sha256)),
    )
  )
}

// 搭載する予定のモデル全部（llama.rn、executorch、ONNX Runtime）。engine で分かれる。
// 同梱の catalog.json で始め、起動時に端末に保存してある新しいカタログがあれば applyCatalog で入れ替える。
// ほかのファイルが同じ配列を持ち続けられるよう、中身だけを入れ替える。
export const ALL_MODELS = []

// llama.rn で動かすモデル
export const LLAMA_MODELS = []

// おすすめセット（梅・竹・松）の元: [{ key, minRamGB, ids }]。中身のモデルは presets.js で引く
export const CATALOG_PRESETS = []
const usablePreset = (p) =>
  typeof p?.key === 'string' &&
  typeof p.minRamGB === 'number' &&
  Array.isArray(p.ids) &&
  (p.minLevel ?? 1) <= CATALOG_LEVEL

// 同梱のカタログが作られた日時（これより古い保存済みカタログは使わない）
export const BUNDLED_GENERATED_AT = catalog.generatedAt

const listeners = new Set()
export const onCatalogChange = (fn) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

// カタログを入れ替える。使えるモデルが 1 つもなければ何もしないで false
export function applyCatalog(next) {
  const models = (next?.models ?? []).filter(usableEntry).map(toModel)
  if (models.length === 0) return false
  ALL_MODELS.splice(0, ALL_MODELS.length, ...models)
  LLAMA_MODELS.splice(0, LLAMA_MODELS.length, ...models.filter((m) => m.engine === 'llama.rn'))
  // 外のカタログにセットがなければ、同梱のものを使う
  const presets = (next.presets ?? catalog.presets ?? []).filter(usablePreset)
  CATALOG_PRESETS.splice(0, CATALOG_PRESETS.length, ...presets)
  listeners.forEach((fn) => fn())
  return true
}

applyCatalog(catalog)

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
