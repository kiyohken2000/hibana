// スマホ操作の確かめカード（なんでも）。予定・リマインダー・タイマーを、押すまで実行しない。
// state: 'ask'（確かめ中）| 'working'（実行中）| 'running'（タイマーが動いている）| 'done' | 'cancelled' | 'failed'
import React, { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { colors, themed } from '../../theme'

const ICONS = { event: 'calendar', reminder: 'notifications', timer: 'timer' }
const TINTS = { event: '#ff3b30', reminder: '#ff9500', timer: '#5856d6' }

const pad = (n) => String(n).padStart(2, '0')
export const clock = (sec) => {
  const s = Math.max(0, Math.ceil(sec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`
}

// 「12月19日（金）10:00〜11:00」「Fri, Dec 19, 10:00–11:00」
export function whenLine(action, t, lang) {
  const locale = lang === 'ja' ? 'ja-JP' : 'en-US'
  const day = (d) =>
    lang === 'ja'
      ? `${d.getMonth() + 1}月${d.getDate()}日（${d.toLocaleDateString(locale, { weekday: 'short' })}）`
      : d.toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric' })
  const time = (d) => `${d.getHours()}:${pad(d.getMinutes())}`
  if (action.kind === 'event') {
    return action.allDay
      ? `${day(action.start)} ${t('action.allDay')}`
      : `${day(action.start)} ${time(action.start)}〜${time(action.end)}`
  }
  if (action.kind === 'reminder') return action.due ? `${day(action.due)} ${time(action.due)}` : t('action.noTime')
  if (action.kind === 'timer') return clock(action.seconds)
  return ''
}

function Countdown({ endsAt, onEnd }) {
  const [left, setLeft] = useState(() => (endsAt - Date.now()) / 1000)
  useEffect(() => {
    const id = setInterval(() => {
      const l = (endsAt - Date.now()) / 1000
      setLeft(l)
      if (l <= 0) {
        clearInterval(id)
        onEnd?.()
      }
    }, 250)
    return () => clearInterval(id)
  }, [endsAt]) // eslint-disable-line react-hooks/exhaustive-deps
  return <Text style={styles.countdown} testID="action-countdown">{clock(left)}</Text>
}

export default function ActionCard({ action, state, error, endsAt, t, lang, busy, onConfirm, onCancel, onStop, onTimerEnd }) {
  const kind = action.kind
  return (
    <View style={styles.card} testID={`action-card-${kind}`}>
      <View style={styles.head}>
        <View style={[styles.tile, { backgroundColor: TINTS[kind] }]}>
          <Ionicons name={ICONS[kind]} size={16} color={colors.white} />
        </View>
        <Text style={styles.kind}>{t(`action.kinds.${kind}`)}</Text>
      </View>
      {kind === 'timer' && state === 'running' ? (
        <Countdown endsAt={endsAt} onEnd={onTimerEnd} />
      ) : kind === 'timer' ? (
        <Text style={styles.countdown}>{whenLine(action, t, lang)}</Text>
      ) : (
        <>
          <Text style={styles.title} testID="action-title">{action.title}</Text>
          <Text style={styles.when} testID="action-when">{whenLine(action, t, lang)}</Text>
          {action.vague && <Text style={styles.note}>{t('action.vague')}</Text>}
        </>
      )}

      {state === 'ask' && (
        <View style={styles.buttons}>
          <Pressable
            testID="action-confirm"
            accessibilityRole="button"
            disabled={busy}
            onPress={onConfirm}
            style={({ pressed }) => [styles.button, styles.primary, (pressed || busy) && styles.pressed]}
          >
            <Text style={styles.primaryText}>{t(`action.confirm.${kind}`)}</Text>
          </Pressable>
          <Pressable
            testID="action-cancel"
            accessibilityRole="button"
            onPress={onCancel}
            style={({ pressed }) => [styles.button, styles.secondary, pressed && styles.pressed]}
          >
            <Text style={styles.secondaryText}>{t('action.cancel')}</Text>
          </Pressable>
        </View>
      )}
      {state === 'running' && (
        <Pressable
          testID="action-stop"
          accessibilityRole="button"
          onPress={onStop}
          style={({ pressed }) => [styles.button, styles.stop, pressed && styles.pressed]}
        >
          <Text style={styles.primaryText}>{t('action.stopTimer')}</Text>
        </Pressable>
      )}
      {state === 'working' && <ActivityIndicator style={styles.working} color={colors.purple} testID="action-working" />}
      {state === 'done' && (
        <Text style={styles.done} testID="action-done">
          <Ionicons name="checkmark-circle" size={15} /> {t(`action.done.${kind}`)}
        </Text>
      )}
      {state === 'cancelled' && <Text style={styles.note} testID="action-cancelled">{t('action.cancelled')}</Text>}
      {state === 'failed' && <Text style={styles.error}>⚠️ {error}</Text>}
    </View>
  )
}

const styles = themed((colors) => StyleSheet.create({
  card: { borderRadius: 16, backgroundColor: colors.fill, padding: 14, gap: 6, marginTop: 4, minWidth: 240 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tile: { width: 26, height: 26, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  kind: { fontSize: 13, fontWeight: '600', color: colors.grayPrimary },
  title: { fontSize: 18, fontWeight: '700', color: colors.black },
  when: { fontSize: 15, color: colors.black },
  note: { fontSize: 12, color: colors.grayPrimary, lineHeight: 17 },
  countdown: { fontSize: 40, fontWeight: '700', color: colors.black, fontVariant: ['tabular-nums'] },
  buttons: { flexDirection: 'row', gap: 8, marginTop: 6 },
  button: { minHeight: 40, borderRadius: 20, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  primary: { flex: 1, backgroundColor: colors.darkPurple },
  secondary: { backgroundColor: colors.iosFill },
  stop: { backgroundColor: colors.pink, marginTop: 6 },
  pressed: { opacity: 0.6 },
  primaryText: { color: colors.white, fontWeight: '600', fontSize: 15 },
  secondaryText: { color: colors.black, fontWeight: '600', fontSize: 15 },
  done: { fontSize: 14, fontWeight: '600', color: colors.success, marginTop: 4 },
  error: { fontSize: 13, color: colors.redSecondary, marginTop: 4 },
  working: { alignSelf: 'flex-start', marginTop: 6 },
}))
