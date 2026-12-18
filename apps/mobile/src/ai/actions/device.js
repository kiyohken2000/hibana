// スマホ操作を実際に行う（確かめてもらった後だけ呼ぶ）。どれも端末の中だけで終わる。
// - 予定: expo-calendar（いつもの予定表に入れる）
// - リマインダー: iOS はリマインダー App、Android にはリマインダーがないので、通知つきの予定にする
// - タイマー: 画面で数えつつ、終わる時刻に通知を出す（アプリを閉じても鳴る）
import { Platform } from 'react-native'
import * as Calendar from 'expo-calendar/legacy'
import * as Notifications from 'expo-notifications'

export class PermissionError extends Error {
  constructor(what) {
    super(what)
    this.what = what
  }
}

async function ensureCalendar() {
  const { status } = await Calendar.requestCalendarPermissionsAsync()
  if (status !== 'granted') throw new PermissionError('calendar')
}

// 予定を入れる先。iOS は設定の「デフォルトカレンダー」、Android は書き込める本人のカレンダー
async function writableCalendarId() {
  if (Platform.OS === 'ios') {
    const def = await Calendar.getDefaultCalendarAsync().catch(() => null)
    if (def?.allowsModifications) return def.id
  }
  const list = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT)
  const ok = list.filter((c) => c.allowsModifications)
  const pick =
    ok.find((c) => c.isPrimary) ??
    ok.find((c) => c.accessLevel === Calendar.CalendarAccessLevel.OWNER && c.isVisible !== false) ??
    ok[0]
  if (!pick) throw new Error('no-calendar')
  return pick.id
}

const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

export async function addEvent({ title, start, end, allDay }) {
  await ensureCalendar()
  const calendarId = await writableCalendarId()
  return Calendar.createEventAsync(calendarId, {
    title,
    startDate: start,
    endDate: end,
    allDay: !!allDay,
    timeZone: timeZone(),
  })
}

export async function addReminder({ title, due }) {
  if (Platform.OS === 'ios') {
    const { status } = await Calendar.requestRemindersPermissionsAsync()
    if (status !== 'granted') throw new PermissionError('reminders')
    // calendarId に null を渡すと、いつものリストに入る
    return Calendar.createReminderAsync(null, {
      title,
      ...(due ? { dueDate: due, startDate: due, alarms: [{ relativeOffset: 0 }] } : {}),
      timeZone: timeZone(),
    })
  }
  // Android: その時刻に通知が鳴る 15 分の予定にする（時刻がなければ今日の終日の予定）
  await ensureCalendar()
  const calendarId = await writableCalendarId()
  const start = due ?? new Date(new Date().setHours(0, 0, 0, 0))
  return Calendar.createEventAsync(calendarId, {
    title,
    startDate: start,
    endDate: due ? new Date(start.getTime() + 15 * 60e3) : new Date(start.getTime() + 24 * 3600e3),
    allDay: !due,
    alarms: due ? [{ relativeOffset: 0 }] : [],
    timeZone: timeZone(),
  })
}

// その期間の予定。{ title, start, end, allDay } の配列（始まる順）
export async function listEvents(from, to) {
  await ensureCalendar()
  const cals = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT)
  const ids = cals.filter((c) => c.isVisible !== false).map((c) => c.id)
  if (!ids.length) return []
  const events = await Calendar.getEventsAsync(ids, from, to)
  return events
    .map((e) => ({ title: e.title || '', start: new Date(e.startDate), end: new Date(e.endDate), allDay: !!e.allDay }))
    .sort((a, b) => a.start - b.start)
}

let handlerSet = false
// アプリを開いているときも、タイマーの通知を出して音を鳴らす
function showWhileOpen() {
  if (handlerSet) return
  handlerSet = true
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  })
}

// タイマー。終わる時刻に通知を出す。戻り値の id で取り消せる。
// 通知を許可されなくても、画面のタイマーは動かす（そのときは null）
export async function startTimer({ seconds, title, body }) {
  showWhileOpen()
  const perm = await Notifications.requestPermissionsAsync().catch(() => null)
  if (!perm?.granted) return null
  return Notifications.scheduleNotificationAsync({
    content: { title, body, sound: true },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: Math.max(1, Math.round(seconds)) },
  })
}

export async function cancelTimer(id) {
  if (id) await Notifications.cancelScheduledNotificationAsync(id).catch(() => {})
}
