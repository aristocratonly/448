import { useEffect, useState } from 'react'
import { audio, TRACKS } from '../audio'
import { T } from '../i18n'
import { store, THEME_ORDER, useStore } from '../store'

/** tmux-style bottom line that doubles as the music player. */
export default function StatusBar({ onReplay }: { onReplay: () => void }) {
  const lang = useStore((s) => s.lang)
  const theme = useStore((s) => s.theme)
  const nextTheme = () => store.set({ theme: THEME_ORDER[(THEME_ORDER.indexOf(theme) + 1) % THEME_ORDER.length] })
  const [, force] = useState(0)
  useEffect(() => audio.onChange(() => force((n) => n + 1)), [])
  const t = TRACKS[audio.trackIndex]
  const tr = T[lang]
  const on = audio.playing && !audio.muted

  return (
    <footer className="status" role="group" aria-label={tr.music}>
      <span className="status__tag">♪</span>
      <span className={`status__eq ${on ? 'is-on' : ''}`} aria-hidden>
        <i />
        <i />
        <i />
        <i />
      </span>
      <span className="status__track">
        <span className="dim">{on ? tr.playing : tr.paused}:</span> {t.title[lang]}
        {t.artist && <span className="dim"> / {t.artist}</span>}
      </span>
      <span className="status__btns">
        <button onClick={() => audio.setTrack(audio.trackIndex - 1)} aria-label={tr.prev}>
          [&lt;&lt;]
        </button>
        <button onClick={() => audio.toggle()} aria-label={audio.playing ? tr.pause : tr.play}>
          {audio.playing ? '[||]' : '[ >]'}
        </button>
        <button onClick={() => audio.setTrack(audio.trackIndex + 1)} aria-label={tr.next}>
          [&gt;&gt;]
        </button>
        <button onClick={() => audio.toggleMute()} aria-label={audio.muted ? tr.unmute : tr.mute} aria-pressed={audio.muted}>
          {audio.muted ? '[mute]' : '[vol]'}
        </button>
      </span>
      <button className="status__theme" onClick={nextTheme} aria-label={`${tr.themeLabel}: ${tr.themes[theme]}`}>
        <i aria-hidden /> {tr.themes[theme]}
      </button>
      <button className="status__intro" onClick={onReplay}>
        {tr.replay}
      </button>
    </footer>
  )
}
