// 通信できるかどうか。機内モードかどうかではなく、つながるかで見る（機内モードでも Wi-Fi は使える）。
import { getNetworkStateAsync, useNetworkState } from 'expo-network'

const off = (s) => s?.isConnected === false || s?.isInternetReachable === false

// 分からないときは「つながる」とみなす（使えるものを止めないように）
export async function isOffline() {
  try {
    return off(await getNetworkStateAsync())
  } catch {
    return false
  }
}

export const useOffline = () => off(useNetworkState())

// 電波はあるのにつながらないこと（災害時の混雑など）があるので、実際に通信してみる。
// 相手は、調べものでいつも使う Wikipedia。返事があれば内容は問わない
const PROBE_URL = 'https://ja.wikipedia.org/favicon.ico'
const PROBE_MS = 4000

export async function canReachNetwork() {
  if (await isOffline()) return false
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), PROBE_MS)
  try {
    await fetch(PROBE_URL, { method: 'HEAD', cache: 'no-store', signal: controller.signal })
    return true
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}
