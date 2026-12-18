// 「明日10時」「金曜の朝」「30分後」のような言い方を、日時に直す（スマホ操作で使う）。
// 日付の計算は小さいモデルが間違えやすいので、モデルには任せずアプリが決める。
// モデルの引数（YYYY-MM-DD、HH:MM）は、文から読めなかったときだけ使う。

const DAY_MS = 24 * 60 * 60 * 1000

const KANJI_DIGITS = { 〇: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }

// 全角数字と、十までの漢数字（「三分」「十五分」「二十分」）を半角に
export function normalizeDigits(text) {
  return String(text ?? '')
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[：]/g, ':')
    .replace(/[／]/g, '/')
    .replace(/([一二三四五六七八九]?)十([一二三四五六七八九]?)/g, (_, a, b) =>
      String((a ? KANJI_DIGITS[a] : 1) * 10 + (b ? KANJI_DIGITS[b] : 0)),
    )
    .replace(/[〇一二三四五六七八九](?=\s*(分|秒|時間|時|日|週間|か月|ヶ月))/g, (c) => String(KANJI_DIGITS[c]))
}

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)

const WEEKDAYS_JA = { 日: 0, 月: 1, 火: 2, 水: 3, 木: 4, 金: 5, 土: 6 }
const WEEKDAYS_EN = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 }

// 週は月曜はじまり
const mondayOf = (d) => addDays(startOfDay(d), -((d.getDay() + 6) % 7))

// 日付の部分。{ date, range? } / null
function findDate(text, now) {
  const today = startOfDay(now)
  const s = text
  let m
  if (/明後日|あさって|day after tomorrow/i.test(s)) return { date: addDays(today, 2) }
  if (/明日|あした|あす(?![か-ん])|tomorrow/i.test(s)) return { date: addDays(today, 1) }
  if (/今日|きょう|本日|今夜|今晩|今朝|today|tonight/i.test(s)) return { date: today }
  if ((m = s.match(/(\d+)\s*日後/)) || (m = s.match(/in\s+(\d+)\s+days?/i))) return { date: addDays(today, Number(m[1])) }
  if ((m = s.match(/(\d+)\s*週間後/)) || (m = s.match(/in\s+(\d+)\s+weeks?/i))) return { date: addDays(today, 7 * Number(m[1])) }
  // 月/日
  if ((m = s.match(/(\d{1,2})\s*月\s*(\d{1,2})\s*日/)) || (m = s.match(/(?<![\d/])(\d{1,2})\/(\d{1,2})(?![\d/])/))) {
    const month = Number(m[1]) - 1
    const day = Number(m[2])
    if (month >= 0 && month < 12 && day >= 1 && day <= 31) {
      let d = new Date(now.getFullYear(), month, day)
      if (d < today) d = new Date(now.getFullYear() + 1, month, day)
      return { date: d }
    }
  }
  // 曜日。「来週の金曜」は来週の週の金曜、「今週の金曜」は今週、ただの「金曜」はこれから来る金曜（今日は含まない）
  const ja = s.match(/(再来週|来週|今週)?\s*の?\s*([日月火水木金土])曜/)
  const en = s.match(/\b(next|this)?\s*(sun|mon|tue|wed|thu|fri|sat)[a-z]*day\b/i)
  if (ja || en) {
    const target = ja ? WEEKDAYS_JA[ja[2]] : WEEKDAYS_EN[en[2].toLowerCase()]
    const which = ja ? ja[1] : en[1]?.toLowerCase() === 'next' ? '来週' : en[1] ? '今週' : null
    const offset = (target + 6) % 7
    if (which === '来週') return { date: addDays(mondayOf(now), 7 + offset) }
    if (which === '再来週') return { date: addDays(mondayOf(now), 14 + offset) }
    if (which === '今週') return { date: addDays(mondayOf(now), offset) }
    const ahead = (target - now.getDay() + 7) % 7 || 7
    return { date: addDays(today, ahead) }
  }
  if (/再来週/.test(s)) return { date: addDays(mondayOf(now), 14), range: 7 }
  if (/来週|next week/i.test(s)) return { date: addDays(mondayOf(now), 7), range: 7 }
  if (/今週|this week/i.test(s)) return { date: today, range: 7 - ((now.getDay() + 6) % 7) }
  // 「25日」だけ（今月か、過ぎていれば来月）
  if ((m = s.match(/(?<![\d月])(\d{1,2})\s*日(?!後|間)/))) {
    const day = Number(m[1])
    if (day >= 1 && day <= 31) {
      let d = new Date(now.getFullYear(), now.getMonth(), day)
      if (d < today) d = new Date(now.getFullYear(), now.getMonth() + 1, day)
      return { date: d }
    }
  }
  return null
}

// 時刻の部分。{ h, mi } / null
function findTime(text) {
  const s = text
  let m
  if (/正午|noon/i.test(s)) return { h: 12, mi: 0 }
  const pmWord = /午後|夕方|夜|晩|今夜|今晩|\bpm\b|p\.m\./i.test(s)
  const amWord = /午前|朝|今朝|\bam\b|a\.m\./i.test(s)
  if ((m = s.match(/(\d{1,2}):(\d{2})/))) return fixHour(Number(m[1]), Number(m[2]), pmWord, amWord)
  if ((m = s.match(/(\d{1,2})\s*時\s*(半|(\d{1,2})\s*分)?(?!間)/))) {
    const mi = m[2] === '半' ? 30 : m[3] ? Number(m[3]) : 0
    return fixHour(Number(m[1]), mi, pmWord, amWord)
  }
  if ((m = s.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)/i))) {
    const pm = /p/i.test(m[3])
    let h = Number(m[1]) % 12
    if (pm) h += 12
    return { h, mi: Number(m[2] ?? 0) }
  }
  if ((m = s.match(/\bat\s+(\d{1,2})\b/i))) return fixHour(Number(m[1]), 0, pmWord, amWord)
  // 時刻の数字がないときの言葉
  if (/今朝|朝|morning/i.test(s)) return { h: 8, mi: 0, vague: true }
  if (/昼|lunch|midday/i.test(s)) return { h: 12, mi: 0, vague: true }
  if (/夕方|evening/i.test(s)) return { h: 17, mi: 0, vague: true }
  if (/今夜|今晩|夜|晩|tonight|night/i.test(s)) return { h: 20, mi: 0, vague: true }
  return null
}

// 「3時」は午後 3 時と読む（1〜6 時は、午前や朝と書いていなければ午後）
function fixHour(h, mi, pm, am) {
  if (h > 24 || mi > 59) return null
  let hour = h
  if (pm && hour < 12) hour += 12
  else if (!am && !pm && hour >= 1 && hour <= 6) hour += 12
  return { h: hour % 24, mi }
}

// 「30分後」「2時間後」「in 10 minutes」。いまから何ミリ秒後か / null
function findRelative(text) {
  const s = text
  let ms = 0
  let found = false
  const add = (re, unit) => {
    const m = s.match(re)
    if (m) {
      ms += Number(m[1]) * unit
      found = true
    }
  }
  if (!/後|たったら|経ったら|\bin\s+\d/i.test(s)) return null
  add(/(\d+)\s*時間(?=.*(後|たったら|経ったら))/, 3600e3)
  add(/(\d+)\s*分(?=.*(後|たったら|経ったら))/, 60e3)
  add(/(\d+)\s*秒(?=.*(後|たったら|経ったら))/, 1e3)
  add(/in\s+(\d+)\s*(?:hours?|hrs?)\b/i, 3600e3)
  add(/in\s+(?:\d+\s*(?:hours?|hrs?)\s*(?:and\s+)?)?(\d+)\s*(?:minutes?|mins?)\b/i, 60e3)
  return found && ms > 0 ? ms : null
}

// 文の中の日時。{ date: Date|null, time: {h,mi}|null, at: Date|null, range: 日数|null }
// at は日付と時刻がそろったときの日時（「30分後」もここ）
export function parseWhen(text, now = new Date()) {
  const s = normalizeDigits(text)
  const rel = findRelative(s)
  if (rel) {
    const at = new Date(now.getTime() + rel)
    return { date: startOfDay(at), time: { h: at.getHours(), mi: at.getMinutes() }, at, range: null, relative: true }
  }
  const d = findDate(s, now)
  const time = findTime(s)
  let date = d?.date ?? null
  // 時刻だけで日付がないときは、今日のその時刻（過ぎていれば明日）
  if (!date && time) {
    date = startOfDay(now)
    const at = new Date(date.getFullYear(), date.getMonth(), date.getDate(), time.h, time.mi)
    if (at <= now) date = addDays(date, 1)
  }
  const at = date && time ? new Date(date.getFullYear(), date.getMonth(), date.getDate(), time.h, time.mi) : null
  return { date, time, at, range: d?.range ?? null, relative: false }
}

// タイマーの長さ（秒）。「3分」「1分30秒」「90秒」「1時間」「5 minutes」 / null
export function parseDuration(text) {
  const s = normalizeDigits(text)
  let sec = 0
  let m
  if ((m = s.match(/(\d+)\s*時間(?!後)/))) sec += Number(m[1]) * 3600
  if ((m = s.match(/(\d+)\s*分(?!後)/))) sec += Number(m[1]) * 60
  if ((m = s.match(/(\d+)\s*秒(?!後)/))) sec += Number(m[1])
  if ((m = s.match(/(\d+)\s*(?:hours?|hrs?)\b/i))) sec += Number(m[1]) * 3600
  if ((m = s.match(/(\d+)\s*(?:minutes?|mins?)\b/i))) sec += Number(m[1]) * 60
  if ((m = s.match(/(\d+)\s*(?:seconds?|secs?)\b/i))) sec += Number(m[1])
  return sec > 0 ? sec : null
}

// モデルの引数（YYYY-MM-DD と HH:MM）を日時に。読めなければ null
export function fromArgs(date, time) {
  const dm = String(date ?? '').match(/(\d{4})-(\d{1,2})-(\d{1,2})/)
  const tm = String(time ?? '').match(/(\d{1,2}):(\d{2})/)
  const d = dm ? new Date(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3])) : null
  if (d && Number.isNaN(d.getTime())) return { date: null, time: null }
  const t = tm && Number(tm[1]) < 24 && Number(tm[2]) < 60 ? { h: Number(tm[1]), mi: Number(tm[2]) } : null
  return { date: d, time: t }
}

export const sameDay = (a, b) => !!a && !!b && startOfDay(a).getTime() === startOfDay(b).getTime()
export { startOfDay, addDays, DAY_MS }
