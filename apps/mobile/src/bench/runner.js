// 測り方。測るタブ（scenes/measure）と検証用の画面（scenes/settings/dev/VerifyLab.js）から呼ぶ。
// 速さは llama.rn の timings と、トークンのコールバックの時刻から出す。
// メモリと電池は modules/device-stats から読む（シミュレーターでは電池は -1）。

import * as Device from 'expo-device'
import { initLlama, loadLlamaModelInfo, BuildInfo } from 'llama.rn'
import { getDeviceStats } from '../../modules/device-stats'
import { MMPROJ_USE_GPU } from '../ai/llama/useLlamaRnLLM'
import {
  mmprojPathFor,
  modelPathFor,
  toNativePath,
} from '../ai/llama'
import {
  FIXTURE_VERSION,
  IMAGE_QUESTIONS,
  LONG_MESSAGES,
  SHORT_MESSAGES,
  SUSTAINED_MESSAGES,
  VLM_PROMPT,
} from './fixtures'
import { backendOf, largeMoeParams, npuDevices } from '../ai/llama/accelerator'

const now = () =>
  typeof performance !== 'undefined' && performance.now
    ? performance.now()
    : Date.now()
const round1 = (n) => (Number.isFinite(n) ? Math.round(n * 10) / 10 : null)
const round2 = (n) => (Number.isFinite(n) ? Math.round(n * 100) / 100 : null)

export function deviceInfo() {
  return {
    modelName: Device.modelName,
    modelId: Device.modelId,
    osName: Device.osName,
    osVersion: Device.osVersion,
    totalMemory: Device.totalMemory,
    isDevice: Device.isDevice,
    llamaRn: `${BuildInfo.number} (${BuildInfo.commit})`,
    fixtureVersion: FIXTURE_VERSION,
  }
}

export const readStats = () => getDeviceStats()

// GGUF の中の <arch>.block_count と <arch>.expert_count（読み込む前に読める）
export async function readModelShape(model) {
  try {
    const info = await loadLlamaModelInfo(toNativePath(modelPathFor(model)))
    const arch = info['general.architecture']
    const num = (key) => {
      const v = Number(info[`${arch}.${key}`])
      return Number.isFinite(v) ? v : null
    }
    return {
      arch,
      blockCount: num('block_count'),
      expertCount: num('expert_count'),
      expertUsedCount: num('expert_used_count'),
      contextLength: num('context_length'),
    }
  } catch (e) {
    return { error: e?.message ?? String(e) }
  }
}

// options: { nCtx, nGpuLayers, useMmap, nCpuMoe, useMmproj, extra }
// extra: initLlama にそのまま足す設定（決定モデルの n_batch、bge-m3 の embedding など）
export async function loadModel(model, options, onPhase) {
  const params = {
    model: toNativePath(modelPathFor(model)),
    n_ctx: options.nCtx,
    n_gpu_layers: options.nGpuLayers,
    use_mmap: options.useMmap,
    ...npuDevices(),
    ...largeMoeParams(model),
    ...options.extra,
  }
  if (options.nCpuMoe > 0) params.n_cpu_moe = options.nCpuMoe

  const before = readStats()
  onPhase?.('loading model')
  const t0 = now()
  let progress = 0
  const ctx = await initLlama(params, (p) => {
    progress = p
  })
  const loadMs = now() - t0
  const afterModel = readStats()

  let mmproj = null
  const mmprojPath = mmprojPathFor(model)
  if (options.useMmproj && mmprojPath) {
    onPhase?.('loading mmproj')
    const t1 = now()
    await ctx.initMultimodal({ path: toNativePath(mmprojPath), use_gpu: MMPROJ_USE_GPU })
    const support = await ctx.getMultimodalSupport()
    mmproj = { loadMs: now() - t1, support, after: readStats() }
  }

  return {
    ctx,
    params,
    loadMs,
    progress,
    mmproj,
    gpu: ctx.gpu,
    backend: backendOf(ctx),
    reasonNoGPU: ctx.reasonNoGPU,
    devices: ctx.devices,
    decision: ctx.model?.decision ?? null,
    memory: { before, afterModel },
  }
}

// 1 回の生成。初回トークンまでの時間はコールバックで測る。
export async function runCompletion(ctx, messages, { nPredict = 256, onToken } = {}) {
  let firstAt = null
  let tokens = 0
  const t0 = now()
  const res = await ctx.completion(
    {
      messages,
      n_predict: nPredict,
      temperature: 0.7,
      top_p: 0.9,
      enable_thinking: false,
    },
    (data) => {
      if (firstAt === null) firstAt = now()
      tokens += 1
      onToken?.(data, tokens)
    },
  )
  const end = now()
  const t = res?.timings ?? {}
  return {
    totalMs: end - t0,
    ttftMs: (firstAt ?? end) - t0,
    promptTokens: t.prompt_n,
    promptPerSec: round1(t.prompt_per_second),
    predictedTokens: t.predicted_n,
    predictedPerSec: round1(t.predicted_per_second),
    cacheTokens: t.cache_n,
    stoppedLimit: !!res?.stopped_limit,
    sample: String(res?.text ?? '').trim().slice(0, 240),
    memory: readStats(),
  }
}

export const runShort = (ctx, opts) => runCompletion(ctx, SHORT_MESSAGES, { nPredict: 128, ...opts })
export const runLong = (ctx, opts) => runCompletion(ctx, LONG_MESSAGES, { nPredict: 128, ...opts })

// 決まった時間、生成を続ける。1 分ごとに tok/s とメモリ、電池、温度を残す。
// 1 回の生成が n_ctx を超えないよう、512 トークンずつ区切ってやり直す（プロンプトはキャッシュが効く）。
export async function runSustained(ctx, { durationMs = 5 * 60 * 1000, shouldStop, onMinute, onTick } = {}) {
  const start = now()
  const startStats = readStats()
  const minutes = []
  let bucketStart = start
  let bucketTokens = 0
  let totalTokens = 0
  let rounds = 0
  let stopped = false

  const closeBucket = (at) => {
    const secs = (at - bucketStart) / 1000
    const entry = {
      minute: minutes.length + 1,
      tokens: bucketTokens,
      tokPerSec: round1(secs > 0 ? bucketTokens / secs : null),
      stats: readStats(),
    }
    minutes.push(entry)
    onMinute?.(entry)
    bucketStart = at
    bucketTokens = 0
  }

  while (!stopped && now() - start < durationMs) {
    rounds += 1
    await ctx.completion(
      {
        messages: SUSTAINED_MESSAGES,
        n_predict: 512,
        temperature: 0.8,
        top_p: 0.95,
        enable_thinking: false,
        ignore_eos: true,
      },
      () => {
        const at = now()
        bucketTokens += 1
        totalTokens += 1
        if (at - bucketStart >= 60 * 1000) closeBucket(at)
        onTick?.({ elapsedMs: at - start, totalTokens })
        if (shouldStop?.() || at - start >= durationMs) {
          stopped = stopped || !!shouldStop?.()
          Promise.resolve().then(() => ctx.stopCompletion()).catch(() => {})
        }
      },
    )
    if (shouldStop?.()) stopped = true
  }
  const end = now()
  if (bucketTokens > 0) closeBucket(end)
  const endStats = readStats()
  return {
    durationMs: end - start,
    rounds,
    totalTokens,
    avgTokPerSec: round1(totalTokens / ((end - start) / 1000)),
    minutes,
    batteryStart: startStats?.batteryLevel ?? null,
    batteryEnd: endStats?.batteryLevel ?? null,
    stopped,
  }
}

// 検証 2: 画像を渡して説明させる。初回トークンまでの時間に画像のエンコードが入る。
export async function runVlm(ctx, imagePath, opts) {
  const messages = [
    {
      role: 'user',
      content: [
        { type: 'image_url', image_url: { url: toNativePath(imagePath) } },
        { type: 'text', text: VLM_PROMPT },
      ],
    },
  ]
  return runCompletion(ctx, messages, { nPredict: 256, ...opts })
}

// 検証 2: d1-omni で画像を分ける（生成なし、1 回の forward）
export async function runDecide(ctx, imagePath) {
  const t0 = now()
  const res = await ctx.decide({
    state: null,
    questions: IMAGE_QUESTIONS,
    files: [toNativePath(imagePath)],
  })
  const ms = now() - t0
  const kind = res?.answers?.kind
  return {
    ms,
    choice: kind?.choice,
    confidence: round2(kind?.confidence),
    probabilities: kind?.probabilities,
    hasText: round2(res?.answers?.hasText?.noul),
    inputTokens: res?.usage?.input_tokens,
    memory: readStats(),
  }
}

// 解放してから、メモリが戻ったかを見る
export async function releaseModel(ctx) {
  const before = readStats()
  try {
    await ctx.releaseMultimodal?.()
  } catch {
    /* mmproj を読んでいない */
  }
  await ctx.release()
  await new Promise((r) => setTimeout(r, 500))
  return { before, after: readStats() }
}
