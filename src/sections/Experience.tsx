import { useI18n } from '../i18n/LanguageContext'
import { useOverlay } from '../ui/OverlayContext'
import { LinkedInBtn, Section } from '../components/Section'
import { experience } from '../data/experience'
import { projects } from '../data/projects'
import { linkedinDetails } from '../data/site'

export function Experience() {
  const { b, t } = useI18n()
  const { openProject } = useOverlay()

  // Jump to the Projects section, then open the project's window once the scroll lands.
  const goToProject = (projectId: string) => {
    const project = projects.find((p) => p.id === projectId)
    if (!project) return
    document.getElementById('projects')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    window.setTimeout(() => openProject(project), 450)
  }

  return (
    <Section id="experience" num="03" titleKey="experience_title" subtitleKey="experience_subtitle">
      <div className="exp-list grid gap-5 md:grid-cols-2">
        {experience.map((item) => (
          <article key={item.organization.en} id={item.focus && `job-${item.focus}`} className={`exp-card window${item.current ? ' is-current' : ''}`}>
            <div className="logo-media logo-media-lg" style={{ background: item.logoBg }}>
              <img src={item.logoLarge ?? item.logo} alt="" loading="lazy" style={{ scale: item.logoZoom }} />
            </div>
            <div className="logo-body">
              <h3 className="exp-title font-mono text-base font-bold text-ink">
                {b(item.title)}
                {item.current && <span className="exp-current">{t('exp_current')}</span>}
              </h3>
              <p className="font-mono text-sm text-green">{b(item.organization)}</p>
              <p className="text-sm text-ink2">{b(item.description)}</p>
              <span className="mt-1 inline-block font-mono text-xs text-ink3">{b(item.date)}</span>
              {item.projects && item.projects.length > 0 && (
                <div className="exp-projects">
                  <span className="exp-projects-label">{t('exp_projects_label')}</span>
                  <div className="exp-project-row">
                    {item.projects.map((projectId) => {
                      const project = projects.find((p) => p.id === projectId)
                      if (!project) return null
                      return (
                        <button
                          key={projectId}
                          type="button"
                          className="exp-project-btn"
                          aria-label={`${t('exp_open_project')}: ${b(project.title)}`}
                          onClick={() => goToProject(projectId)}
                        >
                          {b(project.title)} <span aria-hidden="true">↗</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          </article>
        ))}
      </div>
      <LinkedInBtn href={linkedinDetails('experience')} labelKey="linkedin_experience" />
    </Section>
  )
}
