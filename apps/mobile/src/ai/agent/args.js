// 道具の引数の直し。小さいモデルは引数の JSON や名前をよく崩すので、意味がはっきりしているものだけ直す。
//
// - JSON の読み直し: OpenClaw の attempt.tool-call-argument-repair（前後の余計な文字、全角や飾りの
//   引用符、最後の余計なカンマ）
// - 型と名前の直し: Hermes Agent の tools/arg_coercion（数を文字に、1 つだけの配列をその中身に）
// - 足りない引数: Hermes Agent の tools/arg_validation（実行せずに、どの引数が要るかを伝える）

const SMART_QUOTES = /[“”„‟＂]/g

// start の { から、対になる } までを取り出す（文字列の中の括弧は数えない）
function balancedObject(s, start) {
  let depth = 0
  let inString = false
  for (let i = start; i < s.length; i += 1) {
    const c = s[i]
    if (inString) {
      if (c === '\\') i += 1
      else if (c === '"') inString = false
    } else if (c === '"') inString = true
    else if (c === '{') depth += 1
    else if (c === '}') {
      depth -= 1
      if (depth === 0) return s.slice(start, i + 1)
    }
  }
  return null
}

const isObject = (v) => v && typeof v === 'object' && !Array.isArray(v)

// 解析できなければ null
export function parseArgsLoose(raw) {
  if (isObject(raw)) return raw
  const s = String(raw ?? '').trim()
  if (!s) return {}
  const fixQuotes = (t) => t.replace(SMART_QUOTES, '"')
  const quoted = fixQuotes(s)
  // "query": "x" のように括弧を書き忘れたもの
  const candidates = quoted.includes('{') || !quoted.includes(':') ? [s] : [s, `{${quoted}}`]
  const start = quoted.indexOf('{')
  if (start >= 0) {
    const body = balancedObject(quoted, start)
    if (body) candidates.push(body)
  }
  for (const c of [...candidates]) {
    const t = fixQuotes(c).replace(/,\s*([}\]])/g, '$1')
    candidates.push(t)
    // {'query': 'x'} のような一重引用符だけの書き方
    if (!t.includes('"')) candidates.push(t.replace(/'/g, '"'))
  }
  for (const c of candidates) {
    try {
      const v = JSON.parse(c)
      if (isObject(v)) return v
    } catch {
      // 次の候補へ
    }
  }
  return null
}

// 小さいモデルがよく使う、別の名前
const ALIASES = {
  query: ['q', 'search', 'keyword', 'keywords', 'term', 'text', 'search_query'],
  title: ['page', 'article', 'name', 'page_title', 'query'],
  url: ['link', 'href', 'page_url', 'address', 'uri'],
  expression: ['expr', 'formula', 'math', 'calculation', 'input', 'equation'],
  place: ['city', 'location', 'area', 'query'],
}

// 引数を道具の決まりに合わせる。{ args, fixes }（fixes は直したことの短い説明）
export function coerceArgs(def, args) {
  const props = def?.spec?.parameters?.properties ?? {}
  const names = Object.keys(props)
  if (!names.length || !isObject(args)) return { args: args ?? {}, fixes: [] }
  const out = { ...args }
  const fixes = []
  for (const key of names) {
    if (out[key] != null && out[key] !== '') continue
    const alias = (ALIASES[key] ?? []).find((a) => out[a] != null && out[a] !== '' && !names.includes(a))
    if (alias) {
      out[key] = out[alias]
      delete out[alias]
      fixes.push(`${alias}→${key}`)
    }
  }
  // 引数が 1 つの道具に、知らない名前の値が 1 つだけ来たら、それを使う
  const required = def.required ?? []
  if (required.length === 1 && names.length === 1 && out[required[0]] == null) {
    const extra = Object.keys(out).filter((k) => !names.includes(k))
    if (extra.length === 1) {
      out[required[0]] = out[extra[0]]
      delete out[extra[0]]
      fixes.push(`${extra[0]}→${required[0]}`)
    }
  }
  for (const key of names) {
    const v = out[key]
    if (props[key]?.type !== 'string' || v == null) continue
    if (Array.isArray(v) && v.length >= 1 && v.every((x) => typeof x !== 'object')) {
      out[key] = String(v[0])
      fixes.push(`${key}[0]`)
    } else if (typeof v === 'number' || typeof v === 'boolean') {
      out[key] = String(v)
    } else if (typeof v === 'string' && v !== v.trim()) {
      out[key] = v.trim()
    }
  }
  return { args: out, fixes }
}

// 足りない必須の引数。足りていれば null、足りなければモデルに返す文
export function missingArgsMessage(name, def, args) {
  const props = def?.spec?.parameters?.properties ?? {}
  const missing = (def?.required ?? []).filter((k) => args?.[k] == null || String(args[k]).trim() === '')
  if (!missing.length) return null
  const want = missing
    .map((k) => `"${k}"${props[k]?.description ? ` (${props[k].description})` : ''}`)
    .join(', ')
  return `Not run: ${name} needs ${want}. Call ${name} again with ${missing.length > 1 ? 'those arguments' : 'that argument'}.`
}

// 知らない道具の名前を呼んだときの文。使える道具の名前を並べる
export const unknownToolMessage = (name, known) =>
  `Not run: there is no tool named "${name}". Available tools: ${known.join(', ')}.`
