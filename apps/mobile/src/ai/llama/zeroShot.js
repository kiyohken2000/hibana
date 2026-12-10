// bge-m3-zeroshot（NLI の cross-encoder）でのゼロショット分類。文章は作らない。
// FeedOwn（kiyohken2000/feedown、MIT）の apps/mobile/src/ai/llama/classifiers.js から、rerank の部分を持ってきたもの。
//
// 文（premise）と仮説（hypothesis、例:「この見出しは政治の話だ」）を 1 組ずつ読み、当てはまる確率を出す。

// 読み込みの設定。cross-encoder は premise と hypothesis を 1 回のバッチで読む
export const RERANK_LOAD_OPTIONS = {
  n_ctx: 2048,
  n_batch: 2048,
  n_ubatch: 2048,
  embedding: true,
  pooling_type: 'rank',
}

// decide() のモデルは状態を 1 回のバッチで読むので、n_batch に収まる必要がある
export const DECIDE_LOAD_OPTIONS = { n_ctx: 4096, n_batch: 4096, n_ubatch: 4096 }

export const loadOptionsFor = (model) => {
  if (model?.runtime === 'rerank') return RERANK_LOAD_OPTIONS
  if (model?.runtime === 'decide') return DECIDE_LOAD_OPTIONS
  return undefined
}

// ctx.rerank() はネイティブで落ちる（Ember）。parallel のほうは落ちない。読み込みのあとに 1 回呼ぶ。
export async function prepareZeroShot(ctx) {
  await ctx.parallel.enable({ n_parallel: 1, n_batch: RERANK_LOAD_OPTIONS.n_batch })
}

// rerank は NLI の 2 つの logit のうち最初のものだけを返す。
// Ember が、sigmoid がデスクトップの softmax（両方の logit）に合うよう倍率（2.2）を合わせた。
const LOGIT_SCALE = 2.2
// llama.rn は失敗した rerank を -1e6 で返す
const MIN_VALID_LOGIT = -1e5
// XLM-R のトークナイザーが特別なトークンとして読んでしまう文字列
const SPECIAL_TOKENS = /<\/?s>|<pad>|<unk>|<mask>/gi

const clean = (text) => text.replace(SPECIAL_TOKENS, ' ')

export function logitToProbability(logit) {
  if (!Number.isFinite(logit) || logit <= MIN_VALID_LOGIT) return NaN
  return 1 / (1 + Math.exp(-LOGIT_SCALE * logit))
}

// premise が各 hypothesis に当てはまる確率。hypotheses: { キー: 仮説の文 }
export async function entailment(ctx, premise, hypotheses) {
  const keys = Object.keys(hypotheses)
  const { promise } = await ctx.parallel.rerank(
    clean(premise),
    keys.map((k) => clean(hypotheses[k])),
  )
  const results = await promise
  const out = {}
  results.forEach((r) => {
    out[keys[r.index]] = logitToProbability(r.score)
  })
  return out
}

// decide() と同じ形の答えにする（画面の作りを共通にするため）
export async function zeroShotAnswer(ctx, text, { mode, hypothesis, hypotheses }) {
  if (mode === 'yesno') {
    const p = await entailment(ctx, text, { yes: hypothesis })
    return { type: 'noul', noul: p.yes }
  }
  const p = await entailment(ctx, text, hypotheses)
  const sum = Object.values(p).reduce((s, v) => s + (Number.isFinite(v) ? v : 0), 0)
  const probabilities = Object.fromEntries(
    Object.entries(p).map(([k, v]) => [k, sum > 0 && Number.isFinite(v) ? v / sum : 0]),
  )
  const choice = Object.keys(probabilities).sort((a, b) => probabilities[b] - probabilities[a])[0]
  return { type: 'choice', choice, probabilities }
}
