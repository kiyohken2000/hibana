// ジャンルごとに最後に選んだモデルを覚えておく
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useCallback, useEffect, useState } from 'react'

const KEY = '@hibana_selected_models_v1'

let cache = null

async function load() {
  if (cache) return cache
  try {
    cache = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}') ?? {}
  } catch {
    cache = {}
  }
  return cache
}

export function useSelectedModelId(genre, fallbackId) {
  const [id, setId] = useState(cache?.[genre] ?? null)
  useEffect(() => {
    let alive = true
    load().then((c) => {
      if (alive) setId(c[genre] ?? fallbackId ?? null)
    })
    return () => {
      alive = false
    }
  }, [genre, fallbackId])
  const select = useCallback(
    async (nextId) => {
      setId(nextId)
      const c = await load()
      cache = { ...c, [genre]: nextId }
      AsyncStorage.setItem(KEY, JSON.stringify(cache)).catch(() => {})
    },
    [genre],
  )
  return [id, select]
}
