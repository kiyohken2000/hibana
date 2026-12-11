// モデルのダウンロード状態をアプリ全体で 1 つにまとめる。
// 画面を離れてもダウンロードは続き、モデルのタブと各画面のモデル選びが同じ状態を見る。
import { useEffect, useSyncExternalStore } from 'react'
import {
  deleteModel,
  downloadModel,
  getModelStatus,
} from './llama/download'
import { totalBytes } from './llama/models'

// id → { state, downloadedBytes, expectedBytes, error }
// state: 'unknown' | 'none' | 'partial' | 'downloading' | 'downloaded' | 'error'
const statuses = new Map()
const handles = new Map()
const listeners = new Set()
// useSyncExternalStore のために、変わるたびに新しい値を作る
let snapshot = {}
const PROGRESS_INTERVAL_MS = 300

function set(id, patch) {
  statuses.set(id, { ...(statuses.get(id) ?? {}), ...patch })
  snapshot = Object.fromEntries(statuses)
  listeners.forEach((l) => l())
}

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const getSnapshot = () => snapshot

export async function refreshStatus(model) {
  if (handles.has(model.id)) return
  try {
    const s = await getModelStatus(model)
    set(model.id, {
      state: s.downloaded ? 'downloaded' : s.downloadedBytes > 0 ? 'partial' : 'none',
      downloadedBytes: s.downloaded ? s.bytes : s.downloadedBytes,
      expectedBytes: totalBytes(model),
      error: null,
    })
  } catch (e) {
    set(model.id, { state: 'error', error: e?.message ?? String(e) })
  }
}

export const refreshAll = (models) => Promise.all(models.map(refreshStatus))

export async function startDownload(model) {
  if (handles.has(model.id)) return
  handles.set(model.id, null)
  set(model.id, { state: 'downloading', error: null, expectedBytes: totalBytes(model) })
  let lastEmit = 0
  try {
    const res = await downloadModel(
      model,
      ({ totalBytesWritten }) => {
        const now = Date.now()
        if (now - lastEmit < PROGRESS_INTERVAL_MS) return
        lastEmit = now
        set(model.id, { downloadedBytes: totalBytesWritten })
      },
      {
        onStart: (h) => {
          handles.set(model.id, h)
          // 始まる前に止めると言われていたら、ここで止める
          if (cancelSoon.delete(model.id)) h.cancel()
        },
      },
    )
    handles.delete(model.id)
    cancelSoon.delete(model.id)
    if (res.ok) {
      set(model.id, { state: 'downloaded', downloadedBytes: res.bytes })
    } else {
      await refreshStatus(model)
    }
  } catch (e) {
    handles.delete(model.id)
    console.warn(`[models] download failed (${model.id}):`, e?.message ?? e)
    await refreshStatus(model)
    set(model.id, { state: 'error', error: e?.message ?? String(e) })
  }
}

// 途中までのデータは残し、次は続きから落とす
// 始まる途中（handle がまだない）なら、始まったところで止める
const cancelSoon = new Set()
export async function pauseDownload(model) {
  if (!handles.has(model.id)) return
  const h = handles.get(model.id)
  if (h) await h.cancel()
  else cancelSoon.add(model.id)
}

export async function removeModel(model) {
  await pauseDownload(model)
  handles.delete(model.id)
  await deleteModel(model)
  await refreshStatus(model)
}

export const isDownloading = (id) => handles.has(id)

export function useModelStatuses(models) {
  const all = useSyncExternalStore(subscribe, getSnapshot)
  const key = models.map((m) => m.id).join(',')
  useEffect(() => {
    refreshAll(models)
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return all
}

export function useModelStatus(model) {
  const all = useSyncExternalStore(subscribe, getSnapshot)
  useEffect(() => {
    if (model) refreshStatus(model)
  }, [model?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  return model ? all[model.id] ?? { state: 'unknown' } : null
}

// どれか 1 つでもダウンロード中か（画面を消さないために使う）
const anyDownloading = () =>
  Object.values(snapshot).some((s) => s.state === 'downloading')
export function useAnyDownloading() {
  return useSyncExternalStore(subscribe, anyDownloading)
}
