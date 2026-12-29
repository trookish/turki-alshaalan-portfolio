import { useEffect } from 'react'
import { useMotionReduced } from '../lib/motion'
import { animate, onScroll, scrambleText, stagger } from 'animejs'

const GLYPHS = '.:-=+*#%@/\\<>'

/** Section titles decode out of ASCII, and cards rise in sequence, the first time each scrolls in. */
export function useMotion(lang: string) {
  const reduced = useMotionReduced()
  useEffect(() => {
    if (reduced) return
    const running: { revert: () => unknown }[] = []
    // Arabic letters join, so scrambling single characters would break the word shapes.
    if (lang !== 'ar') {
      document.querySelectorAll<HTMLElement>('.section-title').forEach((el) => {
        el.setAttribute('aria-label', el.textContent ?? '')
        running.push(animate(el, {
          innerHTML: scrambleText({ chars: GLYPHS, duration: 900, from: 'left' }),
          autoplay: onScroll({ target: el, enter: 'bottom-=8% top', repeat: false }),
        }))
      })
    }
    document.querySelectorAll<HTMLElement>('.stats-grid, .achievements-grid, .exp-list, .edu-grid').forEach((grid) => {
      running.push(animate(Array.from(grid.children) as HTMLElement[], {
        opacity: [0, 1],
        translateY: [26, 0],
        duration: 700,
        delay: stagger(80),
        ease: 'out(3)',
        autoplay: onScroll({ target: grid, enter: 'bottom-=6% top', repeat: false }),
      }))
    })
    return () => running.forEach((r) => r.revert())
  }, [lang, reduced])
}
