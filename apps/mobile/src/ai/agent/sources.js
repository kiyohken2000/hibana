// ウェブ検索の代わりに、質問の種類ごとに使う無料の情報源（どれも鍵なしで使える）。
// - facts: Wikidata（CC0）。人口・高さ・面積・日付など、決まった項目の事実
// - currency: Frankfurter（欧州中央銀行の参照レート）。為替
// - dictionary: Wiktionary（CC BY-SA）。言葉の意味と読み
// - books: Open Library。本の題名・著者・初版の年
// - papers: arXiv。論文の題名・著者・要旨。3 秒に 1 回までという約束があるので間をあける
//
// どれも { text, sources } を返す。text はモデルが読む短い文。

import { getHere } from '../place'
import { fetchWith, toQuery } from './http'

export const NO_LOCATION =
  'The current place is unknown because location is not allowed. Ask the user to name a place.'

export async function hereOrNull(lang) {
  try {
    return await getHere({ lang })
  } catch {
    return null
  }
}

const groupDigits = (n) => {
  const [int, frac] = String(n).split('.')
  return int.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (frac ? `.${frac}` : '')
}

// ---- Wikidata ----

const WIKIDATA = 'https://www.wikidata.org/w/api.php'

// 見せる項目。左が Wikidata の番号、右がモデルに見せる名前
const FACT_PROPS = [
  ['P31', 'instance of'],
  ['P1082', 'population'],
  ['P2046', 'area'],
  ['P2048', 'height'],
  ['P2043', 'length'],
  ['P2049', 'width'],
  ['P2044', 'elevation'],
  ['P2067', 'mass'],
  ['P1128', 'employees'],
  ['P571', 'inception (founded, or construction started)'],
  ['P1619', 'opened (completed)'],
  ['P576', 'dissolved or demolished'],
  ['P577', 'publication date'],
  ['P569', 'born'],
  ['P570', 'died'],
  ['P19', 'place of birth'],
  ['P20', 'place of death'],
  ['P106', 'occupation'],
  ['P17', 'country'],
  ['P131', 'located in'],
  ['P36', 'capital'],
  ['P6', 'head of government'],
  ['P38', 'currency'],
  ['P37', 'official language'],
  ['P112', 'founded by'],
  ['P84', 'architect'],
  ['P50', 'author'],
  ['P57', 'director'],
  ['P175', 'performer'],
  ['P856', 'official website'],
]

// よく出る単位。これ以外は Wikidata のラベルを使う
const UNITS = {
  Q11573: 'm',
  Q828224: 'km',
  Q174728: 'cm',
  Q712226: 'km²',
  Q25343: 'm²',
  Q35852: 'ha',
  Q11570: 'kg',
  Q191118: 't',
  Q41803: 'g',
  Q3710: 'ft',
  Q253276: 'mi',
}

const MAX_VALUES = 3

const wikidataApi = (params) =>
  fetchWith(`${WIKIDATA}?${toQuery({ format: 'json', ...params })}`, { name: 'Wikidata' })

const isDisambiguation = (hit) => /曖昧さ回避|disambiguation|ウィキメディアの/i.test(hit?.description ?? '')

async function searchEntity(name, lang) {
  for (const language of lang === 'en' ? ['en'] : [lang, 'en']) {
    const data = await wikidataApi({
      action: 'wbsearchentities',
      search: name,
      language,
      uselang: lang,
      type: 'item',
      limit: '5',
    })
    const hit = (data?.search ?? []).find((h) => !isDisambiguation(h))
    if (hit) return hit
  }
  return null
}

const qualifierTime = (claim) => claim?.qualifiers?.P585?.[0]?.datavalue?.value?.time ?? ''

// 「推奨」の値があればそれ、なければ「非推奨」以外。時点（P585）があれば新しいものから
function pickClaims(claims) {
  const usable = (claims ?? []).filter((c) => c.rank !== 'deprecated' && c.mainsnak?.datavalue)
  const preferred = usable.filter((c) => c.rank === 'preferred')
  const list = preferred.length ? preferred : usable
  return [...list].sort((a, b) => qualifierTime(b).localeCompare(qualifierTime(a)))
}

function timeText(v) {
  const m = String(v?.time ?? '').match(/^([+-])(\d+)-(\d\d)-(\d\d)/)
  if (!m) return null
  const year = `${m[1] === '-' ? '-' : ''}${Number(m[2])}`
  if (v.precision >= 11) return `${year}-${m[3]}-${m[4]}`
  if (v.precision === 10) return `${year}-${m[3]}`
  if (v.precision === 9) return year
  if (v.precision === 8) return `${year}s`
  return year
}

const entityId = (url) => String(url ?? '').match(/Q\d+$/)?.[0] ?? null

// 値を文にする。項目（Q…）は名前に置き換えるので、ここでは印だけ付けておく
function valueOf(claim) {
  const dv = claim.mainsnak.datavalue
  switch (dv.type) {
    case 'quantity': {
      const amount = Number(dv.value.amount)
      const unit = entityId(dv.value.unit)
      return { amount, unit, when: qualifierTime(claim).slice(1, 5) }
    }
    case 'time':
      return { text: timeText(dv.value) }
    case 'wikibase-entityid':
      return { item: dv.value.id }
    case 'string':
      return { text: dv.value }
    case 'monolingualtext':
      return { text: dv.value.text }
    default:
      return null
  }
}

async function labelsFor(ids, lang) {
  if (!ids.length) return {}
  const out = {}
  for (let i = 0; i < ids.length; i += 50) {
    const data = await wikidataApi({
      action: 'wbgetentities',
      ids: ids.slice(i, i + 50).join('|'),
      props: 'labels',
      languages: lang === 'en' ? 'en' : `${lang}|en`,
    })
    for (const [id, e] of Object.entries(data?.entities ?? {})) {
      out[id] = e?.labels?.[lang]?.value ?? e?.labels?.en?.value ?? id
    }
  }
  return out
}

export async function facts({ name }, { lang = 'ja' } = {}) {
  const query = String(name ?? '').trim()
  if (!query) throw new Error('Give the name of a place, person or thing.')
  const hit = await searchEntity(query, lang)
  if (!hit) return { text: `No Wikidata item for "${query}". Try wiki_search.`, sources: [] }
  const data = await wikidataApi({ action: 'wbgetentities', ids: hit.id, props: 'claims' })
  const claims = data?.entities?.[hit.id]?.claims ?? {}
  const rows = []
  for (const [pid, label] of FACT_PROPS) {
    const values = pickClaims(claims[pid])
      .map(valueOf)
      .filter(Boolean)
      // 数は一番新しい 1 つだけ（人口の年ごとの値を並べない）
      .slice(0, claims[pid]?.[0]?.mainsnak?.datatype === 'quantity' || pid === 'P856' ? 1 : MAX_VALUES)
    if (values.length) rows.push([label, values])
  }
  const ids = new Set()
  for (const [, values] of rows) {
    for (const v of values) {
      if (v.item) ids.add(v.item)
      if (v.unit && v.unit !== '1' && !UNITS[v.unit]) ids.add(v.unit)
    }
  }
  const labels = await labelsFor([...ids], lang)
  const show = (v) => {
    if (v.item) return labels[v.item] ?? v.item
    if (v.amount !== undefined) {
      const unit = v.unit ? UNITS[v.unit] ?? labels[v.unit] ?? '' : ''
      return `${groupDigits(v.amount)}${unit ? ` ${unit}` : ''}${v.when ? ` (${v.when})` : ''}`
    }
    return v.text
  }
  const lines = rows.map(([label, values]) => `${label}: ${values.map(show).filter(Boolean).join(', ')}`)
  const title = hit.label ?? query
  return {
    text: [
      `# ${title}${hit.description ? ` (${hit.description})` : ''}`,
      lines.length ? lines.join('\n') : 'Wikidata has no basic facts for this item. Try wiki_read.',
    ].join('\n'),
    sources: [{ title: `${title} - Wikidata`, url: `https://www.wikidata.org/wiki/${hit.id}` }],
  }
}

// ---- 為替（Frankfurter） ----

// 名前から通貨コード。長い名前から先に見る（「豪ドル」を「ドル」より先に）
const CURRENCY_NAMES = [
  [/豪ドル|オーストラリアドル|australian dollars?|aud/i, 'AUD'],
  [/カナダドル|canadian dollars?|cad/i, 'CAD'],
  [/香港ドル|hong kong dollars?|hkd/i, 'HKD'],
  [/シンガポールドル|singapore dollars?|sgd/i, 'SGD'],
  [/ニュージーランドドル|nz dollars?|new zealand dollars?|nzd/i, 'NZD'],
  [/台湾ドル|twd/i, 'TWD'],
  [/米ドル|ドル|dollars?|usd|\$/i, 'USD'],
  [/日本円|円|yen|jpy|¥|￥/i, 'JPY'],
  [/ユーロ|euros?|eur|€/i, 'EUR'],
  [/ポンド|pounds?|gbp|£/i, 'GBP'],
  [/人民元|元|yuan|rmb|cny/i, 'CNY'],
  [/ウォン|won|krw/i, 'KRW'],
  [/スイスフラン|フラン|francs?|chf/i, 'CHF'],
  [/バーツ|baht|thb/i, 'THB'],
  [/ルピー|rupees?|inr/i, 'INR'],
  [/ルピア|rupiah|idr/i, 'IDR'],
  [/リンギット|ringgit|myr/i, 'MYR'],
  [/フィリピンペソ|philippine pesos?|php/i, 'PHP'],
  [/メキシコペソ|mexican pesos?|mxn/i, 'MXN'],
  [/レアル|reais|real|brl/i, 'BRL'],
  [/リラ|lira|try/i, 'TRY'],
]

export function currencyCode(s) {
  const t = String(s ?? '').trim()
  if (/^[A-Za-z]{3}$/.test(t)) return t.toUpperCase()
  return CURRENCY_NAMES.find(([re]) => re.test(t))?.[1] ?? null
}

// 「1万」「1,000」「100.5」を数に
export function amountOf(v) {
  if (typeof v === 'number') return v
  const s = String(v ?? '1')
    .replace(/[０-９．]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/,/g, '')
  const m = s.match(/(\d+(?:\.\d+)?)\s*(万|億|千)?/)
  if (!m) return 1
  const unit = { 千: 1e3, 万: 1e4, 億: 1e8 }[m[2]] ?? 1
  return parseFloat(m[1]) * unit
}

export async function currency({ amount, from, to }) {
  const base = currencyCode(from)
  const target = currencyCode(to)
  if (!base || !target) {
    throw new Error('Give currencies as three-letter codes, for example USD, JPY, EUR.')
  }
  const value = amountOf(amount)
  let data
  try {
    data = await fetchWith(
      `https://api.frankfurter.dev/v1/latest?${toQuery({ amount: value, from: base, to: target })}`,
      { name: 'Frankfurter' },
    )
  } catch (e) {
    if (e?.status === 404 || e?.status === 422) {
      throw new Error(`No exchange rate for ${base} to ${target}. Only major currencies are supported.`)
    }
    throw e
  }
  const result = data?.rates?.[target]
  if (result === undefined) throw new Error(`No exchange rate for ${base} to ${target}.`)
  const rate = result / value
  return {
    text: `${groupDigits(value)} ${base} = ${groupDigits(Math.round(result * 100) / 100)} ${target} (1 ${base} = ${Math.round(rate * 10000) / 10000} ${target}; European Central Bank reference rate for ${data.date}).`,
    sources: [{ title: `Frankfurter (ECB, ${data.date})`, url: 'https://frankfurter.dev/' }],
  }
}

// ---- 辞書（Wiktionary） ----

const DICT_CHARS = 1200
// 意味の役に立たない節は落とす
const DROP_SECTIONS = /発音|翻訳|脚注|参考|参照|外部リンク|Pronunciation|Anagrams|References|Translations|Further reading|See also|Descendants|Statistics/i

// 最初の言語の節だけ（ja なら日本語、en なら English）。中国語や朝鮮語の節までは渡さない
function compactWiktionary(extract) {
  const out = []
  let drop = false
  let languages = 0
  for (const line of String(extract).split('\n')) {
    const h = line.match(/^(=+)\s*(.*?)\s*=+$/)
    if (h && h[1].length <= 2 && (languages += 1) > 1) break
    if (h) {
      drop = DROP_SECTIONS.test(h[2])
      if (!drop) out.push(h[1].length <= 2 ? `## ${h[2]}` : `[${h[2]}]`)
      continue
    }
    if (!drop && line.trim()) out.push(line.trim())
  }
  return out.join('\n')
}

export async function dictionary({ word }, { lang = 'ja' } = {}) {
  const w = String(word ?? '').trim().replace(/^[「『"]|[」』"]$/g, '')
  if (!w) throw new Error('Give one word.')
  for (const site of lang === 'en' ? ['en'] : [lang, 'en']) {
    const data = await fetchWith(
      `https://${site}.wiktionary.org/w/api.php?${toQuery({
        action: 'query',
        prop: 'extracts',
        explaintext: '1',
        redirects: '1',
        titles: w,
        format: 'json',
        formatversion: '2',
      })}`,
      { name: 'Wiktionary' },
    )
    const page = data?.query?.pages?.[0]
    if (page && !page.missing && page.extract) {
      const text = compactWiktionary(page.extract).slice(0, DICT_CHARS)
      return {
        text: `# ${page.title}\n${text}`,
        sources: [
          {
            title: `${page.title} - Wiktionary`,
            url: `https://${site}.wiktionary.org/wiki/${encodeURIComponent(page.title)}`,
          },
        ],
      }
    }
  }
  return { text: `"${w}" is not in Wiktionary. Try wiki_search.`, sources: [] }
}

// ---- 本（Open Library） ----

// Open Library の作品名は英題のことがある（村上春樹の Norwegian Wood など）。
// 小さいモデルは英題を自分で訳して崩す（「野村の木」）ので、日本語で聞かれたら日本語版の題名に差し替える
const JA_TEXT = /[\u3040-\u30ff\u4e00-\u9fff]/
const BOOK_LANGS = { ja: '/languages/jpn' }

async function localTitle(key, lang) {
  const want = BOOK_LANGS[lang]
  if (!want || !key) return null
  try {
    const data = await fetchWith(`https://openlibrary.org${key}/editions.json?limit=50`, { name: 'Open Library' })
    const hit = (data?.entries ?? []).find(
      (e) => (e.languages ?? []).some((l) => l.key === want) && JA_TEXT.test(e.title ?? ''),
    )
    return hit?.title ?? null
  } catch {
    return null
  }
}

export async function books({ query }, { lang = 'ja' } = {}) {
  // 「村上春樹 小説」のように一般的な言葉が付くと 0 件になるので外す
  // 空白で区切った語ごとに見る（「日本」の「本」は消さない）
  const GENERIC = /^(小説|書籍|著書|作品|代表作|おすすめ|本|novels?|books?|works?|by)$/i
  const q =
    String(query ?? '')
      .trim()
      .split(/\s+/)
      .filter((w) => !GENERIC.test(w))
      .join(' ') || String(query ?? '').trim()
  if (!q) throw new Error('Give a title, an author or a subject.')
  const data = await fetchWith(
    `https://openlibrary.org/search.json?${toQuery({
      q,
      limit: '6',
      lang,
      fields: 'key,title,author_name,first_publish_year',
    })}`,
    { name: 'Open Library' },
  )
  const docs = data?.docs ?? []
  if (!docs.length) return { text: 'No books found.', sources: [] }
  const titles = await Promise.all(
    docs.map(async (d) =>
      lang === 'ja' && !JA_TEXT.test(d.title ?? '') ? (await localTitle(d.key, lang)) ?? d.title : d.title,
    ),
  )
  // 小さいモデルは結果をそのまま写しがちなので、日本語で聞かれたら日本語の形にしておく
  const list = docs.map((d, i) => {
    const authors = d.author_name?.slice(0, 2).join('、')
    if (lang === 'ja') {
      const meta = [authors, d.first_publish_year ? `${d.first_publish_year} 年` : null].filter(Boolean).join('、')
      return `${i + 1}. 『${titles[i]}』${meta ? `（${meta}）` : ''}`
    }
    return `${i + 1}. ${titles[i]}${authors ? ` by ${authors}` : ''}${d.first_publish_year ? ` (${d.first_publish_year})` : ''}`
  })
  return {
    text: ['Copy these titles exactly. Do not translate them or add other titles.', ...list].join('\n'),
    // 画面にはモデル向けの注意を出さない
    display: list.join('\n'),
    sources: [{ title: 'Open Library', url: `https://openlibrary.org/search?${toQuery({ q })}` }],
  }
}

// ---- 論文（arXiv） ----

const ARXIV_GAP_MS = 3000
const SUMMARY_CHARS = 140
let lastArxivAt = 0

const xmlText = (s) =>
  String(s ?? '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()

const tag = (xml, name) => xml.match(new RegExp('<' + name + '[^>]*>([\\s\\S]*?)</' + name + '>'))?.[1]

export function parseArxiv(xml) {
  return [...String(xml).matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => ({
    title: xmlText(tag(e, 'title')),
    year: (tag(e, 'published') ?? '').slice(0, 4),
    authors: [...e.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/g)].map((m) => xmlText(m[1])),
    summary: xmlText(tag(e, 'summary')),
    url: xmlText(tag(e, 'id')).replace(/^http:/, 'https:'),
  }))
}

export async function papers({ query }) {
  const words = String(query ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (!words.length) throw new Error('Give search words in English.')
  const wait = lastArxivAt + ARXIV_GAP_MS - Date.now()
  if (wait > 0) await new Promise((r) => setTimeout(r, wait))
  lastArxivAt = Date.now()
  const xml = await fetchWith(
    `https://export.arxiv.org/api/query?${toQuery({
      search_query: words.map((w) => `all:${w}`).join(' AND '),
      max_results: '5',
      sortBy: 'relevance',
    })}`,
    { name: 'arXiv', as: 'text' },
  )
  const list = parseArxiv(xml)
  if (!list.length) {
    return { text: 'No papers found. arXiv is in English, so try English words.', sources: [] }
  }
  return {
    text: list
      .map(
        (p, i) =>
          `${i + 1}. ${p.title} (${p.year}) by ${p.authors.slice(0, 3).join(', ')}${p.authors.length > 3 ? ' et al.' : ''}\n   ${p.summary.slice(0, SUMMARY_CHARS)}${p.summary.length > SUMMARY_CHARS ? '…' : ''}`,
      )
      .join('\n'),
    // arXiv の利用の約束で、arXiv のデータだと分かるようにする
    sources: [{ title: 'arXiv', url: 'https://arxiv.org/' }, ...list.slice(0, 3).map((p) => ({ title: p.title, url: p.url }))],
  }
}
