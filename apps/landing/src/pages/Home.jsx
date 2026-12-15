// トップ（ランディングページ）。構成は Priveat のランディングを下敷きにした
import { createContext, useContext, useEffect, useState } from 'react'
import { lang } from '../i18n'
import { HOME, LINKS } from '../site'

const T = HOME[lang]

// スクリーンショットの拡大。FeedOwn のランディングと同じく、暗い背景に画面いっぱいで出す。
// 拡大した画像も背景も、タップすると元に戻る（Esc キーでも閉じる）
const ZoomContext = createContext(() => {})

function Lightbox({ shot, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [onClose])
  return (
    <div className="lightbox" onClick={onClose} role="dialog" aria-modal="true" aria-label={shot.caption}>
      <img src={shot.src} alt={shot.caption} />
    </div>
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
          <img src={src} alt={caption} loading="lazy" decoding="async" onError={() => setMissing(true)} />
        </button>
      )}
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  )
}

function Feature({ f, index }) {
  return (
    <section className={`feature ${index % 2 ? 'alt' : ''}`}>
      <div className="featureInner">
        <div className="featureText">
          <span className="eyebrow">{f.label}</span>
          <h2>{f.title}</h2>
          <p>{f.lead}</p>
          <ul>
            {f.bullets.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
          {f.cta && <a href="/rankings">{T.rankings} →</a>}
          {f.models && (
            <>
              <p>
                <a href="/models">{T.modelsLink} →</a>
              </p>
              <p>
                <a href="/download">{T.guideLink} →</a>
              </p>
            </>
          )}
        </div>
        <div className="shots">
          {f.shots.map((s) => (
            <Shot key={s.src} {...s} />
          ))}
        </div>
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
      <nav className="topBar">
        <a className="topBrand" href="/">
          <img src="/icon.png" alt="" width="28" height="28" />
          Hibana
        </a>
        <span className="topLinks">
          <a className="topLink" href="/models">
            {T.modelsShort}
          </a>
          <a className="topLink" href="/rankings">
            {T.rankingsShort}
          </a>
        </span>
      </nav>
      <header className="hero">
        <img className="icon" src="/icon.png" alt="" width="112" height="112" />
        <h1>Hibana</h1>
        <p className="tagline">{T.tagline}</p>
        <p className="heroLead">{T.lead}</p>
        <Badges />
        <p className="soon">{T.soon}</p>
        <a className="heroRankings" href="/rankings">
          {T.rankingsHero} →
        </a>
      </header>

      <section className="trust">
        {T.trust.map((x) => (
          <div className="trustItem" key={x.title}>
            <span className="trustIcon">{x.icon}</span>
            <strong>{x.title}</strong>
            <span className="muted small">{x.desc}</span>
          </div>
        ))}
      </section>

      {T.features.map((f, i) => (
        <Feature key={f.label} f={f} index={i} />
      ))}

      <section className="mascot">
        <div className="mascotInner">
          <img className="mascotImg" src="/mascot/nimonyan0002.webp" alt="" width="160" height="160" />
          <h2>{T.mascotTitle}</h2>
          <p>{T.mascotLead}</p>
          <h3>{T.stickersTitle}</h3>
          <p className="muted">{T.stickersLead}</p>
          <div className="stickers">
            {[1, 2, 3, 4, 5].map((n) => (
              <img key={n} src={`/stickers/sticker_${n}.png`} alt="" loading="lazy" decoding="async" />
            ))}
          </div>
          <a className="cta" href={LINKS.lineStickers} target="_blank" rel="noopener noreferrer">
            {T.stickersCta}
          </a>
        </div>
      </section>

      <section className="download">
        <h2>{T.downloadTitle}</h2>
        <p className="muted">{T.downloadLead}</p>
        <Badges />
        <p>
          <a href="/download">{T.guideLink} →</a>
        </p>
        <a className="bmc" href={LINKS.buyMeACoffee} target="_blank" rel="noopener noreferrer">
          <img src="/badges/bmc-button.png" alt={T.bmcAlt} />
        </a>
      </section>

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
