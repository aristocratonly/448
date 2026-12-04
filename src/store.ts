import { useSyncExternalStore } from 'react'

export type Lang = 'ru' | 'en'
export type Phase = 'start' | 'cut' | 'main'
export type Theme = 'amber' | 'green' | 'white'
export const THEME_ORDER: Theme[] = ['amber', 'green', 'white']

export interface State {
  phase: Phase
  lang: Lang
  /** screen phosphor colour */
  theme: Theme
  /** Cutscene shot index, -1 = none */
  shot: number
  /** performance.now() when the current shot began */
  shotAt: number
  /** performance.now() when the voice line of the shot starts */
  voiceAt: number
  /** voice line duration, seconds */
  voiceDur: number
  /** project hovered on the main page, null = none */
  focus: number | null
  /** 0..1 scroll progress of the main page */
  scroll: number
  /** pointer in -1..1 */
  px: number
  py: number
  /** shaders compiled, rendering may start */
  warm: boolean
  /** first frames drawn, the intro can start */
  ready: boolean
}

const SEEN_KEY = '448.seen'
const LANG_KEY = '448.lang'
const THEME_KEY = '448.theme'

function safeGet(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
export function safeSet(key: string, v: string) {
  try {
    localStorage.setItem(key, v)
  } catch {
    /* storage unavailable */
  }
}

const savedLang = safeGet(LANG_KEY)
const savedTheme = safeGet(THEME_KEY) as Theme | null
const state: State = {
  phase: 'start',
  theme: savedTheme && THEME_ORDER.includes(savedTheme) ? savedTheme : 'amber',
  lang: savedLang === 'en' || savedLang === 'ru' ? savedLang : navigator.language.startsWith('ru') ? 'ru' : 'en',
  shot: -1,
  shotAt: 0,
  voiceAt: 0,
  voiceDur: 1,
  focus: null,
  scroll: 0,
  px: 0,
  py: 0,
  warm: false,
  ready: false,
}

export const hasSeenIntro = () => safeGet(SEEN_KEY) === '1'
export const markIntroSeen = () => safeSet(SEEN_KEY, '1')

let snapshot = { ...state }
const listeners = new Set<() => void>()

export const store = {
  /** Live, mutable state for per-frame reads (no re-render). */
  get: () => state,
  set(patch: Partial<State>) {
    Object.assign(state, patch)
    if (patch.lang) safeSet(LANG_KEY, patch.lang)
    if (patch.theme) safeSet(THEME_KEY, patch.theme)
    snapshot = { ...state }
    listeners.forEach((l) => l())
  },
  /** Mutate without notifying React (pointer, scroll). */
  quiet(patch: Partial<State>) {
    Object.assign(state, patch)
  },
  subscribe(l: () => void) {
    listeners.add(l)
    return () => listeners.delete(l)
  },
}

export function useStore<T>(sel: (s: State) => T): T {
  return useSyncExternalStore(store.subscribe, () => sel(snapshot))
}

/** Seconds since the current shot's voice line started (negative before it). */
export function voiceTime(now = performance.now()) {
  return (now - state.voiceAt) / 1000
}
/** 0..1 progress through the voice line. */
export function voiceProgress(now = performance.now()) {
  return Math.min(1, Math.max(0, voiceTime(now) / state.voiceDur))
}
export function shotTime(now = performance.now()) {
  return (now - state.shotAt) / 1000
}

/**
 * Every shot keeps its own timeline, so shots that are still in view
 * while the camera flies away stay in their finished state.
 * Infinity = the line has not started yet.
 */
export const timeline = {
  voiceAt: Array<number>(6).fill(Infinity),
  voiceDur: Array<number>(6).fill(2),
  reset() {
    this.voiceAt.fill(Infinity)
  },
}
/** Seconds since shot i's voice line started (-Infinity before it). */
export function vtOf(i: number, now = performance.now()) {
  const at = timeline.voiceAt[i]
  return at === Infinity ? -Infinity : (now - at) / 1000
}
/** 0..1 progress through shot i's voice line. */
export function vpOf(i: number, now = performance.now()) {
  const t = vtOf(i, now)
  return t === -Infinity ? 0 : Math.min(1, Math.max(0, t / timeline.voiceDur[i]))
}
