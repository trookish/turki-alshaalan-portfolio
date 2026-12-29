import type { ExperienceItem } from './types'

export const experience: ExperienceItem[] = [
  {
    title: { en: 'Quality Assurance Specialist', ar: 'أخصائي ضمان جودة' },
    organization: { en: 'Thaka Holding', ar: 'ذكاء القابضة' },
    description: {
      en: 'Full-time · On-site in Riyadh, Saudi Arabia',
      ar: 'دوام كامل · حضورياً في الرياض، المملكة العربية السعودية',
    },
    date: { en: 'Dec 2026 – Present', ar: 'ديسمبر 2026 – حتى الآن' },
    logo: 'images/Logos/Thaka.png',
    focus: 'qa',
    logoLarge: 'images/Logos/ThakaHolding-white.png',
    logoBg: '#0a1628',
    logoZoom: 0.85,
    href: 'https://www.linkedin.com/in/turki-alshaalan/details/experience',
    current: true,
  },
  {
    title: { en: 'Enterprise Applications Intern', ar: 'متدرّب تطبيقات المؤسسات' },
    organization: { en: 'Lumi', ar: 'لومي' },
    description: { en: 'On-site in Riyadh, Saudi Arabia', ar: 'حضورياً في الرياض، المملكة العربية السعودية' },
    date: { en: 'Aug 2026 – Dec 2026', ar: 'أغسطس 2026 – ديسمبر 2026' },
    logo: 'images/Logos/Lumi.webp',
    focus: 'ent',
    logoBg: 'rgb(146 213 0)',
    href: 'https://www.linkedin.com/in/turki-alshaalan/details/experience',
    projects: ['saudi-plate-predictor', 'lumi-city-rush'],
  },
]
