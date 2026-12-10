// 仮のランディングページ。中身はあとで作る。
import { useEffect, useState } from 'react'

const TEXT = {
  en: {
    tagline: 'Try open-weight AI models on your own phone.',
    body: 'See for yourself how fast and how smart they really are. Everything runs on the device.',
    soon: 'Coming soon to iOS and Android.',
  },
  ja: {
    tagline: 'オープンな AI モデルを、自分のスマホで試す。',
    body: '本当にどれくらい速くて賢いのかを、自分の端末で確かめられます。処理はすべて端末の中で行います。',
    soon: 'iOS と Android で準備中です。',
  },
}

const lang = navigator.language?.startsWith('ja') ? 'ja' : 'en'

export default function App() {
  const t = TEXT[lang]
  const [health, setHealth] = useState(null)

  useEffect(() => {
    document.documentElement.lang = lang
    fetch('/api/health')
      .then((r) => r.json())
      .then(setHealth)
      .catch(() => setHealth({ ok: false }))
  }, [])

  return (
    <main className="page">
      <img className="icon" src="/icon.png" alt="" width="128" height="128" />
      <h1>Hibana</h1>
      <p className="tagline">{t.tagline}</p>
      <p>{t.body}</p>
      <p className="soon">{t.soon}</p>
      <footer>
        <a href="https://github.com/kiyohken2000/hibana">GitHub</a>
        <span className={`status ${health?.ok ? 'ok' : 'ng'}`}>
          API {health == null ? '…' : health.ok ? 'OK' : 'unavailable'}
        </span>
      </footer>
    </main>
  )
}
