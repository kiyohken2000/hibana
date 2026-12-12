// おすすめのモデルセット（梅・竹・松）。初めて開いたときの選択と、モデルのタブの先頭で使う。
// 中身（key、minRamGB、モデルの id）はカタログの presets（catalog.sources.json に書く）。
// カタログから消えた id は黙って外す（セットが空になることはない想定）。
import { ALL_MODELS, CATALOG_PRESETS, canRunOnDevice, onCatalogChange, totalBytes } from './llama/models'
import { pauseDownload, startDownload } from './modelManager'

const build = () =>
  CATALOG_PRESETS.map((p) => ({
    ...p,
    models: p.ids.map((id) => ALL_MODELS.find((m) => m.id === id)).filter(Boolean),
  })).filter((p) => p.models.length > 0)

// カタログが入れ替わったら中身だけを作り直す（同じ配列を持ち続けられるように）
export const PRESETS = build()
onCatalogChange(() => PRESETS.splice(0, PRESETS.length, ...build()))

export const presetBytes = (preset) =>
  preset.models.reduce((sum, m) => sum + totalBytes(m), 0)

// セットのモデルが全部この端末で動くか
export const presetFits = (preset) =>
  preset.models.every((m) => canRunOnDevice(m).ok)

// この端末に合う一番大きいセット
export const recommendedPreset = () =>
  [...PRESETS].reverse().find(presetFits) ?? null

// セットの落としていないものを 1 つずつ落とす（一度に全部始めると回線を取り合う）。
// 止めるときは stopPreset。途中まで落としたものは続きから再開できる
let running = null // { key, stopped }

export async function downloadPreset(preset, statuses) {
  // 同じセットを続けて押したときは、走っているものに任せる
  if (running?.key === preset.key && !running.stopped) return
  if (running) running.stopped = true
  const run = { key: preset.key, stopped: false }
  running = run
  try {
    for (const m of preset.models) {
      if (run.stopped) break
      if (statuses[m.id]?.state === 'downloaded') continue
      // eslint-disable-next-line no-await-in-loop
      await startDownload(m)
    }
  } finally {
    if (running === run) running = null
  }
}

export async function stopPreset(preset) {
  if (running?.key === preset.key) running.stopped = true
  await Promise.all(preset.models.map((m) => pauseDownload(m)))
}
