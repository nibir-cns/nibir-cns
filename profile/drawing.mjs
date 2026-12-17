import { readFile } from 'node:fs/promises'
import * as icons from 'simple-icons'
import subsetFont from 'subset-font'
import config from './config.json' with { type: 'json' }

const logos = new Map(Object.values(icons).map((icon) => [icon.slug, icon.path]))

const fonts = {}
for (const [role, font] of Object.entries(config.fonts)) {
  fonts[role] = { ...font, data: await readFile(new URL('./fonts/' + font.file, import.meta.url)) }
}
const subsets = new Map()
const lines = {
  repo: 'M5 20V5Q5 3 7 3H19V21H7Q5 21 5 19T7 17H19M9 7H15M9 11H13',
  star: 'M12 2L15 9L22 10L17 15L18 22L12 18L6 22L7 15L2 10L9 9Z',
  pin: 'M20 10Q20 15 12 22Q4 15 4 10A8 8 0 1 1 20 10ZM10 8H14V12H10Z',
  code: 'M7 7L2 12L7 17M17 7L22 12L17 17M14 3L10 21',
  arrow: 'M5 19L19 5M6 5H19V18',
  log: 'M6 3H10V7H6ZM6 17H10V21H6ZM8 7V17M15 3H19V7H15ZM17 7V9Q17 13 8 13',
  stack: 'M2 7L12 2L22 7L12 12ZM2 12L12 17L22 12M2 17L12 22L22 17',
  chart: 'M3 20V13H6V20ZM11 20V4H14V20ZM19 20V9H22V20Z',
  grid: 'M3 3H10V10H3ZM14 3H21V10H14ZM3 14H10V21H3ZM14 14H21V21H14Z',
  pulse: 'M1 12H6L10 3L14 21L18 12H23',
  folder: 'M2 5H10L13 8H22V20H2Z',
  terminal: 'M3 5L10 12L3 19M12 19H22',
}

export const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
export const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('')
export const rect = (x, y, w, h, fill, r = 3, attrs = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${attrs}/>`
export const square = (x, y, size, color, delay, kind = 'pop') =>
  rect(x, y, size, size, color, Math.min(4, size * 0.16), delay == null ? '' : motion(kind, delay))
export const motion = (kind, ms) => `class="${kind}" style="animation-delay:${Math.round(ms)}ms"`
export const animate = (content, ms = 0, kind = 'pop') => `<g ${motion(kind, ms)}>${content}</g>`
export const icon = (id, x, y, size, color) => {
  const path = logos.get(id)
  const style = path
    ? `fill="${color}"`
    : `fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`
  return `<path transform="translate(${x} ${y}) scale(${size / 24})" ${style} d="${path ?? lines[id] ?? lines.code}"/>`
}

// Base attributes always describe the complete card, even without animation support.
function css(accent, flash, bright) {
  return `
text {font-variant-ligatures:none;font-synthesis:none}
@media (prefers-reduced-motion: no-preference) {
  .pop,.flip,.drop,.draw,.light,.run,.fade {
    transform-box:fill-box;transform-origin:center;
    animation:pop 12s ease-in-out infinite both;
  }
  .flip {animation-name:flip}
  .drop {animation-name:drop}
  .draw {animation-name:draw;transform-origin:top}
  .light {animation-name:light}
  .run {animation-name:run;--lit:${bright}}
  .fade {animation-name:fade}
}
@keyframes pop {
  0%,96%,100% {opacity:0;transform:scale(.25)}
  2.4% {opacity:1;transform:scale(1.08)}
  4%,91% {opacity:1;transform:scale(1)}
}
@keyframes fade {0%,96%,100% {opacity:0} 4%,91% {opacity:1}}
@keyframes flip {
  0%,96%,100% {opacity:0;transform:perspective(400px) rotateY(-90deg)}
  5%,91% {opacity:1;transform:perspective(400px) rotateY(0deg)}
}
@keyframes drop {
  0%,96%,100% {opacity:0;transform:translateY(-35px)}
  3% {opacity:1;transform:translateY(3px)}
  4%,91% {opacity:1;transform:translateY(0)}
}
@keyframes draw {
  0%,96%,100% {transform:scaleY(0)}
  4%,91% {transform:scaleY(1)}
}
@keyframes light {
  0%,96%,100% {opacity:0;transform:scale(.45)}
  3% {opacity:1;transform:scale(1.06)}
  5%,91% {opacity:1;transform:scale(1)}
  9%,17% {fill:${accent}}
  13% {fill:${flash}}
}
@keyframes run {
  0%,96%,100% {opacity:0;transform:scale(.5)}
  2% {opacity:1;transform:scale(1.22);fill:${flash}}
  5%,91% {fill:var(--lit)}
  4%,91% {opacity:1;transform:scale(1)}
}`
}

export function drawing(theme) {
  const { text: ink, secondary: muted, squares: s, card, border } = theme
  const glyphs = { heading: new Set(), body: new Set() }
  function labelFor(role) {
    const { family, weight } = fonts[role]
    return (x, y, label, size = 24, color = ink, anchor = 'start', limit = Infinity) => {
      for (const c of String(label)) glyphs[role].add(c)
      size = Math.min(size, Math.floor(limit / (String(label).length * 0.61)))
      return `<text x="${x}" y="${y}" font-size="${size}" font-family="${family}, monospace" font-weight="${weight}" fill="${color}" text-anchor="${anchor}">${esc(label)}</text>`
    }
  }
  const text = labelFor('body')
  const title = labelFor('heading')
  function heading(w, id, label, suffix = '', sample = false) {
    let end = w - 34
    let tail = ''
    if (sample) {
      end -= 143
      tail = rect(end, 22, 143, 34, s[0], 7) + text(end + 71, 46, 'Sample data', 18, muted, 'middle')
    } else {
      end -= 60
      tail = repeat(3, (i) => square(end + 22 * i, 31, 16, s[i + 1], i * 120))
    }
    if (suffix) {
      tail += text(end - 18, 46, suffix, 20, muted, 'end')
      end -= suffix.length * 12 + 18
    }
    const start = 96 + label.length * 17
    return (
      icon(id, 34, 23, 31, theme.accent) +
      title(81, 48, label, 28, ink) +
      rect(start, 38, Math.max(0, end - start - 19), 2, border, 1) +
      tail
    )
  }
  async function svg(w, h, alt, content) {
    let faces = ''
    for (const [role, used] of Object.entries(glyphs)) {
      if (!used.size) continue
      const { family, weight, data } = fonts[role]
      const chars = [...used].sort().join('')
      const key = role + ':' + chars
      if (!subsets.has(key)) {
        const bytes = await subsetFont(data, chars, { targetFormat: 'woff2' })
        subsets.set(key, bytes.toString('base64'))
      }
      faces += `@font-face{font-family:'${family}';src:url(data:font/woff2;base64,${subsets.get(key)}) format('woff2');font-weight:${weight}}\n`
      used.clear()
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img">
<title>${esc(alt)}</title>
<style>
${faces}${css(s[4], theme.accent, s[4])}
</style>
${rect(1, 1, w - 2, h - 2, card, 21, `stroke="${border}" stroke-width="2"`)}
${content}
</svg>\n`
  }
  return { text, title, heading, svg }
}
