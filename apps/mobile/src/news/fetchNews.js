// RSS を取ってきて、見出し、要約、リンク、日時だけにする。取れた一覧は端末に残し、圏外のときに使う。
import AsyncStorage from '@react-native-async-storage/async-storage'
import { FEEDS } from './feeds'

const CACHE_KEY = '@hibana_news_cache_v1'
const PER_FEED = 6
const TIMEOUT_MS = 10000
const MAX_SUMMARY = 400
// 更新の止まった配信元（古い記事しかないもの）を出さない
const MAX_AGE_MS = 14 * 24 * 3600 * 1000

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

export function decodeEntities(s) {
  return s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : m
    }
    return ENTITIES[e.toLowerCase()] ?? m
  })
}

// CDATA を外し、HTML のタグを消して、空白をまとめる
export function cleanText(raw) {
  if (!raw) return ''
  let s = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  s = decodeEntities(s)
  s = s.replace(/<[^>]+>/g, ' ')
  s = decodeEntities(s)
  return s.replace(/\s+/g, ' ').trim()
}

const tag = (block, name) => {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'))
  return m ? m[1] : ''
}

// RSS 2.0（<item>）と RDF（<item rdf:about>）の両方を読む
export function parseFeed(xml, feed) {
  const items = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? []
  return items
    .map((block) => {
      const title = cleanText(tag(block, 'title'))
      let summary = cleanText(tag(block, 'description'))
      if (summary.length > MAX_SUMMARY) summary = `${summary.slice(0, MAX_SUMMARY)}…`
      const link = cleanText(tag(block, 'link')) || (block.match(/rdf:about="([^"]+)"/)?.[1] ?? '')
      const date = cleanText(tag(block, 'pubDate')) || cleanText(tag(block, 'dc:date'))
      const time = Date.parse(date)
      return {
        id: `${feed.id}:${link || title}`,
        feedId: feed.id,
        lang: feed.lang,
        flag: feed.flag,
        source: feed.source,
        title,
        summary: summary === title ? '' : summary,
        link: /^https?:\/\//.test(link) ? link : '',
        time: Number.isFinite(time) ? time : null,
      }
    })
    .filter((it) => it.title && (it.time == null || Date.now() - it.time < MAX_AGE_MS))
    .slice(0, PER_FEED)
}

async function fetchFeed(feed) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(feed.url, { signal: controller.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return parseFeed(await res.text(), feed)
  } finally {
    clearTimeout(timer)
  }
}

// 配信元ごとに新しい順に取り、配信元を交互に並べる（同じ言語が続かないように）
function interleave(lists) {
  const out = []
  const max = Math.max(0, ...lists.map((l) => l.length))
  for (let i = 0; i < max; i += 1) lists.forEach((l) => l[i] && out.push(l[i]))
  return out
}

export async function loadCachedNews() {
  try {
    return JSON.parse((await AsyncStorage.getItem(CACHE_KEY)) ?? 'null')
  } catch {
    return null
  }
}

// 戻り値: { items, fetchedAt, failed: [feedId] }。1 つも取れなければ例外。
export async function fetchNews(feeds = FEEDS) {
  const results = await Promise.allSettled(feeds.map(fetchFeed))
  const failed = feeds.filter((_, i) => results[i].status === 'rejected').map((f) => f.id)
  const lists = results.map((r) =>
    r.status === 'fulfilled' ? [...r.value].sort((a, b) => (b.time ?? 0) - (a.time ?? 0)) : [],
  )
  const items = interleave(lists)
  if (items.length === 0) throw new Error('No feed could be loaded')
  const data = { items, fetchedAt: Date.now(), failed }
  AsyncStorage.setItem(CACHE_KEY, JSON.stringify(data)).catch(() => {})
  return data
}
