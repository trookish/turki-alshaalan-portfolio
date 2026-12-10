import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { Achievement, Certification, Project, Slide } from '../data/types'

export interface ShowcaseTeam {
  label?: string
  members: { name: string; role: string }[]
}

export interface ShowcaseState {
  /** Set when the project has a written case study, so the window can link to it. */
  caseStudyId?: string
  /** Set when the project has a live in-browser test, so the window can offer it. */
  plateTest?: boolean
  /** Set when the project's play link is an itch.io embed playable in this site. */
  itchEmbed?: boolean
  title: string
  description: string
  slides: Slide[]
  tech: string[]
  tags: string[]
  teams: ShowcaseTeam[]
  links: { label: string; href: string }[]
  note?: string
}

export interface ImageViewState {
  src: string
  title?: string
  desc?: string
}

interface OverlayValue {
  showcase: ShowcaseState | null
  openProject: (p: Project) => void
  openAchievement: (a: Achievement) => void
  closeShowcase: () => void
  cert: Certification | null
  openCert: (c: Certification) => void
  closeCert: () => void
  imageView: ImageViewState | null
  openImageView: (v: ImageViewState) => void
  closeImageView: () => void
  gameOpen: boolean
  setGameOpen: (v: boolean) => void
  paletteOpen: boolean
  setPaletteOpen: (v: boolean) => void
  closePalette: () => void
  /** Project id whose case study is open, or null. */
  caseStudyId: string | null
  openCaseStudy: (projectId: string) => void
  closeCaseStudy: () => void
  /** The dedicated plate-calculator window is open. */
  plateTestOpen: boolean
  openPlateTest: () => void
  closePlateTest: () => void
  /** The CV viewer window (scrollable PDF with its own download button) is open. */
  cvOpen: boolean
  openCv: () => void
  closeCv: () => void
  /** The in-site itch.io player window (embedded game) is open. */
  itchOpen: boolean
  openItch: () => void
  closeItch: () => void
}

const OverlayContext = createContext<OverlayValue | null>(null)

interface ProviderProps {
  children: ReactNode
  pick: (s: { en: string; ar: string }) => string
  linkLabels: { repo: string; play: string; release: string; store: string; case: string; test: string; itch: string }
  teamDefault: string
}

export function OverlayProvider({ children, pick, linkLabels, teamDefault }: ProviderProps) {
  const [showcase, setShowcase] = useState<ShowcaseState | null>(null)
  const [cert, setCert] = useState<Certification | null>(null)
  const [imageView, setImageView] = useState<ImageViewState | null>(null)
  const [gameOpen, setGameOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [caseStudyId, setCaseStudyId] = useState<string | null>(null)
  const [plateTestOpen, setPlateTestOpen] = useState(false)
  const [cvOpen, setCvOpen] = useState(false)
  const [itchOpen, setItchOpen] = useState(false)

  const openProject = useCallback(
    (p: Project) => {
      const slides: Slide[] =
        p.gallery && p.gallery.length > 0
          ? p.gallery
          : [{ type: 'image', src: p.cover, title: p.title, desc: p.description }]
      setShowcase({
        caseStudyId: (p.links ?? []).some((l) => l.kind === 'case') ? p.id : undefined,
        plateTest: (p.links ?? []).some((l) => l.kind === 'test') ? true : undefined,
        itchEmbed: p.embedPlay === true ? true : undefined,
        title: pick(p.title),
        description: pick(p.description),
        slides,
        tech: p.tags.map(pick),
        tags: p.disciplines.map((d) => d.toUpperCase()),
        teams: (p.teams ?? []).map((g) => ({
          label: g.label ? pick(g.label) : teamDefault,
          members: g.members.map((m) => ({ name: pick(m.name), role: pick(m.role) })),
        })),
        // 'case', 'test' and embedded-'play' links open windows from the card itself, so
        // they must not also render as external anchors inside the showcase window.
        links: (p.links ?? [])
          .filter((l) => l.kind !== 'case' && l.kind !== 'test' && !(l.kind === 'play' && p.embedPlay))
          .map((l) => ({ label: linkLabels[l.kind], href: l.href })),
        note: p.note ? pick(p.note) : undefined,
      })
    },
    [pick, linkLabels, teamDefault],
  )

  const openAchievement = useCallback(
    (a: Achievement) => {
      const slides: Slide[] = [
        { type: 'image', src: a.cover, title: a.title, desc: a.projectDesc },
      ]
      if (a.projectImage) {
        slides.push({
          type: 'image',
          src: a.projectImage,
          title: a.projectTitle,
          desc: a.projectDesc,
        })
      }
      if (a.gallery) {
        slides.push(...a.gallery)
      }
      setShowcase({
        title: pick(a.title),
        description: pick(a.projectDesc),
        slides,
        tech: [],
        tags: a.tags.map(pick),
        teams: a.team
          ? [
              { label: teamDefault, members: a.team.map((m) => ({ name: pick(m.name), role: pick(m.role) })) },
              ...(a.mentor
                ? [{ members: a.mentor.map((m) => ({ name: pick(m.name), role: pick(m.role) })) }]
                : []),
            ]
          : [],
        links: [],
      })
    },
    [pick, teamDefault],
  )

  useEffect(() => {
    const open =
      showcase !== null ||
      cert !== null ||
      imageView !== null ||
      gameOpen ||
      paletteOpen ||
      caseStudyId !== null ||
      plateTestOpen ||
      cvOpen ||
      itchOpen
    document.body.style.overflow = open ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [showcase, cert, imageView, gameOpen, paletteOpen, caseStudyId, plateTestOpen, cvOpen, itchOpen])

  const value = useMemo<OverlayValue>(
    () => ({
      showcase,
      openProject,
      openAchievement,
      closeShowcase: () => setShowcase(null),
      cert,
      openCert: setCert,
      closeCert: () => setCert(null),
      imageView,
      openImageView: setImageView,
      closeImageView: () => setImageView(null),
      gameOpen,
      setGameOpen,
      paletteOpen,
      setPaletteOpen,
      closePalette: () => setPaletteOpen(false),
      caseStudyId,
      openCaseStudy: setCaseStudyId,
      closeCaseStudy: () => setCaseStudyId(null),
      plateTestOpen,
      openPlateTest: () => setPlateTestOpen(true),
      closePlateTest: () => setPlateTestOpen(false),
      cvOpen,
      openCv: () => setCvOpen(true),
      closeCv: () => setCvOpen(false),
      itchOpen,
      openItch: () => setItchOpen(true),
      closeItch: () => setItchOpen(false),
    }),
    [showcase, openProject, openAchievement, cert, imageView, gameOpen, paletteOpen, caseStudyId, plateTestOpen, cvOpen, itchOpen],
  )

  return <OverlayContext.Provider value={value}>{children}</OverlayContext.Provider>
}

export function useOverlay(): OverlayValue {
  const ctx = useContext(OverlayContext)
  if (!ctx) throw new Error('useOverlay must be used within OverlayProvider')
  return ctx
}
