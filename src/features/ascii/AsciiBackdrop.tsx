import { useEffect, useRef } from 'react'
import { useI18n } from '../../i18n/LanguageContext'
import { useTheme } from '../../theme/ThemeProvider'
import type { SceneHandle } from './scene'

const heroArt = new URL(`${import.meta.env.BASE_URL}images/Background/Background.webp`, document.baseURI).href

/** Fixed, decorative ASCII scene behind the page. Loaded after first paint so it never delays the text. */
export function AsciiBackdrop({ paused }: { paused: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const handle = useRef<SceneHandle | null>(null)
  const pausedRef = useRef(paused)
  const { theme } = useTheme()
  const { lang } = useI18n()

  useEffect(() => {
    let cancelled = false
    void import('./scene').then(({ startAsciiScene }) => {
      if (cancelled || !canvasRef.current) return
      handle.current = startAsciiScene(canvasRef.current, heroArt)
      handle.current?.setPaused(pausedRef.current)
      canvasRef.current.classList.add('ready')
    })
    return () => {
      cancelled = true
      handle.current?.dispose()
      handle.current = null
    }
    // The scene mirrors with the page direction, so it restarts with the language.
  }, [lang])

  useEffect(() => {
    pausedRef.current = paused
    handle.current?.setPaused(paused)
  }, [paused])

  useEffect(() => {
    // ThemeProvider writes the attribute in a parent effect, which runs after this one.
    const id = requestAnimationFrame(() => handle.current?.refreshPalette())
    return () => cancelAnimationFrame(id)
  }, [theme])

  return <canvas ref={canvasRef} className="ascii-backdrop" aria-hidden="true" />
}

/** Open stretch between two sections where the scene takes centre stage. */
export function AsciiGap() {
  return <div className="ascii-gap" aria-hidden="true" />
}
