// ジャンルごとに最後に選んだモデルを覚えておく
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useCallback, useEffect, useState } from 'react'

const KEY = '@hibana_selected_models_v1'

let cache = null

// 画面をまたいで同じ覚え方をするようにしたときの、前の覚え方。新しい方がまだ無ければ引き継ぐ
// chat: 「話す」「調べもの」「絵を描く（英語の説明）」「なんでも」の会話。translate: 「訳す」と「なんでも」の翻訳
const OLD_KEYS = { chat: ['text+vlm', 'text'], translate: ['translate+text'] }

async function load() {
  if (cache) return cache
  try {
    cache = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}') ?? {}
  } catch {
    cache = {}
  }
  Object.entries(OLD_KEYS).forEach(([key, olds]) => {
    if (cache[key] != null) return
    const old = olds.map((k) => cache[k]).find((v) => v != null)
    if (old != null) cache = { ...cache, [key]: old }
  })
  return cache
}

// 同じ覚え方を使っている画面（開いたまま残っているタブの画面も）に、選び直したことを知らせる
const listeners = new Map() // key -> Set<(id) => void>
const notify = (key, id) => listeners.get(key)?.forEach((fn) => fn(id))

// 返り値の 3 つ目は、自分で選んだことがあるか（ないときは fallbackId を返している）
// alsoKeys: 選んだとき、ほかの覚え方にも同じモデルを書く（「調べもの」で選んだモデルを「なんでも」の会話にも）
export function useSelectedModelId(genre, fallbackId, { alsoKeys } = {}) {
  const [id, setId] = useState(cache?.[genre] ?? null)
  const [chosen, setChosen] = useState(cache?.[genre] != null)
  useEffect(() => {
    let alive = true
    load().then((c) => {
      if (!alive) return
      setId(c[genre] ?? fallbackId ?? null)
      setChosen(c[genre] != null)
    })
    const onChange = (nextId) => {
      setId(nextId)
      setChosen(true)
    }
    if (!listeners.has(genre)) listeners.set(genre, new Set())
    listeners.get(genre).add(onChange)
    return () => {
      alive = false
      listeners.get(genre)?.delete(onChange)
    }
  }, [genre, fallbackId])
  const select = useCallback(
    async (nextId) => {
      const c = await load()
      const keys = [genre, ...(alsoKeys ?? [])]
      cache = { ...c, ...Object.fromEntries(keys.map((k) => [k, nextId])) }
      AsyncStorage.setItem(KEY, JSON.stringify(cache)).catch(() => {})
      keys.forEach((k) => notify(k, nextId))
    },
    [genre, alsoKeys?.join(',')], // eslint-disable-line react-hooks/exhaustive-deps
  )
  return [id, select, chosen]
}
