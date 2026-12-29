# Turki Alshaalan — Portfolio

Terminal × IDE styled portfolio for **Turki Alshaalan** — Quality Assurance × Enterprise Applications × Software × AI × Games.

Live: [trookish.github.io/turki-alshaalan-portfolio](https://trookish.github.io/turki-alshaalan-portfolio/)

## Stack

- **Vite + React 19 + TypeScript**
- **Tailwind CSS v4** (design tokens → utility classes)
- **three.js** battle game (lazy-loaded, code-split)
- **anime.js** scroll timeline, title decode and staggered reveals
- No router — hash anchors + IntersectionObserver

## Features

- EN / AR with full RTL support (`lang` + `dir` on `<html>`)
- Dark (AMOLED terminal) / light (paper) theme
- Print-to-CV via browser print (`print.css`)
- ASCII art backdrop (WebGL) that morphs between nine 3D shapes as the page scrolls
- Status bar of rounded widgets that collapse one by one or all together (persisted), with a motion switch
- 3D souls-like boss fight: skippable boss cinematic, three phases, three difficulties, keyboard + touch
- Hover / click UI sounds (toggleable, persisted)
- Project showcase gallery modal (images + YouTube embeds)
- Certificate zoom modal
- Command palette (`Ctrl+K` / `⌘K`)
- Project filters: Software × Enterprise Apps × AI × Game Dev

## Develop

```bash
npm install
npm run dev
```

## Checks

```bash
npm run lint
npm run build   # tsc -b && vite build
node --test tests/game/*.mjs
```

## Deploy

Push to `main` → GitHub Actions builds and publishes `dist/` to GitHub Pages.

`base: './'` in `vite.config.ts` keeps assets relative for project Pages.

## Structure

```
src/
  components/   # Nav, StatusBar, palette, modals
  data/         # Typed content (projects, skills, certs, …) with {en, ar}
  features/
    ascii/      # Scroll-driven ASCII scene (shapes, renderer, timeline)
    game/       # Battle game runtime + three.js modules (lazy)
    sound/      # Hover/click sound provider
  i18n/         # Message catalog + LanguageProvider
  sections/     # Page sections
  styles/       # tokens, components, print
  theme/        # ThemeProvider
  ui/           # Overlay context (showcase/cert/game/palette)
public/         # images, video, CV
cv/             # CV source (HTML) that renders public/CV/Turki_Alshalaan_CV.pdf
legacy/         # Old vanilla site (reference only, gitignored)
```

## Content

All copy lives in `src/data/*` as `{ en, ar }` pairs. UI chrome strings live in `src/i18n/messages.ts`.
