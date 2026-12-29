import type { L } from '../i18n/types'
import type { Focus } from './types'

export const profile = {
  name: { en: 'Turki Alshaalan', ar: 'تركي الشعلان' } satisfies L,
  nameFirst: { en: 'Turki', ar: 'تركي' } satisfies L,
  nameLast: { en: 'Alshaalan', ar: 'الشعلان' } satisfies L,
  headline: {
    en: 'IT Graduate · IMSIU · QA · Enterprise Apps · Software · AI · Games',
    ar: 'خريج تقنية معلومات من جامعة الإمام · ضمان جودة · تطبيقات مؤسسات · برمجيات · ذكاء · ألعاب',
  } satisfies L,
  email: 'trookishgamedev@gmail.com',
  location: { en: 'Riyadh, Saudi Arabia', ar: 'الرياض، المملكة العربية السعودية' } satisfies L,
  linkedin: 'https://linkedin.com/in/turki-alshaalan',
  github: 'https://github.com/trookish',
  itch: 'https://trookish.itch.io/',
  twitter: 'https://x.com/trookishln',
  /** Discord has no public link for a username, so the site copies it instead. */
  discord: 'trookishs',
  /** Web address of scripts/contact-form.gs once deployed. While empty, the form uses FormSubmit. */
  contactEndpoint: '',
  cv: 'CV/Turki_Alshalaan_CV.pdf',
  cvDownloadName: 'Turki_Alshaalan_CV.pdf',
  photo: 'images/PFP/profile.webp',

  disciplines: [
    { id: 'qa' as Focus, label: { en: 'Quality Assurance', ar: 'ضمان الجودة' } satisfies L },
    { id: 'ent' as Focus, label: { en: 'Enterprise Applications', ar: 'تطبيقات المؤسسات' } satisfies L },
    { id: 'swe' as Focus, label: { en: 'Software Engineer', ar: 'مهندس برمجيات' } satisfies L },
    { id: 'ai' as Focus, label: { en: 'AI Developer', ar: 'مطوّر ذكاء اصطناعي' } satisfies L },
    { id: 'game' as Focus, label: { en: 'Game Developer', ar: 'مطوّر ألعاب' } satisfies L },
  ],

  /** The icons under the name: what I build on top, where I have worked under the divider. The full titles above are for the PDF. */
  heroRoles: {
    build: [
      { id: 'game' as const, label: { en: 'Game Dev', ar: 'تطوير ألعاب' } satisfies L },
      { id: 'ai' as const, label: { en: 'AI Dev', ar: 'تطوير ذكاء اصطناعي' } satisfies L },
      { id: 'swe' as const, label: { en: 'Software Dev', ar: 'تطوير برمجيات' } satisfies L },
    ],
    work: [
      { id: 'qa' as const, label: { en: 'Quality Assurance', ar: 'ضمان الجودة' } satisfies L },
      { id: 'ent' as const, label: { en: 'Enterprise Apps', ar: 'تطبيقات المؤسسات' } satisfies L },
    ],
  },

  topics: [
    { id: 'ai' as Focus, label: { en: 'AI', ar: 'ذكاء اصطناعي' } satisfies L },
    { id: 'game' as Focus, label: { en: 'Games', ar: 'ألعاب' } satisfies L },
    { id: 'swe' as Focus, label: { en: 'Software', ar: 'برمجيات' } satisfies L },
  ],

  /** Formal summary for the PDF cover, where job titles belong. */
  summary: {
    en: "I'm Turki — an IT graduate from <strong>Imam Muhammad ibn Saud Islamic University</strong>, based in Riyadh. I work as a <strong>Quality Assurance Specialist</strong> at <strong>Thaka Holding</strong>. Before that I was an <strong>Enterprise Applications</strong> intern at <strong>Lumi Car Rental</strong>, where I built a license-plate price predictor and a driving game. Both are in this portfolio, working. I work in Arabic and English.",
    ar: 'أنا تركي — خريج تقنية معلومات من <strong>جامعة الإمام محمد بن سعود الإسلامية</strong>، مقيم في الرياض. أشتغل حالياً <strong>أخصائي ضمان جودة</strong> في <strong>ذكاء القابضة</strong>. وقبلها كان تدريبي التعاوني في <strong>تطبيقات المؤسسات</strong> لدى <strong>لومي لتأجير السيارات</strong>، وبنيت فيه نظام تسعير لوحات ولعبة قيادة. الاثنين موجودين هنا وشغّالين. أشتغل بالعربية والإنجليزية.',
  } satisfies L,

  about: [
    {
      labelKey: 'about_focus_1' as const,
      text: {
        en: "I'm Turki, and I live in [[riyadh|Riyadh]]. I've been into computers since I was a kid. Games were a part of that, and wanting to make my own is how I started building things. I studied IT at [[school|Imam Muhammad ibn Saud Islamic University]], and on the side I kept learning through online courses, a bootcamp at [[tuwaiq|Tuwaiq Academy]] and game jams. I speak Arabic and English.",
        ar: 'أنا تركي، عايش في [[riyadh|الرياض]]. من وأنا صغير وأنا مهتم بالكمبيوتر. الألعاب كانت جزء من هالشي، ولأن ودّي أسوي لعبتي بديت أبني أشياء بنفسي. درست تقنية المعلومات في [[school|جامعة الإمام محمد بن سعود الإسلامية]]، وعلى جنب كملت أتعلم من دورات أونلاين ومعسكر في [[tuwaiq|أكاديمية طويق]] وهاكاثونات ألعاب. وأتكلم عربي وإنجليزي.',
      } satisfies L,
    },
    {
      labelKey: 'about_focus_2' as const,
      text: {
        en: "I've made games in [[unity|Unity]], like [[scary-library|The Scary Library]] and [[lumi-city-rush|Lumi City Rush]]. I've also made AI tools, and apps like [[masarflow|MasarFlow]] and [[dragdone|DragDone]]. Some were solo, some with a team. Other than Unity, I use [[blender|Blender]], [[python|Python]] and [[react|React]]. For AI, I use [[claude|Claude]], [[chatgpt|ChatGPT]], and models like [[deepseek|DeepSeek]] through [[opencode|OpenCode]].",
        ar: 'سويت ألعاب بـ [[unity|Unity]] مثل [[scary-library|The Scary Library]] و[[lumi-city-rush|لومي سيتي رش]]. وسويت بعد أدوات ذكاء اصطناعي، وتطبيقات مثل [[masarflow|MasarFlow]] و[[dragdone|DragDone]]. بعضها لحالي وبعضها مع فريق. وغير Unity أستخدم [[blender|Blender]] و[[python|Python]] و[[react|React]]. وفي الذكاء الاصطناعي أستخدم [[claude|Claude]] و[[chatgpt|ChatGPT]]، ونماذج مثل [[deepseek|DeepSeek]] عن طريق [[opencode|OpenCode]].',
      } satisfies L,
    },
    {
      labelKey: 'about_focus_3' as const,
      text: {
        en: "I use AI to enhance my work, in game dev, software and the jobs I've had. The work is still mine, and I always test it myself before I call it done. I've also dug deep into AI itself, so I know it well and I'm not just following the trend. I check in with the team to see how it's going and what could be better. I get stuck sometimes like anyone, but I stay on it until it works.",
        ar: 'أستخدم الذكاء الاصطناعي عشان أعزّز شغلي، في الألعاب والبرمجيات والوظائف اللي اشتغلت فيها. الشغل يبقى شغلي، ودايم أجرّبه بنفسي قبل ما أقول خلص. وتعمّقت في الذكاء الاصطناعي نفسه، فأعرفه زين ومو بس ماشي مع الترند. وأتابع مع الفريق كيف ماشي الشغل ووش اللي ممكن يتحسن. أحياناً أعلق في شي مثل أي أحد، بس أكمل عليه لين يضبط.',
      } satisfies L,
    },
  ],

  stats: [
    { value: '1+', labelKey: 'about_exp_label' as const, href: '#experience' },
    { value: '15+', labelKey: 'about_proj_label' as const, href: '#projects' },
    { value: '4.16', labelKey: 'about_gpa_label' as const, href: '#education' },
    { value: '9', labelKey: 'about_cert_label' as const, href: '#certifications' },
    { value: '8', labelKey: 'about_skills_label' as const, href: '#skills' },
    { value: '2', labelKey: 'about_ach_label' as const, href: '#achievements' },
  ],
}
