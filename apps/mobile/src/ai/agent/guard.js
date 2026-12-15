// 道具の呼び出しの守り。Hermes Agent の tool_guardrails と OpenClaw の loop detection /
// tool-result context guard を、手元の小さいモデル向けに絞ったもの。
//
// - 同じ道具を同じ引数でもう一度呼んだら、結果はもう上にあるので実行しない（道具はどれも読むだけ）
// - 同じ呼び出しが 3 回目なら「やり方を変えるか、答えるか」と伝える
// - 同じ呼び出しが失敗したら 1 回だけやり直させ、3 回目は実行しない
// - 1 つの道具が引数を変えても続けて失敗したら、道具ごとの立て直し方を伝える
// - 引数が違っても、前と一字一句同じ長い結果なら、中身を繰り返さずに「上と同じ」とだけ返す
//   （Hermes Agent の identical result stub。同じ記事を別の題名で読み直したときに文脈を食わない）
// - 会話が文脈の長さを超えそうなら、古い道具の結果から切り詰める

// 時刻のように、呼ぶたびに答えが変わる道具は何度呼んでもよい
const REPEATABLE = new Set(['now'])

export const STEER_AT = 3
const FAILURE_HINT_AT = 3
// これより短い結果は、同じでもそのまま返す
const SAME_RESULT_MIN_CHARS = 512
const ARGS_PREVIEW_CHARS = 80

const CHANGE_COURSE =
  'Repeating it will not change the outcome. Change your approach (different arguments or a different tool) or answer the user with what you already have.'

const RECOVERY = {
  read_url:
    'If pages cannot be read, do not keep trying more URLs. Use wiki_search instead, or tell the user the page could not be read.',
  wiki_read: 'Use an exact title from wiki_search results. If none fits, try wiki_search with other words.',
  wiki_search: 'Try shorter or different search words, such as just the name of the thing.',
  weather: 'Use a bigger city name nearby, or answer without the weather.',
  calculator: 'Write only numbers and + - * / ^ ( ).',
}

// キーの順番に左右されない引数の文字列
export const canonical = (v) =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? `{${Object.keys(v)
        .sort()
        .map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`)
        .join(',')}}`
    : JSON.stringify(typeof v === 'string' ? v.trim() : v ?? null)

export function createGuard() {
  // signature → { count, text, error }
  const seen = new Map()
  // 道具 → 失敗した引数の集まり
  const failures = new Map()
  // 結果の本文 → それを返した呼び出しの説明
  const results = new Map()
  let lastSig = null
  let streak = 0

  const signature = (name, args) => `${name}:${canonical(args ?? {})}`

  return {
    // 実行する前に聞く。{ run: false, content, kind } のときは実行せずに content をモデルに返す
    before(name, args) {
      const sig = signature(name, args)
      streak = sig === lastSig ? streak + 1 : 1
      lastSig = sig
      const prev = seen.get(sig)
      if (!prev || REPEATABLE.has(name)) return { run: true }
      prev.count += 1
      if (prev.error) {
        // 失敗したものは 1 回だけやり直してよい（通信がたまたま切れたときのため）
        if (prev.count <= 2) return { run: true }
        return {
          run: false,
          kind: 'failed',
          content: `Not run again: this is attempt ${prev.count} of the exact same ${name} call, and every run failed the same way. ${CHANGE_COURSE}`,
        }
      }
      return {
        run: false,
        kind: 'same',
        content:
          prev.count >= STEER_AT || streak >= STEER_AT
            ? `Not run again: this is attempt ${prev.count} of the exact same ${name} call, and its result is already above. ${CHANGE_COURSE}`
            : `Not run again: you already called ${name} with these arguments. Its result is above. Use it, or try something else.`,
      }
    },

    // 実行したあとに結果を渡す。モデルに渡す文（注意を足したもの）を返す
    after(name, args, result) {
      const sig = signature(name, args)
      const prev = seen.get(sig)
      seen.set(sig, { count: prev?.count ?? 1, text: result.text, error: !!result.error })
      let content = result.text
      let hint = false
      let same = false
      if (!result.error && String(result.text ?? '').length >= SAME_RESULT_MIN_CHARS) {
        const earlier = results.get(result.text)
        if (earlier && earlier.sig !== sig) {
          same = true
          content = `Same result as your earlier call ${earlier.label}. It is above; use it instead of calling again.`
        } else if (!earlier) {
          results.set(result.text, {
            sig,
            label: `${name}(${canonical(args ?? {}).slice(0, ARGS_PREVIEW_CHARS)})`,
          })
        }
      }
      if (result.error) {
        const set = failures.get(name) ?? new Set()
        set.add(sig)
        failures.set(name, set)
        if (set.size >= FAILURE_HINT_AT) {
          hint = true
          content = `${content}\n\nNote: ${name} has failed ${set.size} times. ${RECOVERY[name] ?? CHANGE_COURSE}`
        }
      } else {
        failures.delete(name)
      }
      return { content, hint, same }
    },
  }
}

// ---- 文脈の長さ ----

// 日本語はおよそ 1 文字 1 トークン、英語はおよそ 4 文字 1 トークンと見積もる（少し多めに）
export function estimateTokens(text) {
  const s = String(text ?? '')
  let ascii = 0
  for (let i = 0; i < s.length; i += 1) if (s.charCodeAt(i) < 128) ascii += 1
  return Math.ceil(ascii / 3.5 + (s.length - ascii) * 1.1)
}

const messageTokens = (m) =>
  estimateTokens(m.content) + estimateTokens(JSON.stringify(m.tool_calls ?? '')) + 8

// 文脈をどれだけ使ったかを、llama.rn の実測（生成後の合計 cache_n）で数える。
// 見積もりは多めに出るので、見積もるのはまだ読ませていない新しいメッセージの分だけにする。
// 実測がないとき（最初の周など）は、全部を見積もる
export function createMeter(limit, baseTokens) {
  let measured = null
  let seen = 0
  // 見積もりに対する実際の割合。実測から覚える（少し多めに見る）
  let scale = 1
  let learned = false
  // 直前の返事（assistant）は実測に入っているので数えない
  const fresh = (messages) =>
    messages.slice(seen).filter((m) => m.role !== 'assistant').reduce((n, m) => n + messageTokens(m), 0)
  const used = (messages) =>
    measured == null
      ? baseTokens + messages.reduce((n, m) => n + messageTokens(m), 0)
      : measured + fresh(messages) * scale
  return {
    // 生成が終わったら、読ませた messages と timings を渡す
    record(messages, timings) {
      const total = timings?.cache_n
      if (!(total > 0)) {
        measured = null
        return
      }
      const guess = measured == null ? 0 : fresh(messages)
      const read = timings.prompt_n ?? 0
      // 使い回しが効かず全部読み直した周は、割合の手がかりにしない
      if (guess >= 200 && read > 0 && read <= guess * 1.2) {
        const ratio = Math.min(1, Math.max(0.5, (read / guess) * 1.05))
        scale = learned ? Math.max(scale, ratio) : ratio
        learned = true
      }
      measured = total
      seen = messages.length
    },
    // 会話を書き換えたら、次の実測までは見積もりに戻す
    reset() {
      measured = null
      seen = 0
    },
    room: (messages) => limit - used(messages),
    tokens: (text) => estimateTokens(text) * scale,
  }
}

const MIN_KEEP_CHARS = 200
const NO_ROOM = 'There is no room left to read more. Answer now from the results above.'

// 新しい道具の結果を、会話に入れる前に残り（room トークン）に収める。
// 前のメッセージを書き換えると先頭の使い回しが切れるので、短くするのは新しいほうだけ
export function fitResult(text, room, tokens, endMarker) {
  const s = String(text ?? '')
  const need = tokens(s)
  if (need <= room) return { text: s, cut: false }
  const keep = Math.floor((s.length * Math.max(0, room - 40)) / need)
  if (keep < MIN_KEEP_CHARS) return { text: NO_ROOM, cut: true, dropped: true }
  const head = s.slice(0, keep)
  // ウェブの文の区切りは閉じておく（中の文が指示に見えないように）
  const end = endMarker && s.includes(endMarker) && !head.includes(endMarker) ? `\n${endMarker}` : ''
  return { text: `${head}${end}\n[${s.length - keep} characters omitted to fit the context window]`, cut: true }
}

// 予算を超えるなら、古い道具の結果から短くする。いちばん新しい結果は最後まで残す。
// OpenClaw の tool-result context guard と同じく、削ったことを本文に書いておく
export function fitToContext(messages, budgetTokens) {
  const total = () => messages.reduce((n, m) => n + messageTokens(m), 0)
  let over = total() - budgetTokens
  if (over <= 0) return { messages, trimmed: 0 }
  const out = messages.map((m) => ({ ...m }))
  const tools = out
    .map((m, i) => (m.role === 'tool' ? i : -1))
    .filter((i) => i >= 0)
  let trimmed = 0
  // 古いものから。最後の 1 つは、ほかを削っても足りないときだけ削る
  const order = [...tools.slice(0, -1), ...tools.slice(-1)]
  for (const i of order) {
    if (over <= 0) break
    const text = String(out[i].content ?? '')
    if (text.length <= MIN_KEEP_CHARS) continue
    const perChar = estimateTokens(text) / text.length
    const cut = Math.min(text.length - MIN_KEEP_CHARS, Math.ceil(over / perChar) + 40)
    const keep = text.length - cut
    out[i].content = `${text.slice(0, keep)}\n[${cut} characters omitted to fit the context window]`
    over -= Math.floor(cut * perChar) - 20
    trimmed += 1
  }
  return { messages: out, trimmed }
}
