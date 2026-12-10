// 端末の状態（アプリのメモリ、使える残りメモリ、電池、温度）を読む。
// 検証画面で、読み込みや生成の前後に取る。ネイティブがない環境（Web など）では null を返す。
import { requireOptionalNativeModule } from 'expo-modules-core'

const Native = requireOptionalNativeModule('DeviceStats')

// {
//   appMemoryBytes:     アプリが使っているメモリ（iOS は phys_footprint、Android は PSS の合計）
//   availableMemoryBytes: iOS はアプリが強制終了されずに使える残り（os_proc_available_memory）、
//                        Android は端末全体の空き（MemoryInfo.availMem）
//   batteryLevel:       0〜1。読めないときは -1
//   charging:           充電中か
//   thermalState:       'nominal' | 'fair' | 'serious' | 'critical' | 'unknown'
// }
export function getDeviceStats() {
  if (!Native) return null
  try {
    return Native.getStats()
  } catch {
    return null
  }
}

export const isAvailable = !!Native
