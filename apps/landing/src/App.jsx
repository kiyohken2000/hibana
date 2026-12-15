// 道案内。Pages は知らないパスにも index.html を返すので、ここで振り分ける
import { useEffect } from 'react'
import { lang } from './i18n'
import Home from './pages/Home'
import Privacy from './pages/Privacy'
import Terms from './pages/Terms'
import Rankings from './pages/Rankings'
import Result from './pages/Result'
import Models from './pages/Models'
import Download from './pages/Download'

export default function App() {
  useEffect(() => {
    document.documentElement.lang = lang
  }, [])
  const path = location.pathname.replace(/\/+$/, '') || '/'
  const m = path.match(/^\/r\/([0-9a-f]{16})$/)
  if (m) return <Result id={m[1]} />
  if (path === '/rankings') return <Rankings />
  if (path === '/models') return <Models />
  if (path === '/download') return <Download />
  if (path === '/privacy') return <Privacy />
  if (path === '/terms') return <Terms />
  return <Home />
}
