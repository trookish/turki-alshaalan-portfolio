import { useEffect, useMemo, useState } from 'react'
import { useI18n } from '../i18n/LanguageContext'
import { messages } from '../i18n/messages'
import { estimatePlate } from '../lib/plateModel'
import type { PlateMarket } from '../lib/plateModel'
import type { PlateModelJson } from '../lib/predict'

const LETTERS = ['A', 'B', 'D', 'E', 'G', 'H', 'J', 'K', 'L', 'N', 'R', 'S', 'T', 'U', 'V', 'X', 'Z']
/** The letters as they are printed on the plate. Mirrors `arabic_to_latin` in the model export. */
const LETTER_AR: Record<string, string> = {
  A: 'ا', B: 'ب', D: 'د', E: 'ع', G: 'ق', H: 'ه', J: 'ح', K: 'ك', L: 'ل', N: 'ن',
  R: 'ر', S: 'س', T: 'ط', U: 'و', V: 'ي', X: 'ص', Z: 'م',
}
const inLetters = (code: string) => Array.from(code).map((ch) => LETTER_AR[ch] ?? ch).join(' ')
const TIERS = ['none', '0', '1', '2', '3', '4']
const TYPES = ['none', '21', '22', '23', '1', '10']

/**
 * The product's calculator, rebuilt to run on this page. The weights are the project's own
 * export, loaded lazily so the model never weighs on the first paint of the site.
 */
export function PlateCalculator() {
  const { t, lang } = useI18n()
  const [model, setModel] = useState<PlateModelJson | null>(null)
  const [digits, setDigits] = useState('66')
  const [printed, setPrinted] = useState<[string, string, string]>(['X', 'R', 'Z'])
  const [market, setMarket] = useState<PlateMarket>('mvp')
  const [tier, setTier] = useState('none')
  const [plateType, setPlateType] = useState('none')
  const [advanced, setAdvanced] = useState(false)

  useEffect(() => {
    let alive = true
    import('../data/plate-model.json').then((mod) => {
      if (alive) setModel(mod.default as unknown as PlateModelJson)
    })
    return () => {
      alive = false
    }
  }, [])

  const result = useMemo(() => {
    if (!model) return null
    if (!digits.trim()) return { ok: false as const, error: 'empty' as const }
    return estimatePlate(model, {
      number: digits,
      letters: printed.filter(Boolean).join(''),
      market,
      tier,
      plateType,
    })
  }, [model, digits, printed, market, tier, plateType])

  const num = (n: number) => new Intl.NumberFormat(lang === 'ar' ? 'ar-SA' : 'en-US').format(n)
  // A Saudi plate is printed in both scripts, so the calculator's input and labels
  // always show English and Arabic together, whichever language the site is in.
  const bi = (key: keyof typeof messages) => `${messages[key].en} · ${messages[key].ar}`
  const currency = 'SAR · ريال'
  const shown = printed.join('')
  // The plate face, as the project's own renderer draws it: a physical object that
  // always reads left to right — Arabic digits and letters on top, Latin below,
  // digits on the left, letters on the right, KSA strip at the far right — whichever
  // language the site is in. Each Arabic letter sits above its Latin twin, so the
  // Arabic row runs in printed order, glyph by glyph.
  const EAST = '٠١٢٣٤٥٦٧٨٩'
  const western = digits
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
  const eastern = western.replace(/\d/g, (d) => EAST[Number(d)])
  const latinGlyphs = Array.from(shown)
  const arabicGlyphs = latinGlyphs.map((ch) => LETTER_AR[ch] ?? ch)
  const glyphs = (chars: string[]) =>
    chars.length ? chars.map((ch, i) => <span key={i} className="calc-plate-glyph">{ch}</span>) : <span className="calc-plate-glyph">—</span>

  return (
    <div className="calc">
      <p className="calc-note">{t('calc_note')}</p>

      <div className="calc-plate" dir="ltr" aria-hidden="true">
        <div className="calc-plate-main">
          <div className="calc-plate-row">
            <span className="calc-plate-cell calc-plate-digits calc-plate-ar">{glyphs(Array.from(eastern))}</span>
            <span className="calc-plate-cell calc-plate-letters calc-plate-ar">{glyphs(arabicGlyphs)}</span>
          </div>
          <div className="calc-plate-row calc-plate-row-en">
            <span className="calc-plate-cell calc-plate-digits calc-plate-en">{glyphs(Array.from(western))}</span>
            <span className="calc-plate-cell calc-plate-letters calc-plate-en">{glyphs(latinGlyphs)}</span>
          </div>
        </div>
        <div className="calc-plate-ksa">
          <span className="calc-plate-ksa-ar">السعودية</span>
          <span className="calc-plate-ksa-en">
            K
            <br />S
            <br />A
          </span>
        </div>
      </div>

      <div className="calc-fields">
        <label className="calc-field">
          <span className="calc-label">{bi('calc_digits')}</span>
          <input
            className="calc-input"
            dir="ltr"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            value={digits}
            onChange={(e) => setDigits(e.target.value.replace(/[^\d٠-٩۰-۹]/g, '').slice(0, 4))}
            placeholder="66"
          />
        </label>

        <div className="calc-field">
          <span className="calc-label">{bi('calc_letters')}</span>
          {/* Printed order, left to right on the plate — in both site languages. */}
          <div className="calc-letter-row" dir="ltr">
            {[0, 1, 2].map((i) => (
              <select
                key={i}
                className="calc-select calc-select-letter"
                aria-label={`${bi('calc_letters')} ${i + 1}`}
                value={printed[i]}
                onChange={(e) => {
                  const next = [...printed] as [string, string, string]
                  next[i] = e.target.value
                  setPrinted(next)
                }}
              >
                {i > 0 && <option value="">—</option>}
                {LETTERS.map((l) => (
                  <option key={l} value={l}>
                    {l} · {LETTER_AR[l]}
                  </option>
                ))}
              </select>
            ))}
          </div>
          <span className="calc-hint">{bi('calc_printed_note')}</span>
        </div>

        <div className="calc-field">
          <span className="calc-label">{bi('calc_market')}</span>
          <div className="calc-seg" role="group" aria-label={bi('calc_market')}>
            {(['mvp', 'auction'] as PlateMarket[]).map((m) => (
              <button
                key={m}
                type="button"
                className={`calc-seg-btn ${market === m ? 'is-active' : ''}`}
                aria-pressed={market === m}
                onClick={() => setMarket(m)}
              >
                {bi(m === 'mvp' ? 'calc_market_mvp' : 'calc_market_auction')}
              </button>
            ))}
          </div>
        </div>
      </div>

      <button
        type="button"
        className="calc-advanced-toggle"
        aria-expanded={advanced}
        onClick={() => setAdvanced((v) => !v)}
      >
        {advanced ? '▾' : '▸'} {bi('calc_advanced')}
      </button>

      {advanced && (
        <div className="calc-fields calc-fields-advanced">
          <label className="calc-field">
            <span className="calc-label">{bi('calc_tier')}</span>
            <select className="calc-select" value={tier} onChange={(e) => setTier(e.target.value)}>
              {TIERS.map((v) => (
                <option key={v} value={v}>
                  {v === 'none' ? bi('calc_none') : v}
                </option>
              ))}
            </select>
          </label>
          <label className="calc-field">
            <span className="calc-label">{bi('calc_type')}</span>
            <select className="calc-select" value={plateType} onChange={(e) => setPlateType(e.target.value)}>
              {TYPES.map((v) => (
                <option key={v} value={v}>
                  {v === 'none' ? bi('calc_none') : v}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      <div className="calc-out" aria-live="polite">
        {!model && <p className="calc-loading">{t('calc_loading')}</p>}

        {model && result && !result.ok && (
          <p className="calc-error">
            {result.error === 'invalid_letters' ? t('calc_err_letters') : t('calc_err_plate')}
          </p>
        )}

        {model && result && result.ok && (
          <>
            <div className="calc-price-row">
              <div>
                <span className="calc-label">{bi('calc_estimate')}</span>
                <p className="calc-price">
                  {num(result.price)} <span className="calc-currency">{currency}</span>
                </p>
              </div>
              <div className="calc-key">
                <span className="calc-label">{bi('calc_normalised')}</span>
                <p className="calc-key-value" dir="auto">
                  {result.value} · {Array.from(result.letters).join(' ')} · {inLetters(result.letters)}
                </p>
              </div>
            </div>

            <dl className="calc-ranges">
              <div className="calc-range">
                <dt>{bi('calc_likely')}</dt>
                <dd>
                  {num(result.likely.low)} – {num(result.likely.high)}
                </dd>
              </div>
              <div className="calc-range">
                <dt>{bi('calc_wide')}</dt>
                <dd>
                  {num(result.wide.low)} – {num(result.wide.high)}
                </dd>
              </div>
              <div className="calc-range">
                <dt>{bi('calc_group')}</dt>
                <dd>
                  {bi(market === 'mvp' ? 'calc_market_mvp' : 'calc_market_auction')} · {num(result.digits)}{' '}
                  {t('calc_digits_short')}
                </dd>
              </div>
              <div className="calc-range">
                <dt>{bi('calc_tested')}</dt>
                <dd>{num(result.band.n_tested)}</dd>
              </div>
              <div className="calc-range">
                <dt>{bi('calc_error')}</dt>
                <dd>×{result.band.typical_error_x}</dd>
              </div>
            </dl>

            <p className="calc-caveat">{result.caveat}</p>
            <p className="calc-caveat">{t('calc_accuracy')}</p>
            <p className="calc-meta">
              {model.model_version} · {model.trained_through.slice(0, 10)}
            </p>
          </>
        )}
      </div>
    </div>
  )
}
