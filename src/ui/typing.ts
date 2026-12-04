import { useEffect, useRef, useState } from 'react'
import { audio } from '../audio'

/**
 * Reveals `text` one character at a time over `ms` milliseconds once `on` is true.
 * With `sound`, each new character makes a soft key click.
 */
export function useTyped(text: string, ms: number, on = true, sound = false) {
  const shown = useRef(0)
  const [n, setN] = useState(0)
  useEffect(() => {
    shown.current = 0
    if (!on) {
      setN(0)
      return
    }
    const start = performance.now()
    let raf = 0
    const step = () => {
      const k = Math.min(1, (performance.now() - start) / Math.max(1, ms))
      const n = Math.round(k * text.length)
      if (sound && n > shown.current) audio.click(text[n - 1] === ' ' ? 'space' : 'key')
      shown.current = n
      setN(n)
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [text, ms, on, sound])
  return text.slice(0, n)
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
