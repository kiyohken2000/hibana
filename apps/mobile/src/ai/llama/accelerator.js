// 設定の「NPU を使う」（Android だけ、試験的）。
// オンにすると initLlama に devices: ['HTP*'] を渡して、Snapdragon の Hexagon NPU で動かす。
// HTP*  は llama.rn が使える HTP に置き換える。NPU のない端末では空になり、いつもどおり GPU か CPU で動く。
// iPhone は llama.cpp が Neural Engine に対応していないので、この設定は出さない。
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useEffect, useState } from 'react'
import { Platform } from 'react-native'
import * as Device from 'expo-device'
import { filesOfRole } from './models'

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

// メモリより大きい MoE（35B-A3B など）の読み込み設定。
// 全部を GPU に載せると、iOS の GPU が使える量（12GB の iPhone Air で約 8.6GB）を超えて、
// 最初の計算が Insufficient Memory で失敗し、返事が空になる。
// そこで専門家の重みを全層 CPU 側に置く（n_cpu_moe）。mmap なので、使った専門家だけがストレージから読まれる。
// 残り（注意の計算、共有の専門家など）は GPU のまま。専門家を CPU で計算するので、スレッドも増やす
// （llama.rn の iOS の既定は高性能コアの半分で、iPhone Air だと 1 になる）。
const LARGE_MOE_RAM_SHARE = 0.5
const LARGE_MOE_N_CPU_MOE = 128 // 全層。層の数より大きくてよい
const LARGE_MOE_N_THREADS = 4

// iOS だけ。Android は原因を確かめておらず、llama.rn の既定のスレッド数（6）も変えたくない
export function isLargeMoe(model, ramBytes = Device.totalMemory) {
  if (Platform.OS !== 'ios' || !model?.moe || !ramBytes) return false
  const bytes = filesOfRole(model, 'model').reduce((sum, f) => sum + (f.bytes ?? 0), 0)
  return bytes > ramBytes * LARGE_MOE_RAM_SHARE
}

export function largeMoeParams(model) {
  return isLargeMoe(model)
    ? { n_cpu_moe: LARGE_MOE_N_CPU_MOE, n_threads: LARGE_MOE_N_THREADS }
    : {}
}
