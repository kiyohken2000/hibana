// 設定の「NPU を使う」（Android だけ、試験的）。
// オンにすると initLlama に devices: ['HTP*'] を渡して、Snapdragon の Hexagon NPU で動かす。
// HTP*  は llama.rn が使える HTP に置き換える。NPU のない端末では空になり、いつもどおり GPU か CPU で動く。
// iPhone は llama.cpp が Neural Engine に対応していないので、この設定は出さない。
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useEffect, useState } from 'react'
import { Platform } from 'react-native'

const KEY = '@hibana_accelerator_v1'

export const NPU_SUPPORTED_PLATFORM = Platform.OS === 'android'

let current = { npu: false }
let loaded = null
const listeners = new Set()

function load() {
  if (!loaded) {
    loaded = AsyncStorage.getItem(KEY)
      .then((raw) => {
        current = { ...current, ...(JSON.parse(raw ?? '{}') ?? {}) }
      })
      .catch(() => {})
      .then(() => current)
  }
  return loaded
}
load()

export const getUseNpu = () => NPU_SUPPORTED_PLATFORM && !!current.npu

// initLlama に足す devices。NPU を使わないときは何も足さない（llama.rn の既定の選び方のまま）
export function npuDevices() {
  return getUseNpu() ? { devices: ['HTP*'] } : {}
}

// 読み込んだコンテキストが何で動いているか。'npu' | 'gpu' | 'cpu'
export function backendOf(ctx) {
  if ((ctx?.devices ?? []).some((d) => String(d).startsWith('HTP'))) return 'npu'
  return ctx?.gpu ? 'gpu' : 'cpu'
}

// 結果に付いた backend を表示用の文字に。古い結果は gpu だけ持っている
export function backendLabel(r) {
  const b = r?.backend ?? (r?.gpu ? 'gpu' : 'cpu')
  return b.toUpperCase()
}

export function useNpuSetting() {
  const [value, setValue] = useState(current.npu)
  useEffect(() => {
    let alive = true
    load().then(() => alive && setValue(current.npu))
    listeners.add(setValue)
    return () => {
      alive = false
      listeners.delete(setValue)
    }
  }, [])
  const set = (next) => {
    current = { ...current, npu: !!next }
    AsyncStorage.setItem(KEY, JSON.stringify(current)).catch(() => {})
    listeners.forEach((l) => l(current.npu))
  }
  return [value, set]
}
