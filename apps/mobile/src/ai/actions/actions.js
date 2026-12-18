// スマホ操作（なんでも）: 予定を入れる、リマインダー、タイマー、予定を見る。
// モデルには「どの操作か」と「件名」だけを選ばせ、日時はアプリが文から読む（when.js）。
// 実行する前に、画面で確かめてもらう（予定を見るのは読むだけなので、そのまま出す）。
import { addDays, fromArgs, parseDuration, parseWhen, startOfDay } from './when'
import { parseLooseToolCalls, resolveToolName } from '../agent/repair'
import { parseArgsLoose } from '../agent/args'

export const ACTION_TOOL_NAMES = ['add_event', 'add_reminder', 'set_timer', 'show_events']

export const ACTION_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'add_event',
      description: "Add an event to the user's calendar.",
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Short title of the event, without the date or time. For example 歯医者' },
          date: { type: 'string', description: 'YYYY-MM-DD' },
          time: { type: 'string', description: 'Start time as HH:MM, 24-hour. Leave out for an all-day event.' },
          minutes: { type: 'number', description: 'Length in minutes. 60 if not given.' },
        },
        required: ['title'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'add_reminder',
      description: 'Add a reminder that alerts the user at a time.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'What to remind, without the date or time. For example 燃えないゴミを出す' },
          date: { type: 'string', description: 'YYYY-MM-DD' },
          time: { type: 'string', description: 'HH:MM, 24-hour' },
        },
        required: ['title'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'set_timer',
      description: 'Start a countdown timer.',
      parameters: {
        type: 'object',
        properties: {
          minutes: { type: 'number' },
          seconds: { type: 'number' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'show_events',
      description: "Show the events in the user's calendar for a day or a week.",
      parameters: {
        type: 'object',
        properties: {
          date: { type: 'string', description: 'First day, YYYY-MM-DD. Today if not given.' },
          days: { type: 'number', description: 'How many days. 1 if not given.' },
        },
      },
    },
  },
]

const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function actionSystem(now = new Date()) {
  const weekday = now.toLocaleDateString('en-US', { weekday: 'long' })
  return [
    "You operate the phone's calendar, reminders and timer for the user.",
    '- Call exactly one tool. Do not answer in text.',
    '- add_event for plans and appointments, add_reminder for "remind me" or "tell me at", set_timer for a countdown, show_events to see the schedule.',
    '- Write the title in the language of the user, short, and without the date or time words.',
    `- Today is ${weekday}, ${iso(now)}. The time now is ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}.`,
  ].join('\n')
}

// 文の中で、スマホ操作だと分かる言い方（振り分けのモデルに聞かずに操作へ回す）
const ACTION_WORDS =
  /カレンダー|リマインド|リマインダ|タイマー|予定(を|に)?(入れ|追加|登録)|予定(は|ある|を教え|を見せ|ってある)|(\d+|[一二三四五六七八九十]+)\s*(分|秒|時間)\s*(測|計|はか)|(\d+|[一二三四五六七八九十]+)\s*(分|秒|時間)(後に|たったら|経ったら).*(教え|知らせ|呼ん|鳴ら|リマインド)|remind me|set (a |an )?timer|timer for|my (calendar|schedule)|add .+ to (my )?calendar|what('s| is) on (my )?(calendar|schedule)/i

// 「明日10時に歯医者って入れて」のように、日時と「入れて」があるもの
const WHEN_AND_ADD =
  /(明後日|あさって|明日|あした|今日|今夜|来週|今週|再来週|[0-9０-９一二三四五六七八九十]+\s*(月|日|時)|[日月火水木金土]曜).*(入れて|入れといて|入れておいて|追加して|登録して|メモして)/

export const needsAction = (text) => ACTION_WORDS.test(String(text ?? '')) || WHEN_AND_ADD.test(String(text ?? ''))

// 件名がないときに、文から日時と頼みの言葉を除いて作る
function titleFromText(text) {
  return String(text ?? '')
    .replace(/(って|と|を|に)?\s*(カレンダーに|予定に)?\s*(入れて|追加して|登録して|リマインドして|教えて|知らせて)(ください|下さい|ね|よ)?[。.!！]*$/u, '')
    .replace(/(明後日|あさって|明日|あした|今日|今夜|今晩|今朝|来週|今週|再来週)の?/g, '')
    .replace(/[0-9０-９]+\s*(月|日|時|分|秒)(半|後)?(に|から|の)?/g, '')
    .replace(/[日月火水木金土]曜日?の?/g, '')
    .replace(/(午前|午後|朝|昼|夕方|夜)の?/g, '')
    .replace(/^(に|から|の|、|\s)+|(に|を|の|、|\s)+$/g, '')
    .trim()
}

// 生成の結果からモデルの呼び出しを 1 つ取る（書式どおりでなければ本文から拾う）
function firstCall(res) {
  const native = res?.toolCalls ?? res?.tool_calls ?? []
  const call = native[0] ?? parseLooseToolCalls(res?.text ?? '', ACTION_TOOL_NAMES)[0]
  if (!call) return null
  const name = resolveToolName(call.function?.name, ACTION_TOOL_NAMES)
  if (!name) return null
  return { name, args: parseArgsLoose(call.function?.arguments) ?? {} }
}

// モデルの呼び出しと元の文から、確かめてもらう操作を作る。分からなければ null
// { kind: 'event' | 'reminder' | 'timer' | 'agenda', title, start, end, allDay, due, seconds, from, to }
export function buildAction(res, said, now = new Date()) {
  const call = firstCall(res)
  if (!call) return null
  const a = call.args
  const when = parseWhen(said, now)
  const fromModel = fromArgs(a.date, a.time)
  // 文から読めた日付と時刻を先に使う
  const date = when.date ?? fromModel.date
  const time = when.time ?? fromModel.time
  const title = String(a.title ?? '').trim() || titleFromText(said)
  if (call.name === 'set_timer') {
    const seconds = parseDuration(said) ?? Math.round((Number(a.minutes) || 0) * 60 + (Number(a.seconds) || 0))
    return seconds > 0 && seconds <= 24 * 3600 ? { kind: 'timer', seconds } : null
  }
  if (call.name === 'show_events') {
    const from = startOfDay(date ?? now)
    const days = when.range ?? (Number(a.days) > 0 ? Math.min(Number(a.days), 31) : 1)
    return { kind: 'agenda', from, to: addDays(from, days) }
  }
  if (!title) return null
  if (call.name === 'add_reminder') {
    const day = date ?? startOfDay(now)
    const due = time ? new Date(day.getFullYear(), day.getMonth(), day.getDate(), time.h, time.mi) : null
    return { kind: 'reminder', title, due, vague: !!time?.vague }
  }
  // add_event
  const day = date ?? startOfDay(now)
  if (!time) return { kind: 'event', title, start: day, end: addDays(day, 1), allDay: true }
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), time.h, time.mi)
  const minutes = Number(a.minutes) > 0 && Number(a.minutes) <= 24 * 60 ? Number(a.minutes) : 60
  return { kind: 'event', title, start, end: new Date(start.getTime() + minutes * 60e3), allDay: false, vague: !!time.vague }
}
