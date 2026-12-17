// モデル一覧: アプリが読むのと同じ /models.json を、種類ごとのセクションに分けて見せる。種類で絞り込み、名前で探せる。
// URL の ?genre=...&q=... をそのまま使うので、絞り込んだ一覧を共有できる。
import { useEffect, useMemo, useState } from 'react'
import { lang, t } from '../i18n'
import { fmtBytes } from '../format'
import { HOME } from '../site'

// アプリの「モデル」画面と同じ呼び名。ない種類はそのまま出す
const GENRES = {
  en: {
    text: 'Text generation',
    vlm: 'Vision (VLM)',
    omni: 'Omni (text, image, audio)',
    translate: 'Translation',
    stt: 'Speech to text',
    tts: 'Text to speech',
    'image-gen': 'Image generation',
    inpaint: 'Inpainting',
    decide: 'Decision',
    ocr: 'OCR',
    embed: 'Embedding',
    classify: 'Classification',
    guard: 'Safety guard',
    function: 'Function calling',
    svg: 'SVG drawing',
    segment: 'Segmentation',
    detect: 'Object detection',
    depth: 'Depth',
  },
  ja: {
    text: 'テキスト生成',
    vlm: '画像を読む（VLM）',
    omni: 'オムニ（文・画像・音声）',
    translate: '翻訳',
    stt: '文字起こし',
    tts: '読み上げ',
    'image-gen': '画像生成',
    inpaint: '消しゴム（インペイント）',
    decide: '意思決定',
    ocr: 'OCR',
    embed: '埋め込み',
    classify: '分類',
    guard: '見張り役',
    function: '関数呼び出し',
    svg: 'SVG で描く',
    segment: '切り抜き',
    detect: '物体検出',
    depth: '奥行き',
  },
}
// アプリの「モデル」画面に出るものだけ（apps/mobile/src/ai/catalogView.js の inApp と同じ条件）。
// 変えるときは両方そろえる
const EXECUTORCH_GENRES = ['stt', 'tts', 'image-gen']
const CATALOG_LEVEL = 2 // apps/mobile/src/ai/llama/models.js と同じ
// genres があれば、そのジャンルの欄にも出す（アプリでもその画面で選べる。Gemma 4 や Qwen4 QAT は画像も文章も）。
const genresOf = (m) => m.genres ?? [m.genre]

const inApp = (m) =>
  (m.engine === 'llama.rn' ||
    (m.engine === 'executorch' && EXECUTORCH_GENRES.includes(m.genre)) ||
    (m.engine === 'onnxruntime' && m.genre === 'tts') ||
    (m.engine === 'irodori-cpu' && m.genre === 'tts')) &&
  !m.requiresPatch &&
  (!m.licenseAction || m.licenseAction === 'accept') &&
  !m.hidden &&
  (m.minLevel ?? 1) <= CATALOG_LEVEL
// アプリのモデル画面と同じ並び
const GENRE_ORDER = ['text', 'vlm', 'translate', 'stt', 'tts', 'image-gen', 'decide', 'ocr', 'embed', 'classify', 'guard', 'function']
const genreRank = (g) => (GENRE_ORDER.includes(g) ? GENRE_ORDER.indexOf(g) : GENRE_ORDER.length)

const genreLabel = (g) => GENRES[lang][g] ?? g
const totalBytes = (m) => (m.files ?? []).reduce((s, f) => s + (f.bytes ?? 0), 0)
const hasVision = (m) => (m.files ?? []).some((f) => f.role === 'mmproj')

function readQuery() {
  const q = new URLSearchParams(location.search)
  return { genre: q.get('genre') ?? '', q: q.get('q') ?? '' }
}

export default function Models() {
  const [query, setQuery] = useState(readQuery)
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    const q = new URLSearchParams()
    if (query.genre) q.set('genre', query.genre)
    if (query.q) q.set('q', query.q)
    const s = q.toString()
    history.replaceState(null, '', `/models${s ? `?${s}` : ''}`)
  }, [query])

  useEffect(() => {
    fetch('/models.json', { cache: 'no-cache' })
      .then((r) => r.json())
      .then(setData)
      .catch((e) => setError(String(e)))
  }, [])

  const models = useMemo(() => (data?.models ?? []).filter(inApp), [data])
  const genres = useMemo(
    () => [...new Set(models.flatMap(genresOf))].sort((a, b) => genreRank(a) - genreRank(b)),
    [models],
  )
  const needle = query.q.trim().toLowerCase()
  const rows = models.filter(
    (m) =>
      (!query.genre || genresOf(m).includes(query.genre)) &&
      (!needle || `${m.displayName} ${m.repo ?? ''} ${m.id}`.toLowerCase().includes(needle)),
  )
  const set = (patch) => setQuery((q) => ({ ...q, ...patch }))

  return (
    <main className="page wide">
      <nav className="crumbs">
        <a href="/">{t('home')}</a>
      </nav>
      <h1 className="title">{t('models')}</h1>
      <p className="lead">{t('modelsLead', { n: data ? models.length : '—' })}</p>
      <p>
        <a href="/download">{HOME[lang].guideLink}</a>
      </p>

      <div className="filters">
        <select value={query.genre} onChange={(e) => set({ genre: e.target.value })} aria-label={t('genre')}>
          <option value="">{t('allGenres')}</option>
          {genres.map((g) => (
            <option key={g} value={g}>
              {genreLabel(g)}
            </option>
          ))}
        </select>
        <input
          className="search"
          type="search"
          value={query.q}
          placeholder={t('searchModels')}
          onChange={(e) => set({ q: e.target.value })}
          aria-label={t('searchModels')}
        />
        <span className="muted small">{t('modelsCount', { n: rows.length })}</span>
      </div>

      {error ? (
        <p className="muted">{t('failed', { e: error })}</p>
      ) : !data ? (
        <p className="muted">{t('loading')}</p>
      ) : (
        genres
          .filter((g) => rows.some((m) => genresOf(m).includes(g)))
          .map((g) => {
            const list = rows.filter((m) => genresOf(m).includes(g))
            return (
              <section key={g} id={g} className="genreSection">
                <h2 className="genreTitle">
                  {genreLabel(g)} <span className="muted small">{list.length}</span>
                </h2>
                <div className="tableWrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>{t('model')}</th>
                        <th className="num">{t('size')}</th>
                        <th className="num">{t('minRam')}</th>
                        <th>{t('license')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {list.map((m) => (
                        <tr key={m.id}>
                          <td>
                            {m.repo ? (
                              <a href={`https://huggingface.co/${m.repo}`} target="_blank" rel="noopener noreferrer">
                                {m.displayName}
                              </a>
                            ) : (
                              m.displayName
                            )}
                            {hasVision(m) && <span className="tag">{t('visionTag')}</span>}
                            {m.thinking && <span className="tag">{t('thinkingTag')}</span>}
                            <div className="sub">{m.note?.[lang] ?? m.note?.en}</div>
                            <div className="sub">{[m.repo, m.engine].filter(Boolean).join(' · ')}</div>
                          </td>
                          <td className="num">{fmtBytes(totalBytes(m))}</td>
                          <td className="num">{m.minRamGB ? `${m.minRamGB} GB` : '—'}</td>
                          <td className="small">{m.license}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )
          })
      )}
      <p className="muted">{t('modelsNote')}</p>
    </main>
  )
}
