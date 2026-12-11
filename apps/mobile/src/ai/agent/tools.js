// 「調べもの」のエージェントが使う道具。
// - wiki_search、wiki_read は Wikipedia に問い合わせる（ここだけ端末の外に出る）
// - weather は MET Norway、nearby は Wikipedia に座標を送る（位置は設定画面で許可したときだけ使う）
// - calculator、now は端末の中だけで動く
//
// TOOLS は llama.rn にそのまま渡す（OpenAI と同じ形）。runTool が実際に動かす。

import * as Application from 'expo-application'
import { findPlace, getHere, getWeather, nearbyPlaces, weatherText } from '../place'

const READ_CHARS = 1500

// Wikimedia はアプリ名と連絡先（ここではリポジトリの URL）の入った User-Agent を求めている。
// 付けないと読み込みを断られることがある。
// https://foundation.wikimedia.org/wiki/Policy:Wikimedia_Foundation_User-Agent_Policy
const USER_AGENT = `Hibana/${Application.nativeApplicationVersion ?? '1.0'} (https://github.com/kiyohken2000/hibana)`
const SNIPPET_CHARS = 80

const stripHtml = (s) =>
  String(s ?? '')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#0?39;/g, "'")

async function wikiApi(lang, params) {
  const query = Object.entries({ format: 'json', formatversion: '2', ...params })
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&')
  const res = await fetch(`https://${lang}.wikipedia.org/w/api.php?${query}`, {
    headers: { 'User-Agent': USER_AGENT, 'Api-User-Agent': USER_AGENT },
  })
  if (!res.ok) throw new Error(`Wikipedia ${res.status}`)
  return res.json()
}

async function wikiSearch({ query }, { lang }) {
  const data = await wikiApi(lang, {
    action: 'query',
    list: 'search',
    srsearch: query,
    srlimit: '5',
  })
  const hits = data?.query?.search ?? []
  if (!hits.length) return { text: 'No results.', sources: [] }
  return {
    text: hits
      .map(
        (h, i) =>
          `${i + 1}. ${h.title}: ${stripHtml(h.snippet).slice(0, SNIPPET_CHARS)}`,
      )
      .join('\n'),
    sources: [],
  }
}

async function wikiRead({ title }, { lang }) {
  const data = await wikiApi(lang, {
    action: 'query',
    prop: 'extracts',
    explaintext: '1',
    redirects: '1',
    titles: title,
  })
  const page = data?.query?.pages?.[0]
  if (!page || page.missing || !page.extract) {
    return { text: `No article titled "${title}". Try wiki_search first.`, sources: [] }
  }
  const text = page.extract
    .replace(/\n{2,}/g, '\n')
    .replace(/^=+ .* =+$/gm, '')
    .trim()
    .slice(0, READ_CHARS)
  return {
    text: `# ${page.title}\n${text}`,
    sources: [
      {
        title: page.title,
        url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(page.title)}`,
      },
    ],
  }
}

// eval を使わない四則演算（+ - * / ^ と括弧、小数）
export function calculate(expression) {
  const src = String(expression)
    .replace(/[×＊]/g, '*')
    .replace(/[÷／]/g, '/')
    .replace(/[－−]/g, '-')
    .replace(/＋/g, '+')
    .replace(/[（]/g, '(')
    .replace(/[）]/g, ')')
    .replace(/,/g, '')
    .replace(/[０-９．]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
  let i = 0
  const peek = () => {
    while (src[i] === ' ') i += 1
    return src[i]
  }
  const number = () => {
    const m = src.slice(i).match(/^\d+(\.\d+)?/)
    if (!m) throw new Error(`Unexpected "${src[i] ?? 'end'}"`)
    i += m[0].length
    return parseFloat(m[0])
  }
  const factor = () => {
    const c = peek()
    if (c === '-') {
      i += 1
      return -factor()
    }
    if (c === '(') {
      i += 1
      const v = expr()
      if (peek() !== ')') throw new Error('Missing )')
      i += 1
      return v
    }
    return number()
  }
  const power = () => {
    const base = factor()
    if (peek() === '^') {
      i += 1
      return base ** power()
    }
    return base
  }
  const term = () => {
    let v = power()
    for (let c = peek(); c === '*' || c === '/'; c = peek()) {
      i += 1
      v = c === '*' ? v * power() : v / power()
    }
    return v
  }
  function expr() {
    let v = term()
    for (let c = peek(); c === '+' || c === '-'; c = peek()) {
      i += 1
      v = c === '+' ? v + term() : v - term()
    }
    return v
  }
  const value = expr()
  if (peek() !== undefined) throw new Error(`Unexpected "${src[i]}"`)
  if (!Number.isFinite(value)) throw new Error('Not a finite number')
  return Math.round(value * 1e10) / 1e10
}

function now(_, { lang }) {
  const d = new Date()
  const local = d.toLocaleString(lang === 'ja' ? 'ja-JP' : 'en-US', {
    dateStyle: 'full',
    timeStyle: 'short',
  })
  return { text: `${local} (year ${d.getFullYear()})`, sources: [] }
}

const NO_LOCATION =
  'The current place is unknown because location is not allowed. Ask the user to name a place.'

async function hereOrNull(lang) {
  try {
    return await getHere({ lang })
  } catch {
    return null
  }
}

// place があればその地名の天気、なければ現在地の天気
async function weather({ place }, { lang }) {
  let where
  if (place && String(place).trim()) {
    where = await findPlace(String(place).trim(), { lang })
    if (!where) return { text: `No place found for "${place}".`, sources: [] }
  } else {
    where = await hereOrNull(lang)
    if (!where) return { text: NO_LOCATION, sources: [] }
  }
  const w = await getWeather(where, { lang })
  return {
    text: weatherText(w, where.area),
    sources: [{ title: `MET Norway (${where.area ?? place ?? ''})`, url: 'https://www.met.no/en' }],
  }
}

async function nearby(_, { lang }) {
  const here = await hereOrNull(lang)
  if (!here) return { text: NO_LOCATION, sources: [] }
  const list = await nearbyPlaces(here, { lang })
  if (!list.length) return { text: 'No Wikipedia articles within 1 km.', sources: [] }
  return {
    text: [
      here.area ? `Around ${here.area}:` : 'Nearby:',
      ...list.map((p, i) => `${i + 1}. ${p.title} (${p.meters} m)`),
    ].join('\n'),
    sources: [],
  }
}

export const TOOL_DEFS = {
  wiki_search: {
    network: true,
    required: ['query'],
    run: wikiSearch,
    spec: {
      description: 'Search Wikipedia. Returns article titles with a short snippet.',
      parameters: {
        type: 'object',
        properties: { query: { type: 'string', description: 'Search words' } },
        required: ['query'],
      },
    },
  },
  wiki_read: {
    network: true,
    required: ['title'],
    run: wikiRead,
    spec: {
      description:
        'Read the beginning of a Wikipedia article. Use an exact title from wiki_search.',
      parameters: {
        type: 'object',
        properties: { title: { type: 'string', description: 'Article title' } },
        required: ['title'],
      },
    },
  },
  weather: {
    network: true,
    required: [],
    run: weather,
    spec: {
      description:
        'Get the current weather and the forecast for today and tomorrow. Without place, uses where the user is now.',
      parameters: {
        type: 'object',
        properties: {
          place: { type: 'string', description: 'A city or place name. Leave out for here.' },
        },
      },
    },
  },
  nearby: {
    network: true,
    required: [],
    run: nearby,
    spec: {
      description: 'List Wikipedia articles about places within 1 km of the user, with distances.',
      parameters: { type: 'object', properties: {} },
    },
  },
  calculator: {
    network: false,
    required: ['expression'],
    run: ({ expression }) => ({ text: String(calculate(expression)), sources: [] }),
    spec: {
      description: 'Calculate arithmetic. Supports + - * / ^ and parentheses.',
      parameters: {
        type: 'object',
        properties: {
          expression: { type: 'string', description: 'For example (634-333)/2' },
        },
        required: ['expression'],
      },
    },
  },
  now: {
    network: false,
    required: [],
    run: now,
    spec: {
      description: "Get today's date and the current time on this phone.",
      parameters: { type: 'object', properties: {} },
    },
  },
}

export const TOOLS = Object.entries(TOOL_DEFS).map(([name, d]) => ({
  type: 'function',
  function: { name, ...d.spec },
}))

export const isNetworkTool = (name) => !!TOOL_DEFS[name]?.network

// { text, sources, error }。失敗してもモデルに読ませる文を返す（次の手を考えさせる）
export async function runTool(name, args, ctx) {
  const def = TOOL_DEFS[name]
  if (!def) return { text: `Unknown tool "${name}".`, sources: [], error: true }
  try {
    return await def.run(args ?? {}, ctx)
  } catch (e) {
    return { text: `Error: ${e?.message ?? e}`, sources: [], error: true }
  }
}
