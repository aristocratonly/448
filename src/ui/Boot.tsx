import { useEffect, useRef, useState } from 'react'
import { fontsReady, isLoaded, loadModels, onLoadProgress } from '../ascii/engine'
import { audio } from '../audio'
import { T } from '../i18n'
import { store, useStore, type Lang } from '../store'
import Ascii from './Ascii'

const bar = (p: number, w = 12) => {
  const n = Math.round(p * w)
  return '█'.repeat(n) + '░'.repeat(w - n)
}

export default function Boot({ onStart, returning }: { onStart: (intro: boolean) => void; returning: boolean }) {
  const lang = useStore((s) => s.lang)
  const tr = T[lang]
  const [progress, setProgress] = useState(isLoaded() ? 1 : 0)
  const [ready, setReady] = useState(false)
  const [shown, setShown] = useState(0)
  const [queued, setQueued] = useState<null | boolean>(null)
  const fired = useRef(false)

  useEffect(() => {
    const off = onLoadProgress(setProgress)
    Promise.all([loadModels(), fontsReady()]).then(() => {
      setProgress(1)
      setReady(true)
    })
    return off
  }, [])

  useEffect(() => {
    audio.preloadVoices(lang)
  }, [lang])

  // boot log appears line by line
  const lines = tr.boot
  useEffect(() => {
    if (shown >= lines.length + 1) return
    const id = setTimeout(() => setShown((n) => n + 1), shown === 0 ? 250 : 140)
    return () => clearTimeout(id)
  }, [shown, lines.length])

  useEffect(() => {
    if (!ready || queued === null || fired.current) return
    fired.current = true
    onStart(queued)
  }, [ready, queued, onStart])

  const go = (intro: boolean) => {
    if (fired.current) return
    // audio may only be unlocked inside the click itself
    audio.unlock()
    if (ready) {
      fired.current = true
      onStart(intro)
    } else setQueued(intro)
  }

  const pick = (l: Lang) => store.set({ lang: l })

  // keyboard: arrows switch language, Enter starts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') pick('ru')
      else if (e.key === 'ArrowRight') pick('en')
      else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) go(!returning)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const pct = Math.round(Math.min(progress, ready ? 1 : 0.99) * 100)

  return (
    <main className="boot">
      <ol className="boot__log" aria-hidden>
        {lines.slice(0, shown).map((l, i) => (
          <li key={i}>
            <span className="ok">[ ok ]</span> {l}
          </li>
        ))}
        {shown > lines.length && (
          <li>
            <span className={ready ? 'ok' : 'wait'}>{ready ? '[ ok ]' : '[ .. ]'}</span> {tr.loadingModels}{' '}
            <span className="dim">{bar(ready ? 1 : progress)}</span> {pct}%
          </li>
        )}
      </ol>

      <h1 className="boot__nick">
        <Ascii className="boot__art" source={{ kind: 'text', text: '448', align: 'left', fill: 0.9 }} interactive density={110} maxCell={8} label="448" />
        <span className="boot__name">\ {tr.nick}</span>
      </h1>

      <div className="boot__controls">
        <div className="row" role="radiogroup" aria-label={tr.language}>
          <span className="label">{tr.language}</span>
          {(['ru', 'en'] as const).map((l) => (
            <button key={l} role="radio" aria-checked={lang === l} className={`chip ${lang === l ? 'is-on' : ''}`} onClick={() => pick(l)}>
              {l === 'ru' ? 'Русский' : 'English'}
            </button>
          ))}
        </div>
        <div className="row">
          <span className="label" aria-hidden>
            &gt;
          </span>
          <button className="go" onClick={() => go(!returning)} aria-busy={queued !== null && !ready}>
            {queued !== null && !ready ? `${tr.loading} ${pct}%` : returning ? tr.enter : tr.start}
            <span className="caret" aria-hidden />
          </button>
          {returning ? (
            <button className="chip" onClick={() => go(true)}>
              {tr.replay}
            </button>
          ) : (
            <span className="hint">{tr.soundHint}</span>
          )}
        </div>
        <p className="keys" aria-hidden>
          ← → {tr.keysLang}{"   "}enter {tr.keysStart}
        </p>
      </div>
    </main>
  )
}
