import { useI18n } from '../i18n/LanguageContext'
import { LinkedInBtn, Section } from '../components/Section'
import { educationTracks } from '../data/education'
import { linkedinDetails } from '../data/site'

export function Education() {
  const { b, t } = useI18n()

  return (
    <Section id="education" num="04" titleKey="education_title" subtitleKey="education_subtitle">
      <div className="edu-grid grid gap-5 sm:grid-cols-2">
        {educationTracks.flatMap((track, i) =>
          track.items.map((item) => (
            <article key={item.degree.en} className="edu-card window">
              <div className="logo-media">
                <img src={item.logo} alt="" loading="lazy" />
                <span className="edu-track">{i === 0 ? t('edu_onsite') : t('edu_online')}</span>
              </div>
              <div className="logo-body">
                <h3 className="exp-title font-bold text-ink">{b(item.degree)}</h3>
                <p className="text-sm text-green">{b(item.institution)}</p>
                <p className="font-mono text-xs text-ink3">{b(item.date)}</p>
                <p className="text-sm text-ink2">{b(item.detail)}</p>
                {item.activities?.map((act) => (
                  <p key={act.label.en} className="edu-activity">
                    <img src={act.icon} alt="" className="edu-activity-icon" loading="lazy" />
                    {b(act.label)}
                  </p>
                ))}
              </div>
            </article>
          )),
        )}
      </div>
      <LinkedInBtn href={linkedinDetails('education')} labelKey="linkedin_education" />
    </Section>
  )
}
