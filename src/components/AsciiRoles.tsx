import { useEffect, useState } from 'react'
import { useI18n } from '../i18n/LanguageContext'
import { useMotionReduced } from '../lib/motion'
import { profile } from '../data/profile'
import type { Discipline } from '../data/types'
import type { L } from '../i18n/types'

const FRAME_MS = 360

/** Every frame is 13 columns by 5 rows, so nothing shifts while it plays. */
const codeWindow = (first: string, second: string) => [
  '.-----------.',
  '| o o o     |',
  `| ${first.padEnd(9)} |`,
  `| ${second.padEnd(9)} |`,
  "'-----------'",
]
const robot = (antenna: string, eyes: string, mouth: string) => [
  `      ${antenna}      `,
  "  .---'---.  ",
  ` [| ${eyes} |] `,
  `  |  ${mouth}  |  `,
  "  '-------'  ",
]
const mouthOpen = (dots: string) => ['  .---.      ', " /   .-'     ", `|   <  ${dots}`, " \\   '-.     ", "  '---'      "]
const mouthShut = (dots: string) => ['  .---.      ', ' /     \\     ', `|   ---${dots}`, ' \\     /     ', "  '---'      "]
/** A test checklist: '.' waiting, 'x' failed, 'v' passed. */
const checklist = (marks: string) => ['  .--[=]--.  ', ...[...marks].map((m) => `  | ${m} --- |  `), "  '-------'  "]
/** An office block; each argument is one floor of five windows. */
const offices = (top: string, middle: string, low: string) => [
  '    .---.    ',
  ` .--|${top}|--. `,
  ` |${middle.slice(0, 2)}|${middle.slice(2, 5)}|${middle.slice(5)}| `,
  ` |${low.slice(0, 2)}|${low.slice(2, 5)}|${low.slice(5)}| `,
  " '--'---'--' ",
]

const FRAMES: Record<string, string[][]> = {
  swe: [
    codeWindow('> _', ''),
    codeWindow('> b_', ''),
    codeWindow('> bui_', ''),
    codeWindow('> build_', ''),
    codeWindow('> build', '[#    ]'),
    codeWindow('> build', '[###  ]'),
    codeWindow('> build', '[#####]'),
    codeWindow('> build', '</> ok'),
    codeWindow('> build', '</> ok _'),
    codeWindow('> build', '</> ok'),
  ],
  ai: [
    robot('.', 'o   o', "'-'"),
    robot('o', 'o   o', "'-'"),
    robot('*', 'o   o', "'-'"),
    robot('o', '-   -', "'-'"),
    robot('.', 'o   o', "'-'"),
    robot('o', ' o  o', "'o'"),
    robot('*', 'o   o', "'o'"),
    robot('o', 'o   o', "'-'"),
  ],
  qa: ['...', 'v..', 'vx.', 'vx.', 'vv.', 'vvv', 'vvv', 'vvv'].map(checklist),
  ent: [
    offices('# .', '. . ## ', '# #   .'),
    offices('# #', '. . .# ', '# #  #.'),
    offices('. #', '# # .# ', '. #  #.'),
    offices('. #', '# # # .', '. .  ##'),
    offices('# #', '# . # .', '# .  .#'),
    offices('# .', '. . # #', '# #  .#'),
  ],
  game: [mouthOpen(' o  o '), mouthShut('o  o  '), mouthOpen('o  o  '), mouthShut('  o  o'), mouthOpen(' o  o '), mouthShut('o  o  ')],
}
// No row underneath: the name goes there.
const PAD_X = 4
const PAD_TOP = 1
const RAMP = ' .:+*'

/** A halo of loose characters around an icon: dense near its outline, thinning outwards, flickering as it plays. */
function halo(frame: string[], step: number) {
  const cols = 13 + PAD_X * 2
  const rows = frame.length + PAD_TOP
  const cx = (cols - 1) / 2
  const cy = PAD_TOP + 2
  return Array.from({ length: rows }, (_, y) => {
    const line = frame[y - PAD_TOP] ?? ''
    // Keep clear of the drawing itself, from its first mark to its last.
    const from = line.search(/\S/) + PAD_X
    const to = line.trimEnd().length - 1 + PAD_X
    return Array.from({ length: cols }, (_, x) => {
      if (line.trim() && x >= from - 1 && x <= to + 1) return ' '
      const distance = Math.hypot((x - cx) / (cols / 2), (y - cy) / 4.6)
      const flicker = Math.sin(x * 1.7 + y * 2.9 + step * 0.8) * Math.sin(x * 0.9 - y * 1.3 - step * 0.5)
      const level = Math.floor((1.08 - distance + flicker * 0.32) * 5)
      return RAMP[Math.max(0, Math.min(RAMP.length - 1, level))]
    }).join('')
  }).join('\n')
}

/** With motion off, each icon rests on its most readable frame. */
const STILL: Record<string, number> = { swe: 7, ai: 2, game: 0, qa: 5, ent: 1 }

export function AsciiRoles() {
  const { b, t } = useI18n()
  const still = useMotionReduced()
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (still) return
    const id = window.setInterval(() => {
      // Nothing to draw once the hero has scrolled away.
      if (window.scrollY < window.innerHeight) setTick((n) => n + 1)
    }, FRAME_MS)
    return () => window.clearInterval(id)
  }, [still])

  const showProjects = (id: Discipline) => {
    window.dispatchEvent(new CustomEvent('show-projects', { detail: id }))
    document.getElementById('projects')?.scrollIntoView({ behavior: 'smooth' })
  }

  const showJob = (id: string) => {
    const card = document.getElementById(`job-${id}`)
    if (!card) return
    card.scrollIntoView({ behavior: 'smooth', block: 'center' })
    card.classList.remove('spotlight')
    // Reading the size restarts the glow when the same icon is clicked again.
    void card.offsetWidth
    card.classList.add('spotlight')
  }

  const icon = (role: { id: string; label: L }, href: string, onOpen: () => void) => {
    const frames = FRAMES[role.id]
    const frame = frames[still ? STILL[role.id] : tick % frames.length]
    return (
      <li key={role.id}>
        <a
          href={href}
          className={`ascii-role r-${role.id}`}
          aria-label={b(role.label)}
          onClick={(e) => {
            e.preventDefault()
            onOpen()
          }}
        >
          <span className="ascii-art" dir="ltr" aria-hidden="true">
            <pre className="ascii-halo">{halo(frame, still ? 0 : tick)}</pre>
            <pre>{frame.join('\n')}</pre>
          </span>
          <span className="ascii-role-name" aria-hidden="true">{b(role.label)}</span>
        </a>
      </li>
    )
  }

  return (
    <div className="ascii-roles">
      <ul>{profile.heroRoles.build.map((role) => icon(role, '#projects', () => showProjects(role.id)))}</ul>
      <p className="ascii-divider">{t('nav_experience')}</p>
      <ul>{profile.heroRoles.work.map((role) => icon(role, `#job-${role.id}`, () => showJob(role.id)))}</ul>
    </div>
  )
}
