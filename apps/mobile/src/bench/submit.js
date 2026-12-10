// 計測結果の登録（企画書の「結果の登録と比較」）。送り先は Hibana のサイトの /api/results（D1 の hibana_bench_results）。
// - アカウントはない。端末ごとの秘密（ownerToken）を SecureStore に置き、自分の結果を消すときだけ使う
// - 送るのは数値と環境だけ。プロンプトや出力の中身は、もともと結果に入っていない
import * as Crypto from 'expo-crypto'
import * as SecureStore from 'expo-secure-store'
import { LANDING_PAGE_URL } from '../utils/links'

const TOKEN_KEY = 'hibana_owner_token_v1'

async function ownerToken() {
  let token = await SecureStore.getItemAsync(TOKEN_KEY)
  if (!token) {
    token = [...Crypto.getRandomBytes(32)]
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
    await SecureStore.setItemAsync(TOKEN_KEY, token)
  }
  return token
}

// 送る中身。手元だけの欄（履歴の id、登録の記録）は外す。同意の画面にもこれをそのまま見せる
export function payloadOf(result) {
  const { id: _id, submitted: _submitted, ...rest } = result
  return rest
}

export const resultUrl = (id) => `${LANDING_PAGE_URL}/r/${id}`

async function call(path, init) {
  const res = await fetch(`${LANDING_PAGE_URL}${path}`, init)
  const body = await res.json().catch(() => ({}))
  if (!res.ok || !body.ok) throw new Error(body.error ?? `HTTP ${res.status}`)
  return body
}

// 返り値: { id, at }
export async function submitResult(result) {
  const body = await call('/api/results', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      ownerToken: await ownerToken(),
      result: payloadOf(result),
    }),
  })
  return { id: body.id, at: Date.now() }
}

export async function withdrawResult(remoteId) {
  await call(`/api/results/${remoteId}`, {
    method: 'DELETE',
    headers: { 'x-owner-token': await ownerToken() },
  })
}
