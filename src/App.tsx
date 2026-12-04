import { useEffect, useState } from 'react'
import { loadModels, setPalette } from './ascii/engine'
import { audio } from './audio'
import { hasSeenIntro, markIntroSeen, store, useStore } from './store'
import Boot from './ui/Boot'
import Cutscene from './ui/Cutscene'
import Home from './ui/Home'

loadModels()

export default function App() {
  const phase = useStore((s) => s.phase)
  const lang = useStore((s) => s.lang)
  const [run, setRun] = useState(0)

  const theme = useStore((s) => s.theme)
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    setPalette(theme)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--bg').trim())
  }, [theme])

  /** intro=false skips straight to the main page (returning visitors). */
  const begin = (intro = true) => {
    audio.unlock()
    audio.preloadVoices(lang)
    if (audio.trackIndex !== 0) audio.setTrack(0)
    audio.startMusic('full')
    window.scrollTo(0, 0)
    if (!intro) return toMain()
    setRun((r) => r + 1)
    store.set({ phase: 'cut' })
  }

  const toMain = () => {
    markIntroSeen()
    audio.toBed()
    window.scrollTo(0, 0)
    store.set({ phase: 'main' })
  }

  return (
    <>
      {phase === 'start' && <Boot returning={hasSeenIntro()} onStart={begin} />}
      {phase === 'cut' && <Cutscene key={run} onDone={toMain} />}
      {phase === 'main' && <Home onReplay={() => begin(true)} />}
      <div className="crt" aria-hidden />
    </>
  )
}
