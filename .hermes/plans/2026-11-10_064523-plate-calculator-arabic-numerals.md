# Plate Calculator Arabic Numerals and Caveat — Implementation Plan

> **For Hermes:** implement task by task (subagent-driven-development, two-stage review). Implementer: @portfolio. UI gate: @uistudio. Final gate: @reviewer.
> **Status:** DRAFT. Waiting for Turki to confirm this is item 1 and to decide D1.

**Goal:** On the Arabic page, the plate calculator shows every number in Arabic-Indic digits with an explicit precision and an Arabic caveat, and the case-study figures follow the same rule.

**Out of scope:** `src/lib/predict.js` and `src/data/plate-model.json` (both pinned to @platelab's export). Any change to model figures. The plural bug "1 listings have ended" (console, @platelab). The case-study video.

**Tech stack:** React + TypeScript (Vite), `Intl.NumberFormat`, node v24.14.0 `node --test` (strips TS types natively; verified with a probe outside the repo).

---

## Current state (HEAD `6201c41`, read 2026-11-10)

| Fact | Evidence |
|---|---|
| `num()` uses the `Intl` default precision (max 3 fraction digits, grouping on) | `src/components/PlateCalculator.tsx:53` |
| The per-band error is printed raw, with Latin digits: `×{result.band.typical_error_x}` (band values 1.283–1.435) | `PlateCalculator.tsx:218` |
| The caveat prints the English string from `predict.js`, whatever the language | `predict.js:205` → `plateModel.ts:63` → `PlateCalculator.tsx:222` |
| The AR accuracy line embeds `×١٫٤٩` and `×١٫٣٥` in running Arabic text with no bidi isolation | `src/i18n/messages.ts:94-97` |
| The case study already uses Arabic-Indic digits with U+066B; `٢٠٠١` is the only figure with no group separator | `src/data/caseStudies.ts:124-138` |
| `predict.js` sha256 = `1b1e8265…` | `sha256sum src/lib/predict.js` |
| The tests are `tests/game/*.test.mjs` and there is no `test` script; the package is `"type": "module"` | `package.json:6-11` |

Probe results (`Intl`, ar-SA, node v24.14.0): `1.223` with 3 digits → `١٫٢٢٣`; `2001` → `٢٬٠٠١`; `1.345` with 2 digits → `١٫٣٥`; **`1.335` with 2 digits → `١٫٣٤`**, because 1.335 is stored as 1.33499… in binary floating point. A tie row therefore has to use an exactly representable value such as `1.125`.

## Decisions

- **D1 (Turki):** the case study writes `٢٬٠٠١` (the `Intl` form, which matches the calculator) instead of `٢٠٠١`. **Default if unanswered: `٢٬٠٠١`.**
- **D2:** every call site passes its precision explicitly; no call inherits the `Intl` defaults. The per-band `×1.223` keeps 3 digits and the model-wide `×1.35` keeps 2. These are different measurements, so the different precision is correct.
- **D3:** the caveat is localised through `messages.ts`. `predict.js` stays byte-identical, and a test fails if the EN message drifts from the caveat in `predict.js`.
- **D4:** a number with a neutral sign (`×`, `–`, `%`) inside Arabic running text is isolated as one LTR unit: `<bdi dir="ltr">` in JSX, LRI U+2066 … PDI U+2069 in plain strings.

## Phase 1: Fix (one sitting, about 60 min)

### Task 1: Pure formatter with required precision
- **Create:** `src/lib/formatNumber.ts` exporting `formatNumber(n: number, lang: 'en' | 'ar', o: { min: number; max: number; group: boolean }): string`, implemented as `new Intl.NumberFormat(lang === 'ar' ? 'ar-SA' : 'en-US', { minimumFractionDigits: o.min, maximumFractionDigits: o.max, useGrouping: o.group, roundingMode: 'halfExpand' }).format(n)`. The module has no imports.
- **Test (write first, run red):** `tests/format.test.mjs` imports `../src/lib/formatNumber.ts` and asserts **literal strings**, never a recomputed `Intl` call:

  | input | opts | ar | en |
  |---|---|---|---|
  | 1.223 | 3/3/off | `١٫٢٢٣` | `1.223` |
  | 1.346 | 2/2/off | `١٫٣٥` | `1.35` |
  | 2001 | 0/0/on | `٢٬٠٠١` | `2,001` |
  | 20000 | 0/0/on | `٢٠٬٠٠٠` | `20,000` |
  | 1.125 (tie) | 2/2/off | `١٫١٣` | `1.13` |
- **Accept:** `node.exe --test tests/format.test.mjs` passes 10 assertions over 5 rows.

### Task 2: Route the calculator through the formatter
- **Modify:** `PlateCalculator.tsx:53`. `num` becomes `(n) => formatNumber(n, lang, { min: 0, max: 0, group: true })` (prices and counts).
- **Modify:** `PlateCalculator.tsx:218` → `<dd><bdi dir="ltr">×{formatNumber(result.band.typical_error_x, lang, { min: 3, max: 3, group: false })}</bdi></dd>`.
- **Accept:** at 390 AR, plate 66 XRZ, the `.calc-range` rows contain no `[0-9]` character (CDP: `document.querySelector('.calc-result').innerText`). EN at 1440 is unchanged except that the error now always shows 3 digits.

### Task 3: Arabic caveat
- **Modify:** `src/i18n/messages.ts`. Add `calc_caveat: { en: <predict.js:205 string verbatim>, ar: <Saudi-register translation; reuse the "not an appraisal and not an offer" wording from caseStudies.ts:148-149> }`.
- **Modify:** `PlateCalculator.tsx:222` → `{t('calc_caveat')}`. Leave `plateModel.ts` alone; its `caveat` field stays as the EN source.
- **Test:** add a test to `tests/format.test.mjs` that reads `src/lib/predict.js` as text, extracts the `caveat:` literal and asserts it equals `messages.calc_caveat.en`. Import `messages.ts` directly, or, if its imports block node, assert by regex on the file text.
- **Accept:** the AR caveat renders in Arabic; the drift test passes; `sha256sum src/lib/predict.js` still starts `1b1e8265`.

### Task 4: Bidi isolation in strings
- **Modify:** `messages.ts:96`. Wrap `×١٫٤٩` and `×١٫٣٥` as `\u2066×١٫٤٩\u2069` and `\u2066×١٫٣٥\u2069`.
- **Accept:** in the 390 AR screenshot, `×` sits on the same side of the number as in the standalone fact cards. @uistudio signs off visually.

### Task 5: Case-study separator (after D1)
- **Modify:** `caseStudies.ts:124` AR `'٢٠٠١'` → `'٢٬٠٠١'` (U+066C).
- **Accept:** @reviewer's five reconciliations still hold: ×1.35←1.346, 2,001←2001, 0.78←0.776, 91–93%←0.912–0.930, 0.63←0.627, with EN and AR rounding the same way.

## Risks and unknowns

| Risk | Mitigation |
|---|---|
| `messages.ts` imports something node cannot resolve, so the drift test cannot import it | Use the regex-on-file fallback named in Task 3 |
| The AR caveat runs longer and wraps differently at 390 | @uistudio checks both widths before sign-off |
| Invisible LRI/PDI characters are hard to review in a diff | Write them as `\u2066` and `\u2069` escapes, never as literal characters |
| ICU differences across browsers for `ar-SA` digits | The live check runs in Chromium only. Safari/Firefox are **unverified** |

No unknowns need @researcher.

## Verification (run in this order; @reviewer re-runs them independently)

```bash
cd C:/Users/trookish/Dev/Web-Projects/Portfolio-Website
sha256sum src/lib/predict.js            # must start 1b1e8265
node.exe --test tests/                  # format tests + existing 67 game tests, 0 failures
npm run lint                            # 0 errors
npm run build                           # tsc -b && vite build succeeds
```
Then, against `vite preview` and again after deploy: CDP at 1440 EN and 390 AR, plate 66 XRZ. Price 20,000, likely 16,500–24,500, wide 7,000–61,500; no Latin digits in the AR result block; no horizontal overflow; screenshots attached by @uistudio.
