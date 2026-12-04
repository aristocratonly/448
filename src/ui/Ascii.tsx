import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { AsciiView, type Source, type ViewOptions } from '../ascii/engine'

export interface AsciiHandle {
  view: () => AsciiView | null
}

interface Props extends ViewOptions {
  source: Source
  className?: string
  label?: string
  transition?: number
}

/** A canvas that draws a model or text out of characters. */
const Ascii = forwardRef<AsciiHandle, Props>(function Ascii({ source, className, label, transition, ...opts }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const view = useRef<AsciiView | null>(null)
  useImperativeHandle(ref, () => ({ view: () => view.current }))

  useEffect(() => {
    const v = new AsciiView(canvas.current!, opts)
    view.current = v
    return () => {
      v.dispose()
      view.current = null
    }
    // options are fixed for the lifetime of the canvas
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const key = JSON.stringify(source)
  useEffect(() => {
    view.current?.set(source, transition)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return <canvas ref={canvas} className={`ascii ${className ?? ''}`} role="img" aria-label={label} />
})
export default Ascii
