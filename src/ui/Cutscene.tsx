import { useEffect, useRef, useState } from 'react'
import type { Source } from '../ascii/engine'
import { audio } from '../audio'
import { LINES, T } from '../i18n'
import { useStore, type Lang } from '../store'
import Ascii, { type AsciiHandle } from './Ascii'
import { useTyped } from './typing'

/** Pause before each voice line starts, and hold after it ends (ms). */
const LEAD = [900, 900, 900, 900, 900, 800]
const TAIL = [500, 400, 700, 900, 1100, 1500]
const CMDS = ['./hello', 'open phone.glb', 'open laptop.glb', 'open camera.glb', 'whoami', 'cd ~']

function sourceFor(shot: number, sub: number, lang: Lang): Source {
  if (sub < 0) return { kind: 'none' }
  switch (shot) {
    case 0:
      return { kind: 'text', text: lang === 'ru' ? 'ПРИВЕТ' : 'HELLO', fill: 0.8 }
    case 1:
      return { kind: 'model', name: 'phone', spin: 0.45, yaw: -0.6 }
    case 2:
      return { kind: 'model', name: 'laptop', spin: 0.3, yaw: 0.7 }
    case 3:
      return { kind: 'model', name: 'camera', spin: 0.25, yaw: -0.9 }
    case 4:
      return sub ? { kind: 'text', text: '13', fill: 0.8 } : { kind: 'text', text: '448', fill: 0.84 }
    case 5:
      return { kind: 'model', name: 'keyboard', spin: 0.3, yaw: 0.5 }
    default:
      return { kind: 'none' }
  }
}

interface Entry {
  shot: number
  cmd: string
  out: string
  /** ms over which the output types, 0 = not started yet */
  outMs: number
}

function Line({ e, active }: { e: Entry; active: boolean }) {
  const cmd = useTyped(e.cmd, e.cmd.length * 55, true, true)
  const out = useTyped(e.out, e.outMs, e.outMs > 0)
  const typingCmd = cmd.length < e.cmd.length
  return (
    <li className={active ? 'is-active' : ''}>
      <div className="cmd">
        <span className="ps1">448@tty1:~$</span> {cmd}
        {active && typingCmd && <span className="caret" />}
      </div>
      {e.outMs > 0 && (
        <div className="out">
          {out}
          {active && !typingCmd && <span className="caret" />}
        </div>
      )}
    </li>
  )
}

const wait = (ms: number, sig: { stop: boolean }) =>
  new Promise<void>((r) => {
    if (sig.stop) return r()
    setTimeout(r, ms)
  })

export default function Cutscene({ onDone }: { onDone: () => void }) {
  const lang = useStore((s) => s.lang)
  const tr = T[lang]
  const [shot, setShot] = useState(-1)
  const [sub, setSub] = useState(0)
  const [entries, setEntries] = useState<Entry[]>([])
  const [ending, setEnding] = useState(false)
  const stage = useRef<AsciiHandle>(null)
  const sig = useRef({ stop: false })
  const finished = useRef(false)

  const finish = () => {
    if (finished.current) return
    finished.current = true
    sig.current.stop = true
    audio.stopVoice()
    audio.duck(false)
    setEnding(true)
    setTimeout(onDone, 600)
  }

  useEffect(() => {
    // a fresh signal per run: StrictMode mounts effects twice in dev
    const s = { stop: false }
    sig.current = s
    ;(async () => {
      await wait(400, s)
      for (let i = 0; i < 6 && !s.stop; i++) {
        setShot(i)
        setSub(0)
        setEntries((es) => [...es, { shot: i, cmd: CMDS[i], out: '', outMs: 0 }])
        await wait(LEAD[i], s)
        if (s.stop) break
        const dur = audio.voiceDuration(lang, i) * 1000
        setEntries((es) => es.map((e) => (e.shot === i ? { ...e, out: LINES[lang][i], outMs: dur * 0.85 } : e)))
        audio.duck(true)
        const morph = i === 4 ? setTimeout(() => setSub(1), dur * 0.52) : 0
        const power = i === 3 ? powerDown(dur) : () => {}
        await audio.playVoice(lang, i)
        clearTimeout(morph)
        audio.duck(false)
        // the camera stays dark: blank the stage before the power comes back
        if (i === 3) setSub(-1)
        await wait(TAIL[i], s)
        power()
      }
      if (!s.stop) finish()
    })()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ') {
        e.preventDefault()
        finish()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      s.stop = true
      audio.stopVoice()
      window.removeEventListener('keydown', onKey)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** "No prying eyes": the camera stutters and switches off. */
  function powerDown(dur: number) {
    const start = performance.now()
    let raf = 0
    const step = () => {
      const k = (performance.now() - start) / dur
      const v = stage.current?.view()
      if (v) {
        if (k < 0.55) v.setPower(1)
        else if (k < 0.9) v.setPower(1 - (k - 0.55) * 1.6, 0.35)
        else v.setPower(0.08, 0.05)
      }
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(raf)
      stage.current?.view()?.setPower(1)
    }
  }

  const visible = entries.slice(-3)
  const file = shot >= 1 && shot <= 3 ? CMDS[shot].split(' ')[1] : shot === 5 ? 'keyboard.glb' : ''

  return (
    <div className={`cut ${ending ? 'is-ending' : ''}`}>
      <header className="cut__bar">
        <span>448 / tty1</span>
        <span className="dim">{shot >= 0 ? `${shot + 1}/6${file ? `  ${file}` : ''}` : ''}</span>
        <button className="chip" onClick={finish}>
          {tr.skip} <kbd>esc</kbd>
        </button>
      </header>

      <div className="cut__stage">
        <Ascii ref={stage} source={sourceFor(shot, sub, lang)} density={150} minCell={4.5} maxCell={9} transition={1000} />
      </div>

      <ol className="cut__log" aria-live="polite">
        {visible.map((e) => (
          <Line key={e.shot} e={e} active={e.shot === shot} />
        ))}
      </ol>
    </div>
  )
}
