import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useI18n } from '../i18n/LanguageContext'
import { useTheme } from '../theme/ThemeProvider'
import { useSound } from '../features/sound/SoundProvider'
import { setMotionReduced, useMotionReduced } from '../lib/motion'
import { CommandIcon, GlobeIcon, ThemeIcon } from './icons'

const WIDGETS = ['status', 'focus', 'sound', 'motion', 'palette', 'clock', 'theme', 'lang'] as const
type WidgetId = (typeof WIDGETS)[number]
const STORE = 'status-widgets-collapsed'

function useClock(): string {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(id)
  }, [])
  return now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function loadCollapsed(): ReadonlySet<WidgetId> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORE) ?? 'null')
    if (Array.isArray(saved)) return new Set(WIDGETS.filter((id) => saved.includes(id)))
  } catch {
    // Unreadable or blocked storage: fall through to the default.
  }
  // A phone has room for the icons; every widget still opens on tap.
  return new Set(window.matchMedia('(max-width: 640px)').matches ? WIDGETS : [])
}

const Svg = ({ children }: { children: ReactNode }) => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
)

interface WidgetProps {
  id: WidgetId
  name: string
  icon: ReactNode
  collapsed: boolean
  onToggle: (id: WidgetId) => void
  children: ReactNode
}

function Widget({ id, name, icon, collapsed, onToggle, children }: WidgetProps) {
  const { t } = useI18n()
  const action = `${collapsed ? t('status_expand') : t('status_collapse')}: ${name}`
  return (
    <div className={`sb-widget sb-${id}${collapsed ? ' collapsed' : ''}`}>
      <button
        type="button"
        className="sb-toggle"
        aria-expanded={!collapsed}
        aria-controls={`sb-${id}`}
        aria-label={action}
        title={action}
        onClick={() => onToggle(id)}
      >
        {icon}
      </button>
      <div className="sb-body" id={`sb-${id}`} inert={collapsed}>
        <div className="sb-inner">{children}</div>
      </div>
    </div>
  )
}

export function StatusBar({ onOpenPalette }: { onOpenPalette: () => void }) {
  const { t, toggle: toggleLang } = useI18n()
  const { theme, toggle } = useTheme()
  const { toggle: toggleSound, enabled } = useSound()
  const clock = useClock()
  const still = useMotionReduced()
  const [collapsed, setCollapsed] = useState(loadCollapsed)

  const save = useCallback((next: ReadonlySet<WidgetId>) => {
    setCollapsed(next)
    try {
      localStorage.setItem(STORE, JSON.stringify([...next]))
    } catch {
      // Not persisted; it still applies to this visit.
    }
  }, [])

  const onToggle = (id: WidgetId) => {
    const next = new Set(collapsed)
    if (!next.delete(id)) next.add(id)
    save(next)
  }

  const allCollapsed = collapsed.size === WIDGETS.length
  const allLabel = allCollapsed ? t('status_expand_all') : t('status_collapse_all')
  const props = (id: WidgetId) => ({ id, name: t(`status_w_${id}`), collapsed: collapsed.has(id), onToggle })

  return (
    <footer className="statusbar" aria-label={t('status_bar_a11y')}>
      <div className="sb-group">
        <Widget {...props('status')} icon={<span className="status-dot" aria-hidden="true" />}>
          <strong>{t('status_main')}</strong>
        </Widget>
        <Widget
          {...props('focus')}
          icon={
            <span className="discipline-legend" aria-hidden="true">
              <span className="legend-ai" />
              <span className="legend-game" />
              <span className="legend-swe" />
            </span>
          }
        >
          {t('status_spaces')}
        </Widget>
      </div>
      <div className="sb-group">
        <Widget
          {...props('sound')}
          icon={
            <Svg>
              <path d="M11 5 6 9H3v6h3l5 4V5z" />
              {enabled ? <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /> : <path d="m16 9 5 6m0-6-5 6" />}
            </Svg>
          }
        >
          <button
            type="button"
            className={`sb-action${enabled ? '' : ' off'}`}
            data-sound="none"
            onClick={toggleSound}
            aria-pressed={!enabled}
            aria-label={enabled ? t('sound_on') : t('sound_off')}
          >
            {enabled ? t('sound_label_on') : t('sound_label_off')}
          </button>
        </Widget>
        <Widget {...props('motion')} icon={<Svg><path d="M3 8c3-4 6 4 9 0s6 4 9 0M3 16c3-4 6 4 9 0s6 4 9 0" /></Svg>}>
          <button
            type="button"
            className={`sb-action${still ? ' off' : ''}`}
            onClick={() => setMotionReduced(!still)}
            aria-pressed={still}
            aria-label={still ? t('motion_off') : t('motion_on')}
          >
            {still ? t('motion_label_off') : t('motion_label_on')}
          </button>
        </Widget>
        <Widget {...props('palette')} icon={<CommandIcon />}>
          <button type="button" className="sb-action" onClick={onOpenPalette} aria-label={t('nav_palette_tip')}>
            Ctrl K
          </button>
        </Widget>
        <Widget {...props('clock')} icon={<Svg><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Svg>}>
          <time>{clock}</time>
        </Widget>
        <Widget {...props('theme')} icon={<ThemeIcon />}>
          <button type="button" className="sb-action" onClick={toggle} aria-label={t('nav_theme_tip')}>
            {theme === 'dark' ? t('status_mode') : t('status_light')}
          </button>
        </Widget>
        <Widget {...props('lang')} icon={<GlobeIcon />}>
          <button type="button" className="sb-action" onClick={toggleLang} aria-label={t('nav_lang_tip')}>
            {t('nav_lang')}
          </button>
        </Widget>
        <button
          type="button"
          className={`sb-all${allCollapsed ? ' collapsed' : ''}`}
          aria-label={allLabel}
          title={allLabel}
          onClick={() => save(new Set(allCollapsed ? [] : WIDGETS))}
        >
          <Svg><path d="m9 6 6 6-6 6" /></Svg>
        </button>
      </div>
    </footer>
  )
}
