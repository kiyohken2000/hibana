// 長い記事から、冒頭と、質問の言葉に関係するところだけを選ぶ（docs/PLAN_agent-context.md の手順 2）。
// 2B〜4B では読み込みがいちばん時間を食うので、道具の結果を短くする。選ぶのに LLM は使わない。

export const EXCERPT_CHARS = 700
const CHUNK_CHARS = 180
const LEAD_CHARS = 260
// 概要の節がこれより長ければ、手がかりのない質問には概要だけで足りるとみなす
const ENOUGH_INTRO_CHARS = 300
const WANTS_WHOLE = /まとめ|要約|要点|内容|summar|key points|tl;?dr/i

// 質問によく出るが、本文を選ぶ手がかりにならない言葉
const STOP = new Set(
  ('ページ リンク サイト 記事 教え 違い 違う 両方 全部 説明 要約 質問 以下 調べ 読ん 何年 何本 何人 何歳 何回 今年 今日 一番 次の 行で 見て 知り 思い 比べ 比較 ' +
    'the and for are was were what when where which who how why does did this that these those with from about page pages link article read tell please summarize explain between difference both each')
    .split(' '),
)

const STOP_KANJI = new RegExp([...STOP].filter((w) => /^[一-龠々]{2,}$/.test(w)).join('|'), 'g')

// 答えに使わない節
const SKIP_SECTION = /^(外部リンク|参考文献|出典|脚注|注釈|関連項目|関連書籍|references|external links|see also|notes|further reading|bibliography)$/i

// 質問から手がかりの言葉を取り出す。日本語は漢字・カタカナ・英数字の続きで切る
export function queryTerms(question) {
  const q = String(question ?? '').replace(/https?:\/\/[^\s<>"'「」『』（）()、。]+/gi, ' ').toLowerCase().replace(STOP_KANJI, ' ')
  const out = new Set()
  const add = (w) => {
    if (w.length >= 2 && !STOP.has(w)) out.add(w)
  }
  for (const m of q.matchAll(/[一-龠々]+/g)) {
    const w = m[0]
    // 1 文字の漢字は送り仮名をつけて 1 語にする（高さ、違い）
    if (w.length === 1) {
      const next = q[m.index + 1]
      if (next && /[さいみりきけ]/.test(next)) add(w + next)
    } else {
      add(w)
      // 長い続きは 2 文字ずつにも分ける（展望台料金 → 料金）
      if (w.length >= 4) for (let i = 0; i + 2 <= w.length; i += 2) add(w.slice(i, i + 2))
    }
  }
  for (const m of q.matchAll(/[ァ-ヴー]{2,}/g)) add(m[0])
  for (const m of q.matchAll(/[a-z0-9][a-z0-9'-]{2,}/g)) add(m[0])
  return [...out]
}

// 質問の言い方と、記事での書かれ方の対応。unit は、答えに出てくるはずの形（数と単位、年など）
const YEAR = /\d{3,4}年|\b1\d{3}\b|\b20\d{2}\b/
// 「いくら」は料金のほかに、魚卵（いくらの、いくら丼）や「いくら食べても」にも使う。後ろの言葉で見分ける
const IKURA = 'いくら(?=\\s*(?:[?？。!！]|$|です|でしょ|だ|か(?:[か?？。]|$)|する|しま|した|ぐらい|くらい|ほど|払|必要|に(?:な|し)|で(?!も)))'
// 入るのに払う料金。「再建に約 3,000 万円」のような別の金額を、答えと取り違えない
const FEE = '(?:拝観|入場|入館|入園|入山|参拝|観覧|見学|利用|使用|駐車)料|運賃|チケット代|admission|entry fee|entrance fee'
export const asksFee = (q) => new RegExp(FEE, 'i').test(String(q ?? ''))
export const asksPrice = (q) => asksFee(q) || new RegExp(IKURA).test(String(q ?? ''))
const ASKED = [
  { ask: new RegExp(FEE, 'i'), words: ['拝観料', '入場料', '入館料', '料金', '大人', 'fee', 'admission'], unit: /\d ?円|[$¥]\d|無料|free/i },
  { ask: /長さ|全長|何(km|キロ)|how long/i, words: ['長さ', '全長', '延長', '橋長', '総延長', '路線距離', 'length'], unit: /\d ?(m|km|メートル|キロ)/i },
  { ask: /高さ|標高|how (tall|high)/i, words: ['高さ', '標高', '全高', 'height', 'elevation'], unit: /\d ?(m|メートル)/i },
  { ask: /深さ|深い|水深|how deep/i, words: ['水深', '深さ', '最深', 'depth'], unit: /\d ?(m|メートル)/i },
  { ask: /広さ|面積|how (large|big)/i, words: ['面積', 'area'], unit: /\d ?(km|平方|ha|m2|㎡)/i },
  { ask: /重さ|体重|how heavy/i, words: ['体重', '重量', '重さ', 'weight'], unit: /\d ?(kg|g|t|キロ|トン)/i },
  { ask: /速さ|速度|how fast/i, words: ['最高速度', '速度', 'speed'], unit: /\d ?(km\/h|キロ)/i },
  { ask: new RegExp(`^(?!.*(?:${FEE})).*(?:${IKURA}|値段|料金|費用|how much)`, 'is'), words: ['料金', '価格', '費用', '工費', 'price', 'cost'], unit: /\d ?[万億]?円|[$¥]\d/ },
  { ask: /何歳|how old/i, words: ['享年', '満', '歳', 'aged'], unit: /\d ?歳|享年/ },
  { ask: /生まれ|誕生|生年|born/i, words: ['生誕', '生まれ', '誕生', '出生', 'born'], unit: YEAR },
  { ask: /亡くな|死ん|没年|死去|died?\b|death/i, words: ['死没', '死去', '没', '亡くな', '最期', '自害', '享年', 'died', 'death'] },
  { ask: /建てた|建立|創建|造った/, words: ['創建', '建立', '築城', '開基', '建設', '造営'] },
  { ask: /設計/, words: ['設計'] },
  { ask: /開業|開通|オープン/, words: ['開業', '開通', '供用'], unit: YEAR },
  { ask: /世界遺産/, words: ['世界遺産', '登録'], unit: YEAR },
  { ask: /妻|夫人|奥さん|wife/i, words: ['正室', '妻', '夫人', '配偶者', '継室', 'wife', 'spouse'] },
  { ask: /夫(?!人)|husband/i, words: ['夫', '配偶者', 'husband', 'spouse'] },
  { ask: /父|father/i, words: ['父', '父母', '親', 'father', 'parent'] },
  { ask: /母|mother/i, words: ['母', '父母', '親', 'mother', 'parent'] },
  { ask: /子ども|子供|息子|娘|children/i, words: ['子', '長男', '長女', '息子', '娘', 'children'] },
  { ask: /駅(の数|は(いくつ|何))|何駅/, words: ['駅数'], unit: /\d ?駅/ },
  { ask: /何で(でき|作)|原料|材料|成分|made (of|from)/i, words: ['原料', '材料', '成分', '混合', 'ingredient'] },
  { ask: /いつ|何年|when/i, words: [], unit: YEAR },
  { ask: /何人|人口|population/i, words: ['人口', 'population'], unit: /\d ?[万億]?人/ },
  { ask: /初めて|最初/, words: ['初めて', '最初', '初登'] },
]
// 数や金額を聞かれたのに、答えにその形（333 m、500 円など）がどこにもないか。
// 2B は「載っていない」と言わず、金額に触れないまま関係のある話だけを答えることがある
export function lacksAmount(question, said) {
  const q = String(question ?? '').replace(/https?:\/\/\S+/gi, ' ')
  // 「いつ」は「江戸時代」「10 月」などとも答えられるので、年は「何年」と聞かれたときだけ見る
  const units = ASKED.filter((a) => a.unit && a.ask.test(q) && (a.unit !== YEAR || /何年/.test(q))).map((a) => a.unit)
  return units.length > 0 && !units.some((u) => u.test(String(said ?? '').replace(/[*_,，]/g, '')))
}

// 検索結果の短い文だけで、料金や時間の質問に答えられそうか。
// 2B は答えが目の前にあってもページを開き続ける（「鹿苑寺の拝観料はいくら？」で 5 回、339 秒）
const FEE_NEAR = '(?:料金?|大人|一般|価格|値段|税込|fee|admission|adults?|price)'
const YEN = '(?:\\d[\\d,]* ?(?:円|yen)|[¥$] ?\\d|無料)'
const FEE_FOUND = new RegExp(`${FEE_NEAR}[^\\n]{0,40}${YEN}|${YEN}[^\\n]{0,15}${FEE_NEAR}`, 'i')
const CLOCK = '(?:午前|午後)? ?\\d{1,2}(?::\\d{2}|時(?!間)(?:\\d{1,2}分|半)?)(?: ?[ap]\\.?m\\.?)?'
const HOURS_FOUND = new RegExp(`${CLOCK}[^\\n\\d]{0,10}(?:~|〜|-|–|から|to|閉)[^\\n\\d]{0,10}${CLOCK}`, 'i')
const ASKS_HOURS = /(?:営業|開館|開園|開場|拝観|受付|参拝)時間|何時|opening hours|what time/i
const KIND = /料|時間|何時|いくら|値段|価格|大人|子供|営業|fee|price|cost|hours|open|much/i
export function answeredBySearch(question, text) {
  const q = String(question ?? '')
  const found = String(text ?? '').normalize('NFKC')
  const price = asksPrice(q) || /料金|値段|価格/.test(q)
  const hours = ASKS_HOURS.test(q)
  if (!price && !hours) return false
  // 別の場所の話ではないか。質問にある名前が、結果に出てくること
  const names = queryTerms(q).filter((w) => !KIND.test(w))
  if (names.length && !names.some((w) => found.toLowerCase().includes(w))) return false
  return (!price || FEE_FOUND.test(found)) && (!hours || HOURS_FOUND.test(found))
}

// 記事の題名の言葉の重さ。どのかたまりにも出るので、選ぶ決め手にしない
const TITLE_WEIGHT = 0.15
const UNIT_BONUS = 1.5
const FIELD_BONUS = 1.5

const isProse = (text) => text.trim().length >= 25 && /[。．]|\.\s|\.$/.test(text)

// 本文を、見出しつきの小さなかたまりに分ける。見出しの行は "## " で始まる
function toChunks(text) {
  const chunks = []
  let heading = ''
  let buf = ''
  const flush = () => {
    if (buf.trim() && !SKIP_SECTION.test(heading)) chunks.push({ heading, text: buf.trim(), at: chunks.length })
    buf = ''
  }
  for (const raw of String(text ?? '').split('\n')) {
    const line = raw.trim()
    if (!line) continue
    if (line.startsWith('## ')) {
      flush()
      heading = line.slice(3).trim()
      continue
    }
    // 表や案内の短い行と、本文の文とは混ぜない
    if (buf && isProse(line) !== isProse(buf)) flush()
    // 文の切れ目で分ける。小数点（332.6）では切らない
    const parts = line.split(/(?<=[。！？])(?![。！？」』）)])|(?<=[.!?] )/)
    for (let part of parts) {
      while (part.length) {
        const piece = part.slice(0, CHUNK_CHARS * 2)
        part = part.slice(piece.length)
        if (buf && buf.length + piece.length > CHUNK_CHARS) flush()
        buf += piece
      }
    }
    buf += '\n'
  }
  flush()
  return chunks
}

// { text, clipped }。飛ばしたところには … を入れる
export function excerpt(text, question, max = EXCERPT_CHARS, title = '') {
  const chunks = toChunks(text)
  const whole = chunks.reduce((n, c) => n + c.text.length, 0)
  if (whole <= max) return { text: render(chunks), clipped: false }

  const picked = new Set()
  let used = 0
  const take = (c, limit = max) => {
    if (picked.has(c) || used + c.text.length > limit) return false
    picked.add(c)
    used += c.text.length
    return true
  }
  // 冒頭の文（概要）は必ず入れる。表や案内の短い行は飛ばす
  const first = Math.max(0, chunks.findIndex((c) => isProse(c.text)))
  picked.add(chunks[first])
  used += chunks[first].text.length
  for (let i = first + 1; i < chunks.length && chunks[i].heading === chunks[first].heading; i += 1) {
    if (!take(chunks[i], LEAD_CHARS)) break
  }

  // どこにでも出る言葉（記事の題名など）は軽く、珍しい言葉は重く数える
  const low = chunks.map((c) => ({ body: c.text.toLowerCase(), head: c.heading.toLowerCase() }))
  const q = String(question ?? '').replace(/https?:\/\/[^\s<>"'「」『』（）()、。]+/gi, ' ').toLowerCase()
  const own = String(title).toLowerCase().split(/\s+[-|–—:：]\s+/)[0].trim()
  const asked = ASKED.filter((a) => a.ask.test(q))
  const units = asked.map((a) => a.unit).filter(Boolean)
  const wanted = new Set(asked.flatMap((a) => a.words))
  const weigh = (w, scale) => {
    const n = low.filter((c) => c.body.includes(w) || c.head.includes(w)).length
    return n ? Math.log(1 + chunks.length / n) * scale : 0
  }
  const terms = [
    ...queryTerms(question)
      .filter((w) => !wanted.has(w))
      .map((w) => ({ w, weight: weigh(w, Math.min(w.length, 4)) * (own.includes(w) ? TITLE_WEIGHT : 1) })),
    // 言い換えは、いちばんよく合う 1 つだけを数える
    ...[...wanted].map((w) => ({ w, weight: weigh(w, 3), wanted: true })),
  ].filter((t) => t.weight > 0)
  const scoreOf = (i) => {
    const { body, head } = low[i]
    let sum = 0
    let best = 0
    for (const t of terms) {
      const inBody = body.includes(t.w)
      if (!t.wanted) {
        sum += (inBody ? t.weight : 0) + (head.includes(t.w) ? t.weight : 0)
        continue
      }
      // 情報欄の項目名（「全長」だけの行や「全長 | 515 km」）なら、答えそのもののことが多い
      const field = inBody && body.split('\n').some((l) => l.startsWith(t.w) && /^\s*($|[|:：(（])/.test(l.slice(t.w.length)))
      best = Math.max(best, (inBody ? t.weight * (field ? FIELD_BONUS : 1) : 0) + (head.includes(t.w) ? t.weight / 2 : 0))
    }
    sum += best
    // 数や年を聞かれているなら、それが書いてあるところを先にする
    return sum > 0 && units.some((u) => u.test(body)) ? sum * UNIT_BONUS : sum
  }
  const scored = chunks
    .map((c, i) => ({ c, score: scoreOf(i) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.c.at - b.c.at)
  for (const { c } of scored) take(c)
  // 手がかりがないとき（「まとめて」など）や余ったときは、続きを上から入れる
  // ただし、違いや説明をきかれて概要が十分に長いときは、概要だけにする（「歴史」の頭などを足すと取り違えやすい）
  const intro = chunks.filter((c, i) => i >= first && c.heading === chunks[first].heading && isProse(c.text))
  const introOnly =
    !terms.length &&
    !WANTS_WHOLE.test(String(question ?? '')) &&
    intro.reduce((n, c) => n + c.text.length, 0) >= ENOUGH_INTRO_CHARS
  for (const c of introOnly ? intro : chunks.slice(first)) if (isProse(c.text)) take(c)

  return { text: render(chunks.filter((c) => picked.has(c))), clipped: true }
}

function render(list) {
  const out = []
  let prev = null
  for (const c of list) {
    if (prev && c.at !== prev.at + 1) out.push('…')
    if (c.heading && c.heading !== prev?.heading) out.push(`## ${c.heading}`)
    out.push(c.text)
    prev = c
  }
  return out.join('\n')
}

// 質問に名前が書いてあるリンク（「黒色火薬」のリンクをたどって、など）。なければ null。
// かぎ括弧に入った名前を先に、次に長い名前を選ぶ。2 文字の漢字語（日本、江戸など）は偶然当たりやすいので、括弧のときだけ
export function namedLink(links, question) {
  const q = String(question ?? '').replace(/https?:\/\/[^\s<>"'「」『』（）()、。]+/gi, ' ').toLowerCase()
  const quoted = [...q.matchAll(/[「『"“]([^「」『』"“”]+)[」』"”]/g)].map((m) => m[1].trim())
  const named = links
    .map((l) => ({ l, label: l.label.toLowerCase().trim() }))
    .map((x) => ({ ...x, exact: quoted.includes(x.label) }))
    .filter((x) => x.exact || (x.label.length >= 3 && q.includes(x.label)))
    .sort((a, b) => b.exact - a.exact || b.label.length - a.label.length)
  return named[0]?.l ?? null
}

const noUrls = (s) => String(s ?? '').replace(/https?:\/\/[^\s<>"'「」『』（）()、。]+/gi, ' ')
const ASKING = /何年|何歳|何人|何本|何回|何[がでかのにをと]?|誰|だれ|どこ|どの|どれ|どう|なぜ|いつ|いくら|いくつ|教えて|ください|[?？]/g

// ページの別名か（鹿苑寺のページの「金閣寺」）。別名なら、このページのことを聞いている
const ALIAS_KEY = /^(別称|別名|通称|通称名|愛称|正式名称?|旧称|旧名|略称|本名)([ |:：]|$)/
function isAlias(label, body) {
  const lines = body.split('\n').map((l) => l.trim())
  if (lines.some((l, i) => ALIAS_KEY.test(l) && `${l} ${lines[i + 1] ?? ''}`.includes(label))) return true
  return body
    .slice(0, 3000)
    .split(/[。\n]/)
    .some((s) => s.includes(label) && /(という|の)?(通称|別名|別称|愛称)|とも(呼|称|言|い)|also (known|called)/.test(s.slice(s.indexOf(label) + label.length, s.indexOf(label) + label.length + 25)))
}

// 聞いている項目の名前か（「箱根山の標高」の標高、「語源は？」の語源）。その言葉の解説ページを開いても答えはない
const ATTRIBUTE = /^(標高|高さ|面積|人口|水深|長さ|全長|語源|由来|意味|歴史|本尊|開基|開山|山号|宗派|住所|所在地|位置|座標|噴火|代表作|職業|本名|死因|設計者|作者|料金)$/
const isAttribute = (label, q) => ATTRIBUTE.test(label) || (q.includes(`の${label}`) && !q.includes(`${label}の`))

// 渡されたページだけでは足りなそうなとき、代わりに読むとよいリンクを返す。なければ null。
// 質問が、ページの題名ではなくリンク先のこと（「足利義政の妻は？」を慈照寺のページで聞く、など）で、
// missing: 本文でその名前と、聞いていること（妻）が同じところに出てこない
// missing が false のリンクは、合図が確かではないので、モデルが「載っていない」と答えたときだけ使う。
// 決定モデルに判定させる案は当てずっぽうと大差なかった（docs/PLAN_agent-context.md）
export function topicLink(links, question, { title = '', text = '' } = {}) {
  const raw = String(question ?? '')
  if (WANTS_WHOLE.test(raw) || (raw.match(/https?:\/\//gi) ?? []).length > 1) return null
  const q = noUrls(raw).toLowerCase()
  // 題名の「 - Wikipedia」などは除く。題名が質問にあれば、このページのことを聞いている
  const own = title.toLowerCase().split(/\s+[-|–—:：]\s+/)[0].trim()
  // ただし、もっと長いリンク名の一部（琵琶湖のページの「琵琶湖大橋」）なら別の話題。「琵琶湖の歴史」は、このページの話題
  const longer = links
    .map((l) => l.label.toLowerCase().trim())
    .filter((label) => own.length >= 2 && label.length > own.length && label.includes(own) && !label.includes(`${own}の`) && q.includes(label))
    .sort((a, b) => b.length - a.length)
  const others = longer.reduce((rest, label) => rest.replaceAll(label, ' '), q)
  if (own.length >= 2 && others.includes(own)) return null
  const hit = links
    .map((l) => ({ l, label: l.label.toLowerCase().trim() }))
    .filter((x) => x.label.length >= 2 && !own.includes(x.label) && !STOP.has(x.label) && q.includes(x.label) && !isAttribute(x.label, q))
    .sort((a, b) => b.label.length - a.label.length)[0]
  if (!hit) return null
  const body = text.toLowerCase()
  if (isAlias(hit.label, body)) return null
  const rest = q.replaceAll(hit.label, ' ').replace(ASKING, ' ').replace(STOP_KANJI, ' ')
  const asked = [
    ...[...rest.matchAll(/[一-龠々]+|[ァ-ヴー]{2,}/g)].map((m) => m[0]),
    ...[...rest.matchAll(/[a-z]{3,}/g)].map((m) => m[0]).filter((w) => !STOP.has(w)),
  ]
  const sentences = body.split(/(?<=[。！？])|(?<=[.!?]) |\n/)
  const near = sentences.map((s, i) => (s.includes(hit.label) ? `${s}${sentences[i + 1] ?? ''}` : '')).filter(Boolean)
  const covered = asked.length
    ? near.some((s) => asked.some((w) => s.replaceAll(hit.label, ' ').includes(w)))
    : // 聞いている中身が取り出せない（「ゼラチンは何から？」）ときは、それを説明する文があるかだけを見る
      // 情報欄の項目（「開基」の次の行に名前）なら、このページに答えがある
      body.split('\n').some((l) => l.trim() === hit.label || l.startsWith(`${hit.label} |`)) ||
      near.some((s) => s.includes(`${hit.label}は`) || s.includes(`${hit.label}とは`) || s.includes(`${hit.label} is `))
  return { ...hit.l, missing: !covered }
}

// リンクは、質問の言葉が入っているものを先にする
export function pickLinks(links, question, max) {
  const terms = queryTerms(question)
  const score = (l) => {
    const label = l.label.toLowerCase()
    return terms.reduce((n, w) => n + (label === w ? 10 : label.includes(w) ? w.length : 0), 0)
  }
  return links
    .map((l, i) => ({ l, i, s: score(l) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, max)
    .map((x) => x.l)
}
