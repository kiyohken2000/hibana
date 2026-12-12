// 標準ベンチ。条件（プロンプト、出力の長さ、シード、コンテキスト長、読み込みの設定）を固定し、
// 端末どうしで比べられる数値だけを出す。ランキングに載せるのはこの結果だけ（企画書の「結果の登録と比較」）。
// 条件を変えたら STANDARD_BENCH_VERSION を上げる。版が違う結果は比べない。
import * as Device from 'expo-device'
import { BuildInfo } from 'llama.rn'
import { APP_VERSION } from '../utils/appVersion'
import { quantOf } from '../ai/catalogView'
import { filesOfRole } from '../ai/llama/models'
import { FIXTURE_VERSION, LONG_MESSAGES, SHORT_MESSAGES } from './fixtures'
import { loadModel, readStats, releaseModel, runSustained } from './runner'

export const STANDARD_BENCH_VERSION = 1

export const STANDARD_CONDITIONS = {
  nCtx: 4096,
  nGpuLayers: 99,
  useMmap: true,
  nCpuMoe: 0,
  useMmproj: false,
  nPredict: 128,
  seed: 42,
  sustainedMs: 5 * 60 * 1000,
}

const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now())
const round1 = (n) => (Number.isFinite(n) ? Math.round(n * 10) / 10 : null)

// 貪欲法、シード固定、EOS を無視して必ず nPredict トークン出す
async function fixedCompletion(ctx, messages) {
  let firstAt = null
  const t0 = now()
  const res = await ctx.completion(
    {
      messages,
      n_predict: STANDARD_CONDITIONS.nPredict,
      temperature: 0,
      seed: STANDARD_CONDITIONS.seed,
      ignore_eos: true,
      enable_thinking: false,
    },
    () => {
      if (firstAt === null) firstAt = now()
    },
  )
  const end = now()
  const t = res?.timings ?? {}
  return {
    ttftMs: Math.round((firstAt ?? end) - t0),
    promptTokens: t.prompt_n ?? null,
    promptPerSec: round1(t.prompt_per_second),
    predictedTokens: t.predicted_n ?? null,
    predictedPerSec: round1(t.predicted_per_second),
  }
}

export function environment() {
  const s = readStats()
  return {
    device: Device.modelName ?? 'unknown',
    deviceId: Device.modelId ?? null,
    os: `${Device.osName ?? ''} ${Device.osVersion ?? ''}`.trim(),
    ramBytes: Device.totalMemory ?? null,
    isDevice: Device.isDevice !== false,
    runtime: 'llama.rn',
    runtimeVersion: `${BuildInfo.number} (${BuildInfo.commit})`,
    appVersion: APP_VERSION,
    thermalAtStart: s?.thermalState ?? 'unknown',
    chargingAtStart: s?.charging ?? null,
    batteryAtStart: s?.batteryLevel ?? null,
  }
}

const peak = (a, b) => Math.max(a ?? 0, b ?? 0) || null

// onStep(step): 'load' | 'short' | 'long' | 'sustained' | 'release'
// sustained: 5 分の連続生成（発熱での落ち方）も測るか
export async function runStandardBench(model, { sustained = false, onStep, onTick, shouldStop } = {}) {
  const startedAt = Date.now()
  const env = environment()
  let peakMemory = readStats()?.appMemoryBytes ?? null
  const track = () => {
    peakMemory = peak(peakMemory, readStats()?.appMemoryBytes)
  }

  onStep?.('load')
  const loaded = await loadModel(model, STANDARD_CONDITIONS)
  const ctx = loaded.ctx
  track()
  try {
    onStep?.('short')
    const short = await fixedCompletion(ctx, SHORT_MESSAGES)
    track()
    onStep?.('long')
    const long = await fixedCompletion(ctx, LONG_MESSAGES)
    track()
    let sus = null
    if (sustained && !shouldStop?.()) {
      onStep?.('sustained')
      const r = await runSustained(ctx, {
        durationMs: STANDARD_CONDITIONS.sustainedMs,
        shouldStop,
        onTick: (x) => {
          onTick?.(x)
        },
        onMinute: track,
      })
      const first = r.minutes[0]?.tokPerSec ?? null
      const last = r.minutes[r.minutes.length - 1]?.tokPerSec ?? null
      sus = {
        durationMs: Math.round(r.durationMs),
        avgTokPerSec: r.avgTokPerSec,
        perMinute: r.minutes.map((m) => m.tokPerSec),
        // 最初の 1 分に対する最後の 1 分の割合（1 なら落ちていない）
        retention: first && last ? Math.round((last / first) * 100) / 100 : null,
        batteryStart: r.batteryStart,
        batteryEnd: r.batteryEnd,
        thermalEnd: readStats()?.thermalState ?? 'unknown',
        stopped: r.stopped,
      }
    }
    return {
      benchVersion: STANDARD_BENCH_VERSION,
      fixtureVersion: FIXTURE_VERSION,
      startedAt,
      model: {
        id: model.id,
        name: model.displayName,
        quant: quantOf(model),
        sha256: filesOfRole(model, 'model')[0]?.sha256 ?? null,
        revision: model.revision ?? null,
      },
      env,
      gpu: !!loaded.gpu,
      backend: loaded.backend,
      reasonNoGPU: loaded.reasonNoGPU ?? null,
      loadMs: Math.round(loaded.loadMs),
      short,
      long,
      sustained: sus,
      peakMemoryBytes: peakMemory,
    }
  } finally {
    onStep?.('release')
    await releaseModel(ctx).catch(() => {})
  }
}
