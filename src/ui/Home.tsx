import { useEffect, useRef, useState, type ReactNode } from 'react'
import { MODELS, preloadImage } from '../ascii/engine'
import { CREDITS, PROJECTS, SOCIALS, T } from '../i18n'
import { store, useStore } from '../store'
import Ascii from './Ascii'
import StatusBar from './StatusBar'
import { useTyped } from './typing'

const YAW = { laptop: -0.6, keyboard: 0.35, phone: Math.PI - 0.5 }

type SectionId = 'projects' | 'contacts' | 'credits'

/** A terminal block: the command types itself when it scrolls into view, then the output appears. */
function Block({ id, cmd, replay, children }: { id: string; cmd: string; replay: number; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setSeen(true), { threshold: 0.15 })
    io.observe(ref.current!)
    return () => io.disconnect()
  }, [])
  return (
    <section ref={ref} id={id} className="block" aria-label={cmd}>
      <BlockBody key={replay} cmd={cmd} on={seen}>
        {children}
      </BlockBody>
    </section>
  )
}
function BlockBody({ cmd, on, children }: { cmd: string; on: boolean; children: ReactNode }) {
  const typed = useTyped(cmd, cmd.length * 55, on, true)
  const done = on && typed.length === cmd.length
  return (
    <>
      <p className="prompt" aria-hidden>
        <span className="ps1">448@tty1:~$</span> {typed}
        {!done && <span className="caret" />}
      </p>
      <div className={`output ${done ? 'is-on' : ''}`}>{children}</div>
    </>
  )
}

export default function Home({ onReplay }: { onReplay: () => void }) {
  const lang = useStore((s) => s.lang)
  const tr = T[lang]
  const [focus, setFocus] = useState(0)
  const [replay, setReplay] = useState<Record<SectionId, number>>({ projects: 0, contacts: 0, credits: 0 })
  const [hello, setHello] = useState(false)
  const [mode, setMode] = useState<'shot' | 'model'>('model')
  const [copied, setCopied] = useState<string | null>(null)
  const copy = (text: string) => {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(text)
      setTimeout(() => setCopied(null), 1600)
    })
  }
  useEffect(() => PROJECTS.forEach((pr) => preloadImage(pr.shot)), [])

  useEffect(() => {
    store.set({ focus: null })
    const id = setTimeout(() => setHello(true), 200)
    return () => clearTimeout(id)
  }, [])

  const goto = (id: SectionId) => {
    setReplay((r) => ({ ...r, [id]: r[id] + 1 }))
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const tag = useTyped(tr.tagline, 1400, hello)
  const p = PROJECTS[focus]

  return (
    <div className="home">
      <header className="top">
        <span className="top__mark">448\</span>
        <nav className="top__nav" aria-label="Menu">
          <button onClick={() => goto('projects')}>{tr.menu.projects}</button>
          <button onClick={() => goto('contacts')}>{tr.menu.contacts}</button>
          <button onClick={onReplay}>{tr.menu.intro}</button>
        </nav>
        <div className="top__lang" role="radiogroup" aria-label={tr.language}>
          {(['ru', 'en'] as const).map((l) => (
            <button key={l} role="radio" aria-checked={lang === l} className={lang === l ? 'is-on' : ''} onClick={() => store.set({ lang: l })}>
              {l}
            </button>
          ))}
        </div>
      </header>

      <main>
        <section className="hero">
          <h1 className="hero__title">
            <Ascii className="hero__art" source={{ kind: 'text', text: '448', align: 'left', fill: 0.9 }} interactive density={130} maxCell={9} label="448" />
            <span className="hero__name">\ {tr.nick}</span>
          </h1>
          <p className="hero__tag">
            {tag}
            {tag.length < tr.tagline.length && <span className="caret" />}
          </p>
        </section>

        <Block id="projects" cmd="ls ~/projects" replay={replay.projects}>
          <div className="projects">
            <figure className="viewer">
              <Ascii
                className="viewer__art"
                source={mode === 'shot' ? { kind: 'image', url: p.shot } : { kind: 'model', name: p.model, spin: 0.45, swing: 0.75, yaw: YAW[p.model] }}
                interactive
                density={115}
                minCell={3.5}
                maxCell={6}
                transition={700}
                label={p.name}
              />
              <figcaption>
                <span className="viewer__tabs" role="radiogroup" aria-label={p.name}>
                  <button role="radio" aria-checked={mode === 'model'} className={`chip ${mode === 'model' ? 'is-on' : ''}`} onClick={() => setMode('model')}>
                    {tr.model3d}
                  </button>
                  <button role="radio" aria-checked={mode === 'shot'} className={`chip ${mode === 'shot' ? 'is-on' : ''}`} onClick={() => setMode('shot')}>
                    {tr.screen}
                  </button>
                </span>
                <span className="dim viewer__hint">{mode === 'shot' ? p.shot.split('/')[1] : MODELS[p.model].url.split('/')[1]}</span>
              </figcaption>
            </figure>

            <ul className="list">
              {PROJECTS.map((pr, i) => (
                <li key={pr.name} className={`proj ${focus === i ? 'is-focus' : ''}`} onPointerEnter={() => setFocus(i)} onFocus={() => setFocus(i)} onClick={() => setFocus(i)} style={{ ['--i' as string]: i }}>
                  <div className="proj__head">
                    <span className="proj__mark" aria-hidden>
                      {focus === i ? '>' : ' '}
                    </span>
                    <h2 className="proj__name">{pr.name}</h2>
                    <span className="proj__platform">{pr.platform[lang]}</span>
                  </div>
                  <p className="proj__text">{pr.text[lang]}</p>
                  <p className="proj__note">{pr.note[lang]}</p>
                  <a className="chip proj__open" href={pr.url} target="_blank" rel="noreferrer">
                    {tr.open} ↗
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </Block>

        <Block id="contacts" cmd="cat contacts" replay={replay.contacts}>
          <ul className="contacts">
            {SOCIALS.map((s, i) => (
              <li key={s.name} style={{ ['--i' as string]: i }}>
                <span className="contacts__name">{s.name.toLowerCase()}</span>
                {s.url ? (
                  <a href={s.url} target="_blank" rel="noreferrer">
                    {s.handle}
                  </a>
                ) : (
                  <button className="contacts__copy" onClick={() => copy(s.handle)} aria-label={`${tr.copy}: ${s.handle}`}>
                    {s.handle} <span className="dim">{copied === s.handle ? `[ ${tr.copied} ]` : `[ ${tr.copy} ]`}</span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Block>

        <Block id="credits" cmd="cat credits.txt" replay={replay.credits}>
          <ul className="credits">
            {CREDITS.map((c, i) => (
              <li key={c.what} style={{ ['--i' as string]: i }}>
                <a href={c.url} target="_blank" rel="noreferrer">
                  {c.what}
                </a>{' '}
                <span className="dim">
                  {c.who}, {c.license}
                </span>
              </li>
            ))}
          </ul>
          <p className="bye">
            <span className="ps1">448@tty1:~$</span> <span className="caret" />
          </p>
        </Block>
      </main>

      <StatusBar onReplay={onReplay} />
    </div>
  )
}
