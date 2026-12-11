// 外観（ライト / ダーク）。設定は「端末に合わせる」「ライト」「ダーク」の 3 つ。
// 組が替わったら下をまるごと作り直して、themed() の見た目と colors を新しい組で読み直させる。
// 作り直すと画面の中の状態（チャットの履歴など）は消えるが、どの画面にいたかは Navigation が覚えている。
import React, { Fragment, useEffect, useState } from 'react'
import { Appearance, AppState } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { StatusBar } from 'expo-status-bar'
import { setColorScheme } from './colors'

const KEY = '@hibana_appearance_v1'
export const APPEARANCES = ['system', 'light', 'dark']

let pref = null // 'system' | 'light' | 'dark'
const listeners = new Set()

async function loadPref() {
  if (pref) return pref
  try {
    const v = await AsyncStorage.getItem(KEY)
    pref = APPEARANCES.includes(v) ? v : 'system'
  } catch {
    pref = 'system'
  }
  return pref
}

// 設定の画面から使う。[いまの設定, 変える関数]
export function useAppearanceSetting() {
  const [value, setValue] = useState(pref ?? 'system')
  useEffect(() => {
    let alive = true
    loadPref().then((v) => alive && setValue(v))
    listeners.add(setValue)
    return () => {
      alive = false
      listeners.delete(setValue)
    }
  }, [])
  const set = (next) => {
    pref = next
    AsyncStorage.setItem(KEY, next).catch(() => {})
    listeners.forEach((l) => l(next))
  }
  return [value, set]
}

// 端末の外観。iOS はアプリが裏にいる間、スナップショットのために外観を行き来させるので、
// 前にいるときだけ読み取る
function useSystemScheme() {
  const [scheme, setScheme] = useState(Appearance.getColorScheme() ?? 'light')
  useEffect(() => {
    const read = () => {
      if (AppState.currentState === 'active')
        setScheme(Appearance.getColorScheme() ?? 'light')
    }
    const a = Appearance.addChangeListener(read)
    const s = AppState.addEventListener('change', read)
    return () => {
      a.remove()
      s.remove()
    }
  }, [])
  return scheme
}

export default function ThemeProvider({ children }) {
  const [value, setValue] = useState(pref)
  const system = useSystemScheme()

  useEffect(() => {
    let alive = true
    loadPref().then((v) => alive && setValue(v))
    listeners.add(setValue)
    return () => {
      alive = false
      listeners.delete(setValue)
    }
  }, [])

  // ネイティブの部品（アラート、キーボード、日付の選択など）も合わせる。
  // 「端末に合わせる」のときは上書きを外す（外さないと端末の外観が読めなくなる）
  useEffect(() => {
    if (!value) return
    Appearance.setColorScheme(value === 'system' ? 'unspecified' : value)
  }, [value])

  if (!value) return null
  const scheme = value === 'system' ? system : value
  // 子を描く前に組を替える（子の themed() と colors はこの値で読む）
  setColorScheme(scheme)
  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Fragment key={scheme}>{children}</Fragment>
    </>
  )
}
