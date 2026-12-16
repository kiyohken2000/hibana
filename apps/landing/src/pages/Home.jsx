// トップ（ランディングページ）。構成は Priveat のランディングを下敷きにした
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { lang } from '../i18n'
import SpeedDemo from '../SpeedDemo'
import { HOME, LINKS } from '../site'

const T = HOME[lang]
const [tryIt, research, measure, compare, models] = T.features

// スクリーンショットの拡大。FeedOwn のランディングと同じく、暗い背景に画面いっぱいで出す。
// 拡大した画像も背景も、タップすると元に戻る（Esc キーでも閉じる）
const ZoomContext = createContext(() => {})

// dialog に任せると、Esc で閉じる・フォーカスを閉じ込める・閉じたら元のボタンに戻す、がそろう
function Lightbox({ shot, onClose }) {
  const ref = useRef(null)
  useEffect(() => {
    ref.current.showModal()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
    }
  }, [])
  return (
    <dialog ref={ref} className="lightbox" aria-label={shot.caption} onClose={onClose}>
      <button type="button" onClick={() => ref.current.close()} aria-label={T.close}>
        <img src={shot.src} alt={shot.caption} width="552" height="1200" />
      </button>
    </dialog>
  )
}

// まだ置いていないスクリーンショットは、本番では隠し、開発中だけ枠を出す
function Shot({ src, caption }) {
  const [missing, setMissing] = useState(false)
  const zoom = useContext(ZoomContext)
  if (missing && !import.meta.env.DEV) return null
  return (
    <figure className="shot">
      {missing ? (
        <div className="shotMissing">
          {T.shotMissing}
          <br />
          <code>{src}</code>
        </div>
      ) : (
        <button type="button" className="shotButton" onClick={() => zoom({ src, caption })}>
          <img src={src} alt={caption} width="552" height="1200" loading="lazy" decoding="async" onError={() => setMissing(true)} />
        </button>
      )}
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  )
}

function Feature({ f, layout }) {
  return (
    <section className={`feature ${layout}`}>
      <div className="featureText">
        <h2>{f.title}</h2>
        <p>{f.lead}</p>
        <ul>
          {f.bullets.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
        {f.cta && <a href="/rankings">{T.rankings}</a>}
        {f.models && (
          <p className="featureLinks">
            <a href="/models">{T.modelsLink}</a>
            <a href="/download">{T.guideLink}</a>
          </p>
        )}
      </div>
      <div className="shots">
        {f.shots.map((s) => (
          <Shot key={s.src} {...s} />
        ))}
      </div>
    </section>
  )
}

function StoreBadge({ href, src, alt }) {
  const img = <img src={src} alt={alt} />
  if (href) {
    return (
      <a className="storeBadge" href={href} target="_blank" rel="noopener noreferrer">
        {img}
      </a>
    )
  }
  return (
    <span className="storeBadge pending" title={T.pending}>
      {img}
      <span className="pendingLabel">{T.pending}</span>
    </span>
  )
}

function Badges() {
  return (
    <div className="storeBadges">
      <StoreBadge href={LINKS.appStore} src="/badges/appstore.png" alt={T.appStoreAlt} />
      <StoreBadge href={LINKS.googlePlay} src="/badges/googleplay.png" alt={T.googlePlayAlt} />
    </div>
  )
}

export default function Home() {
  const [zoomed, setZoomed] = useState(null)
  return (
    <ZoomContext.Provider value={setZoomed}>
      <header className="hero">
        <nav className="topBar">
          <a className="topBrand" href="/">
            <img src="/icon.png" alt="" width="36" height="36" />
            Hibana
          </a>
          <span className="topLinks">
            <a href="/models">{T.modelsShort}</a>
            <a href="/rankings">{T.rankingsShort}</a>
          </span>
        </nav>
        <h1>{T.tagline}</h1>
        <div className="heroBody">
          <div className="heroText">
            <p>{T.lead}</p>
            <Badges />
          </div>
          <SpeedDemo />
        </div>
      </header>

      <main>
        <dl className="trust">
          {T.trust.map((x) => (
            <div key={x.title}>
              <dt>{x.title}</dt>
              <dd>{x.desc}</dd>
            </div>
          ))}
        </dl>

        <Feature f={tryIt} layout="gallery" />
        <Feature f={research} layout="split" />
        <div className="pair">
          <Feature f={measure} layout="stacked" />
          <Feature f={compare} layout="stacked" />
        </div>
        <Feature f={models} layout="split" />

        <section className="mascot">
          <img className="mascotImg" src="/mascot/nimonyan0002.webp" alt="" width="160" height="160" />
          <div>
            <h2>{T.mascotTitle}</h2>
            <p>{T.mascotLead}</p>
            <p>{T.stickersLead}</p>
            <a href={LINKS.lineStickers} target="_blank" rel="noopener noreferrer">
              {T.stickersCta}
            </a>
          </div>
          <div className="stickers">
            {[1, 2, 3, 4, 5].map((n) => (
              <img key={n} src={`/stickers/sticker_${n}.png`} alt="" width="259" height="224" loading="lazy" decoding="async" />
            ))}
          </div>
        </section>

        <section className="download">
          <div className="downloadInner">
            <div>
              <h2>{T.downloadTitle}</h2>
              <p>{T.downloadLead}</p>
              <a href="/download">{T.guideLink}</a>
            </div>
            <div>
              <Badges />
              <a className="bmc" href={LINKS.buyMeACoffee} target="_blank" rel="noopener noreferrer">
                <img src="/badges/bmc-button.png" alt={T.bmcAlt} />
              </a>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
      {zoomed && <Lightbox shot={zoomed} onClose={() => setZoomed(null)} />}
    </ZoomContext.Provider>
  )
}

export function SiteFooter() {
  return (
    <footer className="siteFooter">
      <a href="/">{T.top}</a>
      <a href="/privacy">{T.privacy}</a>
      <a href="/terms">{T.terms}</a>
      <a href="/rankings">{T.rankings}</a>
      <a href="/models">{T.modelsShort}</a>
      <a href="/download">{T.guideShort}</a>
      <a href={LINKS.support}>{T.support}</a>
      <a href={LINKS.github} target="_blank" rel="noopener noreferrer">
        GitHub
      </a>
      <span className="muted">© Hibana</span>
    </footer>
  )
}
