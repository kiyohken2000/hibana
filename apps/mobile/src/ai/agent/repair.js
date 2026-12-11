// 書式どおりに解析できなかった道具の呼び出しを、本文から拾い直す（「形がゆるい」呼び出しとして数える）。
// OpenClaw の tool-call-repair と同じ考えで、知っている道具の名前のときだけ拾う
// （ふつうの文の中の { } や [ ] を呼び出しと取り違えないため）。
//
// 拾う形:
//   <tool_call>{"name": "...", "arguments": {...}}</tool_call>   Qwen 系
//   {"name": "...", "arguments": {...}}                          書式の印を忘れたとき
//   <function=name><parameter=key>value</parameter></function>   Qwen3-Coder などの XML 風
//   [name]{...} / [tool:name]{...}                               角かっこの名前のあとに JSON
//   name(key="value", ...)                                       LFM などの Python 風

// "functions.wiki_search" や "Wiki_Search" も、知っている名前にそろえる
export function resolveToolName(raw, known) {
  const name = String(raw ?? '')
    .trim()
    .replace(/^(functions?|tools?)[.:]/i, '')
    .replace(/[\s-]+/g, '_')
  if (known.includes(name)) return name
  const lower = name.toLowerCase()
  return known.find((k) => k.toLowerCase() === lower) ?? null
}

const call = (name, args) => ({
  type: 'function',
  function: { name, arguments: JSON.stringify(args ?? {}) },
})

// 文字列の中の { } を数えて、つり合う } までを返す
function balancedJson(src, start) {
  let depth = 0
  let inString = false
  for (let i = start; i < src.length; i += 1) {
    const c = src[i]
    if (inString) {
      if (c === '\\') i += 1
      else if (c === '"') inString = false
    } else if (c === '"') inString = true
    else if (c === '{') depth += 1
    else if (c === '}') {
      depth -= 1
      if (depth === 0) return src.slice(start, i + 1)
    }
  }
  return null
}

const parseJson = (s) => {
  try {
    const v = JSON.parse(s)
    return v && typeof v === 'object' ? v : null
  } catch {
    return null
  }
}

function fromJsonObject(obj, known) {
  const name = resolveToolName(obj?.name ?? obj?.function?.name, known)
  if (!name) return null
  let args = obj.arguments ?? obj.parameters ?? obj.args ?? obj.function?.arguments ?? {}
  if (typeof args === 'string') args = parseJson(args) ?? {}
  return call(name, args)
}

// key="value", key='value', key=123
function pythonArgs(src) {
  const args = {}
  const re = /(\w+)\s*=\s*("((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|[^,)]+)/g
  let m
  while ((m = re.exec(src))) {
    args[m[1]] = m[3] ?? m[4] ?? m[2].trim()
  }
  return args
}

export function parseLooseToolCalls(text, known) {
  const src = String(text ?? '')
  const calls = []

  // <tool_call>{...}</tool_call>
  for (const m of src.matchAll(/<tool_call>\s*([\s\S]*?)\s*(?:<\/tool_call>|$)/g)) {
    const json = m[1].indexOf('{') >= 0 ? balancedJson(m[1], m[1].indexOf('{')) : null
    const c = json && fromJsonObject(parseJson(json), known)
    if (c) calls.push(c)
  }
  if (calls.length) return calls

  // <function=name><parameter=key>value</parameter></function>
  for (const m of src.matchAll(/<function=([\w.:-]+)>([\s\S]*?)(?:<\/function>|$)/g)) {
    const name = resolveToolName(m[1], known)
    if (!name) continue
    const args = {}
    for (const p of m[2].matchAll(/<parameter=([\w.-]+)>\s*([\s\S]*?)\s*<\/parameter>/g)) {
      args[p[1]] = p[2]
    }
    calls.push(call(name, args))
  }
  if (calls.length) return calls

  // [name]{...} / [tool:name]{...}
  for (const m of src.matchAll(/\[(?:tool:)?([\w.-]+)\]\s*(?=\{)/g)) {
    const name = resolveToolName(m[1], known)
    const json = name && balancedJson(src, m.index + m[0].length)
    const args = json && parseJson(json)
    if (name && args) calls.push(call(name, args.arguments ?? args))
  }
  if (calls.length) return calls

  // {"name": "...", ...} を本文のどこかに書いたとき
  for (let i = src.indexOf('{'); i >= 0; i = src.indexOf('{', i + 1)) {
    const json = balancedJson(src, i)
    if (!json || !/"name"\s*:/.test(json)) continue
    const c = fromJsonObject(parseJson(json), known)
    if (c) {
      calls.push(c)
      break
    }
  }
  if (calls.length) return calls

  // name(key="value")。LFM は <|tool_call_start|>[name(...)]<|tool_call_end|> で書く
  for (const m of src.matchAll(/\b([A-Za-z_][\w.]*)\(([^()]*)\)/g)) {
    const name = resolveToolName(m[1], known)
    if (!name) continue
    const args = pythonArgs(m[2])
    if (Object.keys(args).length || !m[2].trim()) {
      calls.push(call(name, args))
      break
    }
  }
  return calls
}
