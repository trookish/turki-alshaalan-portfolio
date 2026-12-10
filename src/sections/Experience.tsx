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
      <div className="grid gap-4 max-w-3xl">
        {experience.map((item) => (
          <article key={item.organization.en} className="exp-card window flex gap-4 p-4 md:p-5">
            <div className="h-14 w-14 shrink-0 overflow-hidden border border-line bg-inset">
              <img src={item.logo} alt="" className="h-full w-full object-contain p-1.5" loading="lazy" />
            </div>
            <div className="min-w-0">
              <h3 className="font-mono text-base font-bold text-ink">{b(item.title)}</h3>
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
