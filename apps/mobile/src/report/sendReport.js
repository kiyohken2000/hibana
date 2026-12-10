// AI の生成物の通報を送る（Google Play の AI 生成コンテンツのポリシー）。
// 送り先は Hibana のサイトの /api/report（D1 の hibana_reports）。端末の ID は送らない。
import { Platform } from 'react-native'
import * as Device from 'expo-device'
import { LANDING_PAGE_URL } from '../utils/links'
import { APP_VERSION } from '../utils/appVersion'

export const REPORT_REASONS = [
  'offensive',
  'sexual',
  'dangerous',
  'wrong',
  'other',
]

// report: { screen, kind, reason, comment, output, input, model }
export async function sendReport({
  screen,
  kind = 'text',
  reason,
  comment,
  output,
  input,
  model,
}) {
  const res = await fetch(`${LANDING_PAGE_URL}/api/report`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      screen,
      kind,
      reason,
      comment: comment?.trim() || undefined,
      output,
      input,
      modelId: model?.id,
      modelRevision: model?.revision,
      appVersion: APP_VERSION,
      platform: `${Platform.OS} ${Device.osVersion ?? ''}`.trim(),
    }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok || !body.ok) throw new Error(body.error ?? `HTTP ${res.status}`)
  return body.id
}
