import type { L } from '../i18n/types'
import type { Discipline } from './types'

export const profile = {
  name: { en: 'Turki Alshaalan', ar: 'تركي الشعلان' } satisfies L,
  nameFirst: { en: 'Turki', ar: 'تركي' } satisfies L,
  nameLast: { en: 'Alshaalan', ar: 'الشعلان' } satisfies L,
  headline: {
    en: 'IT Graduate · IMSIU · Software · AI · Games',
    ar: 'خريج تقنية معلومات من جامعة الإمام · برمجيات · ذكاء · ألعاب',
  } satisfies L,
  email: 'trookishgamedev@gmail.com',
  phone: '+966 53 184 9801',
  phoneHref: 'tel:+966531849801',
  location: { en: 'Riyadh, Saudi Arabia', ar: 'الرياض، المملكة العربية السعودية' } satisfies L,
  linkedin: 'https://linkedin.com/in/turki-alshaalan',
  github: 'https://github.com/trookish',
  itch: 'https://trookish.itch.io/',
  cv: 'CV/Turki_Alshalaan_CV.pdf',
  cvDownloadName: 'Turki_Alshaalan_CV.pdf',
  photo: 'images/PFP/profile.webp',

  disciplines: [
    { id: 'swe' as Discipline, label: { en: 'Software Engineer', ar: 'مهندس برمجيات' } satisfies L },
    { id: 'ai' as Discipline, label: { en: 'AI Developer', ar: 'مطوّر ذكاء اصطناعي' } satisfies L },
    { id: 'game' as Discipline, label: { en: 'Game Developer', ar: 'مطوّر ألعاب' } satisfies L },
  ],

  about: [
    {
      labelKey: 'about_focus_1' as const,
      text: {
        en: "I'm Turki — an IT graduate from <strong>Imam Muhammad ibn Saud Islamic University</strong>, based in Riyadh. I just finished my COOP at <strong>Lumi Car Rental</strong>, where I built a license-plate price predictor and a driving game. Both are in this portfolio, working. I work in Arabic and English.",
        ar: 'أنا تركي — خريج تقنية معلومات من <strong>جامعة الإمام محمد بن سعود الإسلامية</strong>، مقيم في الرياض. توّي خلصت تدريبي التعاوني في <strong>لومي لتأجير السيارات</strong>، وبنيت فيه نظام تسعير لوحات ولعبة قيادة. الاثنين موجودين هنا وشغّالين. أشتغل بالعربية والإنجليزية.',
      } satisfies L,
    },
    {
      labelKey: 'about_focus_2' as const,
      text: {
        en: "I build games in <strong>Unity/C#</strong>, AI tools in <strong>Python</strong>, and web apps when an idea needs a product around it. Shipped so far: itch.io game releases, <strong>DocuMind</strong> (Arabic summarizer on local LLMs), and <strong>MasarFlow</strong> (local-first AI workspace). I use AI coding assistants as a normal part of how I work — heavily, especially on the Lumi projects.",
        ar: 'أشتغل على ألعاب بـ <strong>Unity و C#</strong>، وأدوات ذكاء اصطناعي بـ <strong>Python</strong>، وتطبيقات ويب إذا الفكرة تحتاج منتج كامل. من اللي سلّمته: ألعاب منشورة على itch.io، و<strong>DocuMind</strong> لتلخيص المستندات العربية بنماذج محلية، و<strong>MasarFlow</strong> مساحة عمل ذكية محلية — وأستخدم مساعدات البرمجة بالذكاء الاصطناعي كجزء طبيعي من شغلي، وبكثافة خصوصاً في مشاريع لومي.',
      } satisfies L,
    },
    {
      labelKey: 'about_focus_3' as const,
      text: {
        en: "My usual path: rough prototype, honest feedback, fix what breaks, ship something the next person can just open. Solo or with a team — either is fine.",
        ar: 'مساري المعتاد: نموذج أولي بسرعة، رأي صريح، أصلح اللي يخرب، وأسلّم شي يقدر اللي بعدي يفتحه على طول. لحالي أو مع فريق — الاثنين تمام.',
      } satisfies L,
    },
  ],

  stats: [
    { value: '1+', labelKey: 'about_exp_label' as const, href: '#experience' },
    { value: '15+', labelKey: 'about_proj_label' as const, href: '#projects' },
    { value: '4.16', labelKey: 'about_gpa_label' as const, href: '#education' },
    { value: '9', labelKey: 'about_cert_label' as const, href: '#certifications' },
    { value: '7', labelKey: 'about_skills_label' as const, href: '#skills' },
    { value: '2', labelKey: 'about_ach_label' as const, href: '#achievements' },
  ],
}
