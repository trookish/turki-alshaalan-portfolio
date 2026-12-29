import type { L } from '../i18n/types'

export type Discipline = 'swe' | 'ai' | 'game'

export interface TeamMember {
  name: L
  role: L
}

export interface TeamGroup {
  label?: L
  members: TeamMember[]
}

export type ProjectLinkKind = 'repo' | 'play' | 'release' | 'store' | 'case' | 'test' | 'itch'

export interface ProjectLink {
  kind: ProjectLinkKind
  href: string
}

export type Slide =
  | { type: 'image'; src: string; title: L; desc: L }
  | { type: 'video'; id: string; title: L; desc: L }
  /** A film recorded from the running product and served from this site. */
  | { type: 'clip'; mp4: string; webm?: string; poster: string; title: L; desc: L }

export interface Project {
  id: string
  title: L
  description: L
  cover: string
  coverContain?: boolean
  disciplines: Discipline[]
  tags: L[]
  featured?: boolean
  badge?: L
  note?: L
  links?: ProjectLink[]
  /** The play link targets an itch.io embed that can run inside this site's own player window. */
  embedPlay?: boolean
  teams?: TeamGroup[]
  gallery?: Slide[]
  video?: { id: string; title: L }
}

/** Areas of work shown in the introduction: the project disciplines plus the job roles. */
export type Focus = Discipline | 'qa' | 'ent'

export interface SkillCategory {
  name: L
  discipline: Discipline | 'core'
  items: L[]
}

export interface ExperienceItem {
  title: L
  organization: L
  description: L
  date: L
  logo: string
  /** Sharper file for the big picture on the site; the PDF keeps `logo`, which reads on white paper. */
  logoLarge?: string
  /** Colour behind the logo, to match its own background. White when missing. */
  logoBg?: string
  /** Scales the logo inside its picture area. */
  logoZoom?: number
  /** The icon at the top of the page that jumps to this job. */
  focus?: Focus
  /** Shows the role as the current one. */
  current?: boolean
  href?: string
  /** Ids into data/projects.ts, shown as links that jump to the project and open it. */
  projects?: string[]
}

export interface EducationItem {
  degree: L
  institution: L
  date: L
  detail: L
  logo: string
  activities?: { label: L; icon: string }[]
}

export interface EducationTrack {
  title: L
  items: EducationItem[]
}

export interface Certification {
  id: string
  title: L
  issuer: L
  date: L
  image: string
}

export interface Achievement {
  id: string
  title: L
  issuer: L
  date: L
  cover: string
  projectLabel: L
  projectTitle: L
  projectDesc: L
  projectImage?: string
  gallery?: Slide[]
  team?: TeamMember[]
  mentor?: TeamMember[]
  tags: L[]
  disciplines: Discipline[]
}
