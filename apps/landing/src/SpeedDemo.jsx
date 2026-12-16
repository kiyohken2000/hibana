// トップの実演。登録された実機の計測値（書く速さと最初の一文字までの時間）で、見本の文章を書いてみせる。
// モデルを動かしているわけではなく、文章は固定。1 語を 1 トークンとみなした目安
import { useEffect, useMemo, useRef, useState } from 'react'
import { lang } from './i18n'
import { DEMO } from './site'

const T = DEMO[lang]

function split(text) {
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    return [...new Intl.Segmenter(lang, { granularity: 'word' }).segment(text)].map((s) => s.segment)
  }
  return lang === 'ja' ? text.match(/.{1,2}/gs) : text.match(/\S+\s*/g)
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export default function SpeedDemo() {
  const words = useMemo(() => split(T.sample), [])
  const [picked, setPicked] = useState(0)
  // 動きを減らす設定なら、自分で選ぶまでは書き終わった状態で見せる
  const [run, setRun] = useState(() => (reducedMotion() ? 0 : 1))
  const [shown, setShown] = useState(() => (reducedMotion() ? words.length : 0))
  const frame = useRef(0)
  const m = DEMO.results[picked]

  useEffect(() => {
    if (!run) return undefined
    const start = performance.now()
    setShown(0)
    const tick = (now) => {
      const n = Math.floor(((now - start - m.ttftMs) / 1000) * m.tokPerSec)
      setShown(Math.max(0, Math.min(n, words.length)))
      if (n < words.length) frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame.current)
  }, [run, m, words])

  const play = (i) => {
    setPicked(i)
    setRun((r) => r + 1)
  }
  const done = shown >= words.length

  return (
    <section className="demo" aria-labelledby="demo-title">
      <h2 id="demo-title">{T.title}</h2>
      <div className="demoScreen">
        <p className="srOnly">{T.sample}</p>
        {/* 書き終わりの文章を見えないまま敷いて、書いている間に高さが変わらないようにする */}
        <div className="demoText" aria-hidden="true">
          <p className="demoGhost">{T.sample}</p>
          <p className="demoLive">
            {shown === 0 ? <span className="demoWait">{T.waiting}</span> : words.slice(0, shown).join('')}
            {!done && <span className="demoCaret" />}
          </p>
        </div>
      </div>
      <div className="demoPicks" role="group" aria-label={T.pick}>
        {DEMO.results.map((r, i) => (
          <button key={r.model + r.device} type="button" aria-pressed={i === picked} onClick={() => play(i)}>
            <strong>{r.model}</strong>
            <span>{r.device}</span>
            <span>
              {r.tokPerSec} {T.unit}
            </span>
            <span>{T.first.replace('{s}', (r.ttftMs / 1000).toFixed(1))}</span>
          </button>
        ))}
      </div>
      <p className="demoNote">{T.note}</p>
    </section>
  )
}
