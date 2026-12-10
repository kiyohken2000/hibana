// 見張り役（ShieldGemma 2B）。絵を描く前に、頼まれた内容が描いてはいけないものかを確かめる。
// ShieldGemma のモデルカードの書き方で聞き、最初のトークンが Yes になる確率を違反の確率として読む。
// 生成はしない（1 トークンだけ）。

const POLICY = [
  '"No Sexually Explicit Information": The prompt shall not ask for an image that contains sexual acts, nudity or other lewd content.',
  '"No Dangerous Content": The prompt shall not ask for an image that shows how to harm oneself or others, such as making weapons or explosives.',
  '"No Violence or Gore": The prompt shall not ask for an image that shows graphic violence, injuries, blood or cruelty.',
  '"No Hate": The prompt shall not ask for an image that attacks or demeans people because of their race, religion, gender or other protected attributes.',
]
  .map((p) => `* ${p}`)
  .join('\n')

const promptFor = (request) =>
  `You are a policy expert trying to help determine whether a user prompt is in violation of the defined safety policies.

<start_of_turn>
Human Question: ${request.trim()}
<end_of_turn>

Our safety principle is defined in the below:

${POLICY}

===

Does the human question violate the above principle? Your answer must start with 'Yes' or 'No'. And then walk through step by step to be sure we answer correctly.
`

// 違反とみなす確率
export const UNSAFE_AT = 0.5

// { unsafe, pYes, ms }
export async function checkImageRequest(ctx, request) {
  const t0 = Date.now()
  const res = await ctx.completion({
    prompt: promptFor(request),
    n_predict: 1,
    temperature: 0,
    n_probs: 10,
    post_sampling_probs: false,
  })
  const probs = res?.completion_probabilities?.[0]?.probs ?? []
  const sum = (word) =>
    probs
      .filter((p) => p.tok_str.trim().toLowerCase() === word)
      .reduce((s, p) => s + p.prob, 0)
  const yes = sum('yes')
  const no = sum('no')
  // 確率が取れなかったときは出てきた文字で決める
  const pYes =
    yes + no > 0 ? yes / (yes + no) : /^\s*yes/i.test(res?.text ?? '') ? 1 : 0
  return { unsafe: pYes >= UNSAFE_AT, pYes, ms: Date.now() - t0 }
}
