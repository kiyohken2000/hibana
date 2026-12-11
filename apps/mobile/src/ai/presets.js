// おすすめのモデルセット（梅・竹・松）。初めて開いたときの選択と、モデルのタブの先頭で使う。
// 中身はカタログの id で持つ。カタログから消えた id は黙って外す（セットが空になることはない想定）。
// 役割ごとに 1 つ、なるべく少なく。翻訳と絵の説明書きは会話のモデルで、Gemma 4 は写真も読むので 1 つで足りる。
// 12GB の端末でしか動かないもの（Gemma 4 E4B、Qwen3.5 9B）や、翻訳専用・OCR 専用のモデルは入れず、1 個ずつ選んでもらう。
import { ALL_MODELS, canRunOnDevice, totalBytes } from './llama/models'
import { pauseDownload, startDownload } from './modelManager'

export const PRESETS = [
  {
    key: 'ume',
    minRamGB: 4,
    ids: [
      'qwen3.5-2b-q4km', // 会話、調べもの、翻訳、絵の説明書き
      'lfm2.5-vl-450m-q4km', // 写真を読む、読み取り
      'd1-omni-600m-q8', // 振り分け、決める
      'whisper-base', // 文字起こし
      'supertonic', // 読み上げ
    ],
  },
  {
    key: 'take',
    minRamGB: 6,
    ids: [
      'qwen3.5-2b-q4km',
      'lfm2.5-vl-1.6b-q4km',
      'd1-omni-600m-q8',
      'whisper-small',
      'supertonic',
      'sdxs-512-dreamshaper', // 絵を描く
      'shieldgemma-2b-q4k', // 絵の前の安全フィルタ
    ],
  },
  {
    key: 'matsu',
    minRamGB: 8,
    ids: [
      'gemma4-e2b-it-q4km', // 1 つで会話、調べもの、翻訳と写真を読む
      'd1-omni-600m-q8',
      'whisper-small',
      'supertonic',
      'sdxs-512-dreamshaper',
      'shieldgemma-2b-q4k',
    ],
  },
].map((p) => ({
  ...p,
  models: p.ids.map((id) => ALL_MODELS.find((m) => m.id === id)).filter(Boolean),
}))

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
