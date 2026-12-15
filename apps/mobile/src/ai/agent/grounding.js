// 答えの数字が、モデルの読んだ文にあるかを調べる（Hermes Agent の grounding の考え方）。
// 2B 前後のモデルは、ページにない時刻や長さを作ることがある。
// 正しい答えに印を付けると信用をなくすので、迷うものは「ある」とみなす

import { lacksAmount } from './excerpt'

const UNIT = { 千: 1e3, 万: 1e4, 億: 1e8, 兆: 1e12 }
// 単位を変えて言い直したもの（3,776m と 3.776km、333m と 33300cm など）
const METRIC = /^(k|c|m)?m2?$|^k?g$|^t$|^ha$|メートル|グラム|トン|キロ/
const SCALES = [1, 1e3, 1e-3, 1e2, 1e-2, 1e4, 1e-4, 1e6, 1e-6]
// これより小さい整数は「2 つ」「第 3 に」などの数えかたが多いので、時刻と金額のほかは見ない
const SMALL = 12

const KANJI = { 〇: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }

const clean = (text) =>
  String(text ?? '')
    .normalize('NFKC')
    .replace(/https?:\/\/[^\s)\]>]+/g, ' ')
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
    // 一九九四年 → 1994年
    .replace(/[〇一二三四五六七八九]{3,4}(?=年)/g, (s) => [...s].map((c) => KANJI[c]).join(''))

// 時刻を分に直す。午前・午後が書かれていなければ、12 時間ずれたものも同じとみなす
function times(text) {
  const out = []
  const rest = text
    // 「6〜18時」の前の数も時刻として読む
    .replace(/(\d{1,2})(\s*[~〜\-–]\s*\d{1,2}\s*時)(?!間)/g, '$1時$2')
    .replace(
      /(午前|午後|[ap]\.?m\.?\s*)?(\d{1,2})(?::(\d{2})(?::\d{2})?(?!\d)|\s*時(?!間|代|点|期)(?:\s*(\d{1,2})\s*分|(半))?)(\s*[ap]\.?m\b\.?)?/gi,
      (raw, before, h, m1, m2, half, after) => {
        const mark = (before ?? after ?? '').toLowerCase()
        const pm = mark.includes('後') || mark.includes('p')
        const am = mark.includes('前') || mark.includes('a')
        const hour = Number(h)
        const min = Number(m1 ?? m2 ?? (half ? 30 : 0))
        if (hour > 24 || min > 59) return raw
        const at = (pm && hour < 12 ? hour + 12 : hour) * 60 + min
        out.push({ raw: raw.trim(), at, fixed: pm || am || hour > 12 })
        return ' '
      },
    )
  return { out, rest }
}

function numbers(text) {
  const out = []
  const re = /\d+(?:\.\d+)?(?:\s*[千万億兆](?:\s*\d+(?:\.\d+)?)?)*/g
  for (const m of text.matchAll(re)) {
    // 英字や記号とつながった番号（A4、COVID-19、1.2.3）は数量ではない
    if (/[A-Za-z_#]-?$/.test(text.slice(0, m.index)) || /\d\.$/.test(text.slice(0, m.index))) continue
    const raw = m[0].trim()
    let value = 0
    let part = 0
    for (const t of raw.match(/\d+(?:\.\d+)?|[千万億兆]/g)) {
      if (!UNIT[t]) part = Number(t)
      else if (t === '千') part = (part || 1) * 1e3
      else {
        value += part * UNIT[t]
        part = 0
      }
    }
    value += part
    const after = text.slice(m.index + m[0].length)
    const unit = after.match(/^\s*(円|ドル|ユーロ|%|パーセント|km2|m2|平方キロメートル|平方メートル|キロメートル|センチメートル|メートル|キログラム|グラム|トン|km|cm|mm|kg|m|g|t|年|月|日|歳|人|分|秒|時間|駅|ha|キロ)(?![A-Za-z])/)?.[0] ?? ''
    const decimals = raw.match(/^\d+\.(\d+)$/)?.[1].length ?? 0
    // 「約 3,800」のように末尾が 0 の数は、丸めた数かもしれない
    const about = /(約|およそ|ほぼ|approximately|about|around|roughly|nearly)\s*\**\s*$/i.test(text.slice(0, m.index))
    out.push({ raw: `${text[m.index - 1]?.match(/[$¥]/)?.[0] ?? ''}${raw}${unit}`.replace(/\s+/g, ''), value, decimals, about, unit: unit.trim() })
  }
  return out
}

const near = (a, b) => Math.abs(a - b) <= Math.abs(b) * 1e-9
// a は b を四捨五入（または切り捨て）した数か
function rounds(a, b) {
  if (near(a.value, b)) return true
  if (a.decimals) {
    const step = 10 ** -a.decimals
    return Math.abs(a.value - b) < step
  }
  if (!Number.isInteger(b) && Math.abs(a.value - b) < 1) return true
  if (!a.about || !a.value || !Number.isInteger(a.value)) return false
  const step = 10 ** String(a.value).match(/0*$/)[0].length
  return Math.abs(a.value - b) < step
}

// 答えの数字を、読んだ文にあるもの（supported）とないもの（missing）に分ける
function sortNumbers(answer, read) {
  const a = times(clean(answer).replace(/^\s*\d+[.)]\s+/gm, ' '))
  const r = times(clean(read))
  const missing = []
  const supported = []
  const seen = new Set()
  // 「2,673 メートル（2,673 m）」のような言い直しは 1 回だけ挙げる
  const miss = (key, raw) => {
    if (!seen.has(key)) missing.push(raw)
    seen.add(key)
  }
  let timesOk = 0
  for (const t of a.out) {
    const ok = r.out.some(
      (x) => x.at === t.at || ((!x.fixed || !t.fixed) && Math.abs(x.at - t.at) === 720),
    )
    if (ok) timesOk += 1
    else miss(`t${t.at % 720}`, t.raw)
  }
  const source = numbers(r.rest)
  const known = [...new Set(source.map((n) => n.value))]
  // 単位の言い換えを許すのは、どちらも長さ・広さ・重さのときだけ。円や人にも許すと、「10 人」が「1000 円」の裏づけになってしまう
  const metric = [...new Set(source.filter((n) => METRIC.test(n.unit)).map((n) => n.value))]
  const found = numbers(a.rest)
  const exact = (n) => known.some((k) => near(n.value, k))
  const inRead = (n) =>
    exact(n) ||
    (n.unit !== '年' && known.some((k) => rounds(n, k))) ||
    (METRIC.test(n.unit) && metric.some((k) => SCALES.some((s) => rounds(n, k * s)))) ||
    (/%|パーセント/.test(n.unit) && known.some((k) => k < 1 && rounds(n, k * 100))) ||
    // 「年間 365 日」は「年中無休」の言い換え
    n.raw === '365日'
  const ok = found.filter(inRead).map((n) => n.value)
  // 答えの中の、読んだ数どうしの計算（合計、差、比、割合）
  const derived = (n) =>
    ok.some((x, i) =>
      ok.some(
        (y, j) =>
          i !== j &&
          [x + y, x - y, x * y, y && x / y, y && (x / y) * 100].some((v) => v && rounds(n, v)),
      ),
    )
  for (const n of found) {
    const counted = Number.isInteger(n.value) && n.value <= SMALL && !/円|ドル|ユーロ|%|パーセント/.test(n.unit)
    if (counted || inRead(n) || derived(n)) supported.push(n.raw)
    else miss(n.value, n.raw)
  }
  return { missing, supported, timesOk, timesMissing: a.out.length - timesOk }
}

// 答えにあって、読んだ文にない数字。書かれたとおりの形で、重ならないように返す
export const unsupportedNumbers = (answer, read) => sortNumbers(answer, read).missing

// 聞かれた時刻や数が、読んだ文にないものばかりか（ページにない時刻を作った、など）
export function madeUpAnswer(question, answer, read) {
  const g = sortNumbers(answer, read)
  if (!g.missing.length) return false
  if (/何時|時間は|時間を|what time|hours/i.test(question) && g.timesMissing && !g.timesOk) return true
  return !lacksAmount(question, answer) && lacksAmount(question, g.supported.join(' '))
}

// 答えに書いてある式（634 − 332.6 = 301.4、3,777.24 ÷ 332.6 ≈ 11.37）を計算し直す。
// 合わないものを { text, right } で返す。書いてある桁までの四捨五入と切り捨ては合っているとみなす
export function wrongSums(answer) {
  const s = clean(answer)
    .replace(/\\times|\\cdot|[×✕]/g, '*')
    .replace(/\\div|÷/g, '/')
    .replace(/\\approx|\\fallingdotseq|≈|≒|≃/g, '=')
    .replace(/[−–—]/g, '-')
    .replace(/＋/g, '+')
    .replace(/\\(?:text|mathrm|mathbf)\{([^}]*)\}/g, '$1')
    .replace(/[\\{}$*]{2,}|[${}\\]/g, ' ')
  const NUM = '(\\d+(?:\\.\\d+)?)\\s*(?:メートル|キロ|円|%|km|cm|mm|kg|m|g|年|人|歳|本|倍)?'
  const re = new RegExp(`(^|[^\\d.+\\-*/=\\s])?\\s*${NUM}\\s*([+\\-*/])\\s*${NUM}\\s*=\\s*約?\\s*(-?\\d+(?:\\.\\d+)?)\\s*(%)?(?!\\s*[+\\-*/\\d])`, 'g')
  const out = []
  for (const m of s.matchAll(re)) {
    const before = s.slice(0, m.index + (m[1]?.length ?? 0)).trimEnd()
    // 「1 + 2 + 3 = 6」の途中から読まない
    if (/[+\-*/=]$/.test(before)) continue
    const [a, b, said] = [Number(m[2]), Number(m[4]), Number(m[5])]
    let right = m[3] === '+' ? a + b : m[3] === '-' ? a - b : m[3] === '*' ? a * b : b ? a / b : NaN
    if (m[6]) right *= 100
    if (!Number.isFinite(right)) continue
    const digits = m[5].split('.')[1]?.length ?? 0
    // 整数どうしの足し算・引き算・掛け算は丸めようがないので、ぴったり合うか見る
    const exact = m[3] !== '/' && !m[6] && Number.isInteger(right) && !digits
    if (Math.abs(right - said) < (exact ? 0.5 : 10 ** -digits + 1e-9)) continue
    out.push({ text: `${a} ${{ '*': '×', '/': '÷', '-': '−', '+': '+' }[m[3]]} ${b}`, said, right: String(Number(right.toFixed(Math.max(digits, 2)))) })
  }
  return out
}
