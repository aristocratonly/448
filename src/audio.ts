import type { Lang } from './store'

export const TRACKS = [
  { id: 'main', src: 'audio/music/main.m4a', title: { ru: 'Главная тема', en: 'Main theme' }, artist: '' },
  { id: 'monolith', src: 'audio/music/monolith.m4a', title: { ru: 'Monolith', en: 'Monolith' }, artist: 'Twin Tribes' },
  { id: 'pulse', src: 'audio/music/pulse.m4a', title: { ru: 'Pulse of the Streets', en: 'Pulse of the Streets' }, artist: 'Mega Drive' },
] as const

const VOICE_LINES = 6
const MUSIC_FULL = 0.75
const MUSIC_DUCKED = 0.22
const MUSIC_BED = 0.4

class AudioEngine {
  private ctx: AudioContext | null = null
  private musicGain: GainNode | null = null
  private music: HTMLAudioElement | null = null
  private voices = new Map<string, HTMLAudioElement>()
  private current: HTMLAudioElement | null = null
  private listeners = new Set<() => void>()
  trackIndex = 0
  muted = false
  playing = false

  /** Preload voice lines so durations are known and playback starts instantly. */
  preloadVoices(lang: Lang) {
    for (let i = 1; i <= VOICE_LINES; i++) {
      const key = `${lang}/${i}`
      if (this.voices.has(key)) continue
      const a = new Audio(`audio/${lang}/0${i}.mp3`)
      a.preload = 'auto'
      this.voices.set(key, a)
    }
  }

  /** Must be called from a user gesture. */
  unlock() {
    if (this.ctx) {
      void this.ctx.resume()
      return
    }
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    this.ctx = new Ctx()
    this.musicGain = this.ctx.createGain()
    this.musicGain.gain.value = 0
    this.musicGain.connect(this.ctx.destination)
    this.music = new Audio(TRACKS[0].src)
    this.music.loop = true
    this.music.preload = 'auto'
    this.ctx.createMediaElementSource(this.music).connect(this.musicGain)
    this.music.addEventListener('play', () => this.setPlaying(true))
    this.music.addEventListener('pause', () => this.setPlaying(false))
  }

  private setPlaying(v: boolean) {
    this.playing = v
    this.emit()
  }

  private ramp(v: number, time = 0.25) {
    if (!this.ctx || !this.musicGain) return
    const g = this.musicGain.gain
    g.cancelScheduledValues(this.ctx.currentTime)
    g.setTargetAtTime(this.muted ? 0 : v, this.ctx.currentTime, time)
  }

  startMusic(level: 'full' | 'bed' = 'full') {
    if (!this.music) return
    void this.music.play().catch(() => {})
    this.ramp(level === 'full' ? MUSIC_FULL : MUSIC_BED, 0.8)
  }

  duck(on: boolean) {
    this.ramp(on ? MUSIC_DUCKED : MUSIC_FULL, on ? 0.12 : 0.5)
  }

  toBed() {
    this.ramp(MUSIC_BED, 1.2)
  }

  /** Plays voice line i (0-based); resolves when it ends or is stopped. */
  playVoice(lang: Lang, i: number): Promise<void> {
    const a = this.voices.get(`${lang}/${i + 1}`)
    if (!a) return Promise.resolve()
    this.current = a
    a.currentTime = 0
    return new Promise((resolve) => {
      const done = () => {
        a.removeEventListener('ended', done)
        a.removeEventListener('pause', done)
        resolve()
      }
      a.addEventListener('ended', done)
      a.addEventListener('pause', done)
      a.play().catch(done)
    })
  }

  voiceDuration(lang: Lang, i: number) {
    const d = this.voices.get(`${lang}/${i + 1}`)?.duration
    return d && isFinite(d) ? d : 2
  }

  stopVoice() {
    this.current?.pause()
    this.current = null
  }

  setTrack(i: number) {
    if (!this.music) return
    this.trackIndex = (i + TRACKS.length) % TRACKS.length
    this.music.src = TRACKS[this.trackIndex].src
    this.music.loop = true
    void this.music.play().catch(() => {})
    this.emit()
  }

  private noise: AudioBuffer | null = null
  private sfx: GainNode | null = null
  private lastClick = 0
  /** Soft mechanical key click, synthesised (no files). */
  click(kind: 'key' | 'space' = 'key') {
    const ctx = this.ctx
    if (!ctx || this.muted || ctx.state !== 'running') return
    const now = ctx.currentTime
    if (now - this.lastClick < 0.03) return
    this.lastClick = now
    if (!this.noise) {
      const len = Math.floor(ctx.sampleRate * 0.05)
      this.noise = ctx.createBuffer(1, len, ctx.sampleRate)
      const d = this.noise.getChannelData(0)
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3)
      this.sfx = ctx.createGain()
      this.sfx.gain.value = 0.16
      this.sfx.connect(ctx.destination)
    }
    const out = this.sfx!
    const jitter = 0.85 + Math.random() * 0.3
    // the switch: a short filtered noise tick
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    src.playbackRate.value = jitter
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = (kind === 'space' ? 1600 : 3200) * jitter
    bp.Q.value = 1.4
    const g = ctx.createGain()
    g.gain.setValueAtTime(kind === 'space' ? 0.7 : 0.55, now)
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.045)
    src.connect(bp).connect(g).connect(out)
    src.start(now)
    // the key bottoming out: a tiny low thump
    const o = ctx.createOscillator()
    o.type = 'sine'
    o.frequency.setValueAtTime((kind === 'space' ? 110 : 170) * jitter, now)
    o.frequency.exponentialRampToValueAtTime(60, now + 0.04)
    const og = ctx.createGain()
    og.gain.setValueAtTime(kind === 'space' ? 0.5 : 0.3, now)
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.05)
    o.connect(og).connect(out)
    o.start(now)
    o.stop(now + 0.06)
  }

  toggle() {
    if (!this.music) return
    if (this.music.paused) void this.music.play().catch(() => {})
    else this.music.pause()
  }

  toggleMute() {
    this.muted = !this.muted
    this.ramp(MUSIC_BED, 0.2)
    this.emit()
  }

  onChange(l: () => void) {
    this.listeners.add(l)
    return () => {
      this.listeners.delete(l)
    }
  }
  private emit() {
    this.listeners.forEach((l) => l())
  }
}

export const audio = new AudioEngine()
