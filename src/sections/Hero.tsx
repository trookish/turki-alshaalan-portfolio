import { AsciiRoles } from '../components/AsciiRoles'
import { useI18n } from '../i18n/LanguageContext'
import { profile } from '../data/profile'

export function Hero() {
  const { t, b } = useI18n()

  return (
    <section id="home" className="hero relative overflow-hidden">
      <div className="hero-bg-veil" aria-hidden="true" />

      <div className="relative mx-auto w-full max-w-[1280px] hero-content px-4 sm:px-6 pt-16 pb-24">
        <h1 className="hero-name">
          {b(profile.nameFirst)} <span className="accent">{b(profile.nameLast)}</span>
        </h1>

        <AsciiRoles />

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <a href="#projects" className="btn btn-primary" data-guide="projects">
            {t('hero_btn_projects')}
          </a>
          <a href="#contact" className="btn">
            {t('hero_btn_contact')}
          </a>
        </div>
      </div>

      <div className="scroll-hint" aria-hidden="true">
        ↓ {t('hero_scroll')}
      </div>
    </section>
  )
}
