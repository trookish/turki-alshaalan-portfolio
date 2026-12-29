import type { L } from '../i18n/types'
import type { Certification, Project } from './types'
import { certifications } from './certifications'
import { educationTracks } from './education'
import { projects } from './projects'

/** Something named in the About text: what its card shows and what a click does. */
export interface Mention {
  name: L
  hint: L
  /** Missing for places, which show a map pin. */
  image?: string
  /** Logos and badges keep their whole shape; screenshots fill the card. */
  contain?: boolean
  /** A black logo that turns white on the dark theme. */
  mono?: boolean
  href: string
  project?: Project
  cert?: Certification
}

const school = educationTracks.flatMap((track) => track.items).find((item) => item.logo.includes('Imam'))
const tuwaiq = educationTracks.flatMap((track) => track.items).find((item) => item.logo.includes('tuwaiq'))
const unity = certifications.find((c) => c.id === 'unity-essentials')
const blender = certifications.find((c) => c.id === 'intro-blender')

const logo = (file: string) => ({ image: `images/Logos/${file}.svg`, contain: true, mono: true })
const same = (s: string): L => ({ en: s, ar: s })
const site = (name: string, file: string, href: string): Mention => ({
  name: same(name),
  hint: { en: 'Open the website', ar: 'افتح الموقع' },
  ...logo(file),
  href,
})

const tools: Record<string, Mention> = {
  python: site('Python', 'Python', 'https://www.python.org/'),
  react: site('React', 'React', 'https://react.dev/'),
  claude: site('Claude', 'Claude', 'https://claude.ai/'),
  chatgpt: site('ChatGPT', 'OpenAI', 'https://chatgpt.com/'),
  deepseek: site('DeepSeek', 'DeepSeek', 'https://www.deepseek.com/'),
  opencode: site('OpenCode', 'OpenCode', 'https://opencode.ai/'),
}

export function findMention(id: string): Mention | null {
  if (id === 'riyadh') {
    return {
      name: { en: 'Riyadh, Saudi Arabia', ar: 'الرياض، السعودية' },
      hint: { en: 'Open in Maps', ar: 'افتح الخريطة' },
      href: 'https://www.google.com/maps/place/Riyadh',
    }
  }
  if (id === 'school' && school) {
    return { name: school.institution, hint: { en: 'See my education', ar: 'شوف تعليمي' }, image: school.logo, contain: true, href: '#education' }
  }
  if (id === 'unity' && unity) {
    return { name: same('Unity'), hint: { en: 'See the certificate', ar: 'شوف الشهادة' }, ...logo('Unity'), href: '#certifications', cert: unity }
  }
  if (id === 'blender' && blender) {
    return { name: same('Blender'), hint: { en: 'See the certificate', ar: 'شوف الشهادة' }, ...logo('Blender'), href: '#certifications', cert: blender }
  }
  if (id === 'tuwaiq' && tuwaiq) {
    return { name: tuwaiq.institution, hint: { en: 'See my education', ar: 'شوف تعليمي' }, image: tuwaiq.logo, contain: true, href: '#education' }
  }
  if (tools[id]) return tools[id]
  const project = projects.find((p) => p.id === id)
  return project
    ? { name: project.title, hint: { en: 'Open the project', ar: 'افتح المشروع' }, image: project.cover, contain: project.coverContain, href: '#projects', project }
    : null
}
