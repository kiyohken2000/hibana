// 決定モデルの標準ベンチ。文章は作らないので tok/s ではなく、1 件の答えにかかる時間と 1 秒あたりの件数を測る。
// d1 は decide()、bge-m3 zero-shot は rerank で答える（振り分けると同じ呼び方）。
// 決まった 16 件（はい / いいえ 8 件、選択肢 8 件）を順に聞き、正解と合った割合も残す。
// 条件を変えたら DECISION_BENCH_VERSION を上げる。
import { quantOf } from '../ai/catalogView'
import { filesOfRole } from '../ai/llama/models'
import {
  loadOptionsFor,
  prepareZeroShot,
  zeroShotAnswer,
} from '../ai/llama/zeroShot'
import {
  CHOICE_SET,
  DECISION_FIXTURE_VERSION,
  YESNO_SET,
} from './decisionFixtures'
import { loadModel, readStats, releaseModel } from './runner'
import { environment } from './standard'

export const DECISION_BENCH_VERSION = 1

export const DECISION_CONDITIONS = {
  nGpuLayers: 99,
  useMmap: true,
  nCpuMoe: 0,
  useMmproj: false,
  items: YESNO_SET.items.length + CHOICE_SET.items.length,
}

export const isDecisionModel = (model) =>
  model?.runtime === 'decide' || model?.runtime === 'rerank'

const now = () =>
  typeof performance !== 'undefined' && performance.now
    ? performance.now()
    : Date.now()
const round2 = (n) => (Number.isFinite(n) ? Math.round(n * 100) / 100 : null)

async function ask(ctx, zeroShot, text, set, mode) {
  if (zeroShot) {
    return zeroShotAnswer(ctx, text, {
      mode,
      hypothesis: set.hypothesis,
      hypotheses: set.hypotheses,
    })
  }
  const questions =
    mode === 'yesno'
      ? { q: { type: 'noul', instructions: set.question } }
      : {
          q: {
            type: 'choice',
            instructions: set.question,
            criteria: set.options,
          },
        }
  const res = await ctx.decide({ state: text, questions })
  return res?.answers?.q
}

const isCorrect = (mode, answer, expected) =>
  mode === 'yesno'
    ? (answer?.noul ?? 0) >= 0.5 === expected
    : answer?.choice === expected

async function runSet(ctx, zeroShot, set, mode, track) {
  const times = []
  let correct = 0
  const t0 = now()
  for (const item of set.items) {
    const s = now()
    const answer = await ask(ctx, zeroShot, item.text, set, mode)
    times.push(now() - s)
    if (isCorrect(mode, answer, item.expected)) correct += 1
    track()
  }
  const totalMs = now() - t0
  return {
    items: set.items.length,
    firstMs: Math.round(times[0]),
    avgMs: Math.round(times.reduce((a, b) => a + b, 0) / times.length),
    totalMs: Math.round(totalMs),
    perSec: round2(set.items.length / (totalMs / 1000)),
    accuracy: round2(correct / set.items.length),
  }
}

// onStep(step): 'load' | 'yesno' | 'choice' | 'release'
export async function runDecisionBench(model, { onStep } = {}) {
  const startedAt = Date.now()
  const env = environment()
  const zeroShot = model.runtime === 'rerank'
  let peakMemory = readStats()?.appMemoryBytes ?? null
  const track = () => {
    peakMemory =
      Math.max(peakMemory ?? 0, readStats()?.appMemoryBytes ?? 0) || null
  }

  onStep?.('load')
  const extra = loadOptionsFor(model)
  const loaded = await loadModel(model, {
    ...DECISION_CONDITIONS,
    nCtx: extra.n_ctx,
    extra,
  })
  const ctx = loaded.ctx
  track()
  try {
    if (zeroShot) await prepareZeroShot(ctx)
    onStep?.('yesno')
    const yesno = await runSet(ctx, zeroShot, YESNO_SET, 'yesno', track)
    onStep?.('choice')
    const choice = await runSet(ctx, zeroShot, CHOICE_SET, 'choice', track)
    const items = yesno.items + choice.items
    return {
      kind: 'decision',
      benchVersion: DECISION_BENCH_VERSION,
      fixtureVersion: DECISION_FIXTURE_VERSION,
      startedAt,
      model: {
        id: model.id,
        name: model.displayName,
        quant: quantOf(model),
        sha256: filesOfRole(model, 'model')[0]?.sha256 ?? null,
        revision: model.revision ?? null,
        runtime: model.runtime,
      },
      env,
      gpu: !!loaded.gpu,
      backend: loaded.backend,
      reasonNoGPU: loaded.reasonNoGPU ?? null,
      loadMs: Math.round(loaded.loadMs),
      yesno,
      choice,
      // 16 件をまとめた 1 秒あたりの件数（一覧に出す数字）
      perSec: round2(items / ((yesno.totalMs + choice.totalMs) / 1000)),
      peakMemoryBytes: peakMemory,
    }
  } finally {
    onStep?.('release')
    await releaseModel(ctx).catch(() => {})
  }
}
