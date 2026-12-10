// ニュースの一覧。まず端末に残した一覧を出し、裏で新しいものを取る。どちらもなければ同梱の見本。
import { useCallback, useEffect, useState } from 'react'
import { fetchNews, loadCachedNews } from './fetchNews'
import { SAMPLE_ARTICLES } from './sampleArticles'

const SAMPLES = SAMPLE_ARTICLES.map((a) => ({
  id: `sample:${a.id}`,
  lang: a.lang,
  flag: a.flag,
  source: null,
  title: a.title,
  summary: a.body,
  link: '',
  time: null,
  sample: true,
}))

export function useNews() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setData(await fetchNews())
    } catch (e) {
      setError(e?.message ?? String(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let alive = true
    loadCachedNews().then((cached) => {
      if (alive && cached?.items?.length) setData((d) => d ?? { ...cached, cached: true })
    })
    refresh()
    return () => {
      alive = false
    }
  }, [refresh])

  const items = data?.items?.length ? data.items : error ? SAMPLES : []
  return {
    items,
    fetchedAt: data?.fetchedAt ?? null,
    usingSamples: !data?.items?.length && !!error,
    cached: !!data?.cached,
    loading,
    error,
    refresh,
  }
}
