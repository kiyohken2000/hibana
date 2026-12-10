// 検証の結果を端末に残す（最新 200 件）。企画書に貼るときは画面からコピーする。
import AsyncStorage from '@react-native-async-storage/async-storage'

const KEY = '@hibana_lab_results_v1'
const MAX = 200

export async function loadLabResults() {
  try {
    const raw = await AsyncStorage.getItem(KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export async function addLabResult(result) {
  const list = await loadLabResults()
  const next = [result, ...list].slice(0, MAX)
  await AsyncStorage.setItem(KEY, JSON.stringify(next))
  return next
}

export async function clearLabResults() {
  await AsyncStorage.removeItem(KEY)
}
