// モデルの返事の見張り。Hermes Agent の空応答の立て直し（turn_empty_response）、
// 「やります」だけで止まる返事への一押し（intent ack continuation）、繰り返しの検知（repetition_guard）から。

// 道具を使ったのに空の答えを返したとき
export const EMPTY_NUDGE =
  'You just used tools but returned an empty response. Read the tool results above and give the final answer now.'

// 何も言わずに終わったとき（道具もまだ使っていない）
export const EMPTY_START_NUDGE =
  'Your reply was empty. Call a tool to look this up, or answer the question.'

// 「調べます」と言っただけで道具を呼ばなかったとき
export const ACK_NUDGE =
  'You said what you will do but did not call a tool. Do not describe the plan: make the tool call now.'

// 手順書があるのに、道具を 1 回も使わずに記憶だけで答えたとき（「村上春樹の代表作」に別の作家の本を挙げた）
export const memoryNudge = (tool) =>
  `Do not answer from memory. Call ${tool} first, then answer from its result.`

// 「リンクをたどって」と頼まれたとき、最初のページの結果のあとに足す。
// 2B 前後のモデルは、開かないまま「リンク先によると」と答えがち（5 回中 3 回）
export const followNote = ({ label, url }) =>
  `[Next step: the user wants the page behind the link "${label}". You have not opened it yet. Call read_url with ${url}]`

// それでも開かずに答えたとき
export const followNudge = ({ label, url }) =>
  `You have not opened the link "${label}" yet. Do not answer from the first page. Call read_url with ${url} now.`

// 渡されたページに答えがなさそうなとき（excerpt.js の topicLink）、ページの結果のあとに足す
export const elsewhereNote = ({ label, url }) =>
  `[This page does not seem to give the answer. The page "${label}" is more likely to have it. Call read_url with ${url} before you answer.]`

// elsewhereNote を無視して答えたとき（作り話のことがある）と、「載っていない」と答えたとき、
// まだ開いていない関係のあるリンクを 1 回だけ促す
export const elsewhereNudge = ({ label, url }) =>
  `The first page does not say it, but the page "${label}" may. Call read_url with ${url} now, then answer.`

const NOT_FOUND =
  /(記載|記述|言及|情報|説明|答え|明記)(が|は|も)?(されて|見つか|あり|ござい)?(い)?(ません|ない|なかっ|おりません)|載って(い)?(ません|ない|おりません)|書かれて(い)?(ません|ない|おりません)|見つかりません|答えは?[^。]{0,6}出て(き|い)?(ません|ない|こない)|(分|わ)かりません|見つけられません|(does not|doesn't|do not|don't|did not) (say|mention|state|contain|include|provide|give)|not (mentioned|stated|found|provided|specified)|no information/i

// 「ページに載っていない」という答えか
export const saysNotFound = (text) => NOT_FOUND.test(String(text ?? ''))

// 道具の呼び出しが残り 1 回のとき、いちばん新しい道具の結果のあとに足す
export const LAST_CALL_NOTE =
  '[Note: you can make at most one more tool call. After that you must answer with what you have.]'

const ACK = new RegExp(
  [
    '(調べ|検索し|確認し|読み|読んで|見て|開い|計算し|探し|当たっ)(ます|てみます|てきます|てみましょう|ましょう)',
    'お待ちください',
    '少々お待ち',
    "\\b(let me|i'll|i will|i am going to|i'm going to)\\s+(first\\s+)?(check|look|search|find|read|open|calculate|use|call|fetch|browse)",
    '\\bone moment\\b',
  ].join('|'),
  'i',
)

// 短くて、これからやることを言っているだけの返事か（問いかけは除く）
export function looksLikeAck(text) {
  const s = String(text ?? '').trim()
  if (!s || s.length > 200) return false
  if (/[?？]\s*$/.test(s)) return false
  return ACK.test(s)
}

// ---- 繰り返し ----

const MIN_LENGTH = 200
const WINDOW = 24
const MIN_REPEATS = 4
const DOMINANCE = 0.4

// 同じ文の繰り返しが答えの大部分を占めていたら、最初の 1 回分を残して切る。
// { text, cut }。cut は切ったかどうか
export function cutRepetition(text) {
  const s = String(text ?? '')
  const n = s.length
  if (n < MIN_LENGTH) return { text: s, cut: false }
  const positions = new Map()
  let best = null
  for (let i = 0; i + WINDOW <= n; i += 1) {
    const key = s.slice(i, i + WINDOW)
    if (!key.trim()) continue
    const list = positions.get(key)
    if (!list) {
      positions.set(key, [i])
      continue
    }
    list.push(i)
    if (list.length >= MIN_REPEATS && (!best || list.length > best.length)) best = list
  }
  if (!best) return { text: s, cut: false }
  const span = best[best.length - 1] + WINDOW - best[0]
  if (span < n * DOMINANCE) return { text: s, cut: false }
  // 2 回目が始まる所で切る。文の途中なら、1 回分の長さの中で次の文の終わりまで延ばす
  const period = best[1] - best[0]
  let end = best[1]
  const rest = s.slice(end, end + period).search(/[。．.!！?？\n]/)
  if (rest >= 0) end += rest + 1
  return { text: `${s.slice(0, end).trimEnd()}…`, cut: true }
}
