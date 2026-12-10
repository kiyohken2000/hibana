// 仮のランディングページ。中身はあとで作る。
import { useEffect, useState } from 'react'
import { t } from '../i18n'

export default function Home() {
  const [health, setHealth] = useState(null)

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then(setHealth)
      .catch(() => setHealth({ ok: false }))
  }, [])

  return (
    <main className="page">
      <img className="icon" src="/icon.png" alt="" width="128" height="128" />
      <h1>Hibana</h1>
      <p className="tagline">{t('tagline')}</p>
      <p>{t('body')}</p>
      <p className="soon">{t('soon')}</p>
      <p>
        <a href="/rankings">{t('rankings')} →</a>
      </p>
      <footer>
        <a href="https://github.com/kiyohken2000/hibana">GitHub</a>
        <span className={`status ${health?.ok ? 'ok' : 'ng'}`}>
          API {health == null ? '…' : health.ok ? 'OK' : 'unavailable'}
        </span>
      </footer>
    </main>
  )
}
