// 道具がネットに出るときの共通部分。
// Wikimedia や OpenStreetMap はアプリ名と連絡先（ここではリポジトリの URL）の入った User-Agent を求めている。
// 付けないと読み込みを断られることがある。
// https://foundation.wikimedia.org/wiki/Policy:Wikimedia_Foundation_User-Agent_Policy
// https://operations.osmfoundation.org/policies/nominatim/

import * as Application from 'expo-application'

export const USER_AGENT = `Hibana/${Application.nativeApplicationVersion ?? '1.0'} (https://github.com/kiyohken2000/hibana)`

const TIMEOUT_MS = 15000

export const toQuery = (params) =>
  Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&')

// 時間切れつきの fetch。name はエラーの文に出すサービス名
export async function fetchWith(url, { name, as = 'json', ...init } = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(url, {
      ...init,
      headers: { 'User-Agent': USER_AGENT, 'Api-User-Agent': USER_AGENT, ...(init.headers ?? {}) },
      signal: controller.signal,
    })
    if (res.status === 429) throw new Error(`${name} is busy right now. Try again later.`)
    if (!res.ok) {
      const err = new Error(`${name} answered ${res.status}.`)
      err.status = res.status
      throw err
    }
    return as === 'text' ? await res.text() : await res.json()
  } catch (e) {
    if (e?.name === 'AbortError') throw new Error(`${name} took too long to answer.`)
    throw e
  } finally {
    clearTimeout(timer)
  }
}
