// スキル: 質問の種類ごとの短い手順書と、その手順に要る道具だけの組（toolset）。
// OpenClaw と Hermes Agent の skills / toolsets と同じ考え。大きいモデルは手順書を自分で選んで読むが、
// 小さいモデルにはその余裕がないので、ここで質問の言葉から 1 つ選んでシステムの指示に足す。
// 道具を絞ると、2B 前後のモデルが道具を選び間違えにくくなる。
//
// 上から順に見て、最初に当てはまったものを使う。どれにも当てはまらなければ、よく使う道具（tools.js の coreTools）を渡す。
// when(q, env) の env.web は、設定でウェブ検索のキーを入れてあるか。
import { asksFee, asksPrice } from './excerpt'
import { isWebSearchReady } from './webSearch'

const URL = /https?:\/\//i
const BOOK_WORDS = /書籍|著書|小説|絵本|(?:^|[^日])本(を|は|が|で|って)|の本|おすすめの本|\bbooks?\b|\bnovels?\b|written by/i
// 変わりやすいこと。Wikipedia や Wikidata には載っていないので、ウェブ検索がいる
const WEB_WORDS = /ニュース|最新|最近の|料金|値段|価格|入場料|運賃|(?:営業|開館|開園|開場|拝観|受付|参拝)時間|何時(?:まで|から)|定休日|チケット|発売日|いつから|イベント|開催|公式サイト|news|latest|recent|price|cost|fee|opening hours|open on|tickets?|release date|event/i
export const NEAR = /近く|近所|周辺|周り|このあたり|この辺|最寄り|一番近い|nearby|near me|nearest|closest|around (me|here)/i

export const isCurrency = (q) =>
  !asksFee(q) &&
  (/為替|レート|何円|日本円|両替|exchange rate|currency|in yen/i.test(q) ||
    /(米ドル|ドル|ユーロ|ポンド|ウォン|人民元|バーツ|ルピー|日本円)(?:(で|に|だと|は)?|(で|に)[^。？?]{0,12})(いくら|換算)/.test(q) ||
    /\d[\d,.]*\s*[万千億]?\s*(米ドル|ドル|ユーロ|ポンド|ウォン|人民元|元|バーツ|ルピー|dollars?|euros?|pounds?|usd|eur|gbp)|[$€£]\s*\d/i.test(q))

export const SKILLS = [
  {
    id: 'follow_link',
    when: (q) => URL.test(q) && /リンク|たど|辿|飛んで|link|follow/i.test(q),
    tools: ['read_url', 'calculator', 'now'],
    steps: [
      "Call read_url on the user's URL.",
      'In its link list, find the link the user means and call read_url with that exact URL.',
      'Answer from the second page. If the link is not in the list, say so.',
    ],
  },
  {
    id: 'read_page',
    when: (q) => URL.test(q),
    tools: ['read_url', 'wiki_search', 'wiki_read', 'calculator', 'now'],
    steps: [
      "Call read_url on the user's URL.",
      'Answer from the page text. If the page does not say, tell the user so.',
      'Only if the question needs it, follow one link from the link list.',
    ],
  },
  {
    id: 'web',
    when: (q, env) => !!env.web && (WEB_WORDS.test(q) || (asksPrice(q) && !isCurrency(q))) && !/論文|\bpapers?\b|arxiv/i.test(q),
    tools: ['web_search', 'read_url', 'calculator', 'now'],
    steps: [
      'Call web_search with a few search words in the language of the question.',
      'If the snippets answer the question, answer from them. Otherwise call read_url on the best result URL.',
      'Answer with the facts you found and say when they were published if the results show it.',
    ],
  },
  {
    id: 'currency',
    when: isCurrency,
    tools: ['currency', 'calculator'],
    steps: [
      'Call currency with the amount and the two currency codes.',
      'Answer with the converted amount and the date of the rate.',
    ],
  },
  {
    id: 'weather',
    when: (q) => /天気|気温|雨|雪|傘|暖か|寒い|暑い|weather|forecast|rain|snow|umbrella|temperature|warm|cold/i.test(q),
    tools: ['weather', 'now', 'calculator'],
    steps: [
      'Call weather once for each place in the question (no place means here).',
      'Compare the numbers if the question asks, using calculator for differences.',
      'Answer in one or two sentences.',
    ],
  },
  {
    id: 'nearby',
    when: (q) => NEAR.test(q),
    tools: ['nearby', 'wiki_read', 'wiki_search'],
    steps: [
      'Call nearby.',
      'If the user wants details about one place, call wiki_read with its exact title.',
      'Answer with the places and their distances.',
    ],
  },
  {
    id: 'years_since',
    when: (q) => /何年|年前|今年で|経っ|how many years|years ago|how long ago/i.test(q),
    tools: ['facts', 'wiki_search', 'wiki_read', 'now', 'calculator'],
    steps: [
      'Call facts with the name to find the year. If it is not there, call wiki_search, then wiki_read on the best title.',
      'Take this year from "Today is" above. Do not guess it.',
      'Call calculator to subtract, then answer.',
    ],
  },
  {
    id: 'compare_numbers',
    when: (q) => /差|違い|何倍|何本分|何個分|比べ|より.*(高|大|長|重|広|多)|how (much|many) (taller|bigger|longer|higher|more)|times (taller|bigger|as)|how many .+ (tall|long|high|big|heavy)|difference|compare/i.test(q),
    tools: ['facts', 'wiki_search', 'wiki_read', 'calculator'],
    steps: [
      'For each thing in the question: call facts with its name to get its number. If the number is not there, call wiki_search, then wiki_read on the best title.',
      'Call calculator with the two numbers.',
      'Answer with both numbers and the result.',
    ],
  },
  {
    id: 'facts',
    when: (q) =>
      /人口|面積|標高|首都|生年月日|誕生日|生まれ|亡くな|創業|設立|開業|建てられ|いつでき|いつ完成|population|area of|capital of|born|died|founded|elevation|when was .+ built/i.test(q),
    tools: ['facts', 'wiki_search', 'wiki_read', 'now', 'calculator'],
    steps: [
      'Call facts with the name of the place, person or thing.',
      'If facts does not have it, call wiki_search, then wiki_read on the best title.',
      'Answer with the fact.',
    ],
  },
  {
    id: 'dictionary',
    when: (q) =>
      /(言葉|単語|語|熟語|ことわざ|慣用句)の意味|意味(は|を|って)|読み方|何と読|なんと読|語源|類義語|対義語|meaning of|what does .+ mean|define |definition|etymology|synonym/i.test(q),
    tools: ['dictionary', 'wiki_search', 'wiki_read'],
    steps: [
      'Call dictionary with the word only (no quotes or extra words).',
      'If it is not there, call wiki_search.',
      'Answer with the reading and the meaning.',
    ],
  },
  {
    id: 'papers',
    when: (q) => /論文|学術|研究報告|プレプリント|paper|preprint|arxiv|journal article/i.test(q),
    // Wikipedia も渡すと、論文の参考文献の題名を Wikipedia で探しにいって迷う
    tools: ['papers'],
    steps: [
      'Turn the topic into a few English search words and call papers.',
      'Answer in the language of the question: each title as it is (in English) with its year, and one short sentence about it in the language of the question. Do not copy the abstracts.',
    ],
  },
  {
    id: 'books',
    when: (q) => BOOK_WORDS.test(q),
    // Wikipedia も渡すと、先に Wikipedia を引いて作品名で本を探しにいく
    tools: ['books'],
    steps: [
      'Call books once with just the author name, title or subject (for example 村上春樹).',
      'Answer with the titles exactly as books lists them (do not translate them or add English titles), with authors and years.',
    ],
  },
]

// なんでも画面で、判断役（d1）に聞かずに調べものへ回す手順書。
// 道具がないと答えられないのに、d1-omni 600M が「翻訳」や「会話」に回しがちだったもの
// （「推敲の意味」→ 翻訳、「村上春樹の小説」「LLM の論文」→ 会話）
// web はウェブ検索を設定してあるときだけ当てはまる
const DIRECT = new Set(['currency', 'dictionary', 'papers', 'books', 'years_since', 'web'])

// 地名を挙げた天気の質問（「東京の天気」「札幌は明日雪？」）。現在地の天気を添える会話ではなく、
// 天気の道具でその場所を調べる（会話に回すと、現在地が取れないときに「分からない」と答えてしまう）
const WHEN_WORDS = /(今日|明日|明後日|あさって|今週|来週|週末|今夜|今晩|今朝|午前|午後|朝|夜)(の|は)?/g
const HERE_WORDS = /^(ここ|この辺|このあたり|近く|近所|現在地|今いる所|今いるところ|うち|家|地元|今|いま|外)$/
export function asksWeatherElsewhere(question) {
  const q = String(question ?? '')
  const ja = q
    .replace(WHEN_WORDS, '')
    .match(/([^\s、。？?！!「」]{2,12}?)(?:の|で|は|って)(?:天気|気温|予報|降水|雨|雪)/)
  if (ja) return !HERE_WORDS.test(ja[1]) && !/^(何|なん|どんな)/.test(ja[1])
  const en = q.match(/\b(?:weather|forecast|temperature)\b.*\b(?:in|for|at)\s+(?!here\b|my\b|the\b)([A-Z][\p{L}-]+)/u)
  return !!en
}

export function needsResearch(question) {
  const skill = pickSkill(question)
  return (!!skill && DIRECT.has(skill.id)) || (skill?.id === 'weather' && asksWeatherElsewhere(question))
}

// ウェブ検索がいる質問か（キーがないときに見本を隠すのに使う）
export const needsWeb = (question) => {
  const q = String(question ?? '')
  return WEB_WORDS.test(q) || (asksPrice(q) && !isCurrency(q))
}

export function pickSkill(question, env = { web: isWebSearchReady() }) {
  const q = String(question ?? '')
  return SKILLS.find((s) => s.when(q, env)) ?? null
}

// 料金は改定される。古いページの金額を答えないよう、今年の年を入れて探させる（金閣寺で改定前の 400 円を先に挙げた）
const priceNote = (skill, question) =>
  skill.id === 'web' && (asksPrice(question) || /料金|値段|価格/.test(question))
    ? `Add ${new Date().getFullYear()} to the search words. If results give different prices, answer with the newest one.`
    : null

export const skillPrompt = (skill, question = '') =>
  skill
    ? ['Plan for this question:', ...skill.steps.map((s, i) => `${i + 1}. ${s}`), priceNote(skill, question)].filter(Boolean).join('\n')
    : ''
