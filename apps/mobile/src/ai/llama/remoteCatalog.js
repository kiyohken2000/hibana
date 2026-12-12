// モデルカタログを外（ランディングページの models.json）から取ってくる。
// - 起動時: 端末に保存してあるカタログが同梱のものより新しければ、それに入れ替える（loadSavedCatalog）
// - そのあと裏で取ってきて保存する（refreshCatalog）。入れ替えるのは次の起動から。使っている途中で一覧を変えないため
// - どのモデルを使うかは models.js の usableEntry が決める（機能レベル、Hugging Face の固定 URL）
import AsyncStorage from '@react-native-async-storage/async-storage'
import { LANDING_PAGE_URL } from '../../utils/links'
import { applyCatalog, BUNDLED_GENERATED_AT, usableEntry } from './models'

const KEY = '@hibana_model_catalog_v1'
const URL = `${LANDING_PAGE_URL}/models.json`
const TIMEOUT_MS = 10000

const newerThanBundled = (cat) =>
  typeof cat?.generatedAt === 'string' && cat.generatedAt > BUNDLED_GENERATED_AT

const looksValid = (cat) =>
  cat?.version === 2 && Array.isArray(cat.models) && cat.models.some(usableEntry)

export async function loadSavedCatalog() {
  try {
    const raw = await AsyncStorage.getItem(KEY)
    if (!raw) return false
    const cat = JSON.parse(raw)
    if (!looksValid(cat) || !newerThanBundled(cat)) return false
    return applyCatalog(cat)
  } catch {
    return false
  }
}

export async function refreshCatalog() {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(URL, { signal: controller.signal, headers: { 'Cache-Control': 'no-cache' } })
    if (!res.ok) return false
    const cat = await res.json()
    if (!looksValid(cat) || !newerThanBundled(cat)) return false
    await AsyncStorage.setItem(KEY, JSON.stringify(cat))
    return true
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}
