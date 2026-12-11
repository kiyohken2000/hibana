// 機種名、OS、搭載メモリ。設定の「この端末」と「測る」の一行に出す。
import * as Device from 'expo-device'

// 端末が返すメモリは表記より少し少ない（iOS は約 9 割、Android も OS の取り分を引いた値）。
// 売られている容量に丸めて見せる。
const RAM_CLASSES_GB = [1, 1.5, 2, 3, 4, 6, 8, 10, 12, 16, 18, 20, 24, 32, 48, 64]

export function nominalRamGB(bytes = Device.totalMemory) {
  if (!bytes) return null
  const gb = bytes / 1024 ** 3
  return RAM_CLASSES_GB.find((c) => c >= gb) ?? Math.ceil(gb)
}

export function getDeviceInfo() {
  return {
    model: Device.modelName ?? Device.modelId ?? null,
    os: `${Device.osName ?? ''} ${Device.osVersion ?? ''}`.trim() || null,
    ramGB: nominalRamGB(),
    isDevice: Device.isDevice !== false,
  }
}

// 「iPhone 16 Pro · iOS 26.1 · 8 GB」
export function deviceSummary(info = getDeviceInfo()) {
  return [info.model, info.os, info.ramGB && `${info.ramGB} GB`]
    .filter(Boolean)
    .join(' · ')
}
