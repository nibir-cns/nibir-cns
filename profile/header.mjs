import sharp from 'sharp'
import { animate, icon, motion, rect, repeat, square } from './drawing.mjs'

// Seven rows, each packed into five bits.
const alphabet = {
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [15, 16, 16, 16, 16, 16, 15],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [15, 16, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [31, 4, 4, 4, 4, 4, 31],
  J: [31, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 25, 21, 19, 19, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 27, 17],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
}

// Interpolate the supplied outline in source coordinates so the background
// rings stay separate from the edge of the mask.
function bounds(outline, y) {
  if (!outline) return [-Infinity, Infinity]
  const index = outline.findIndex(([row]) => row >= y)
  if (index < 1) return [Infinity, -Infinity]
  const [a, left, right] = outline[index - 1]
  const [b, nextLeft, nextRight] = outline[index]
  const t = (y - a) / (b - a)
  return [left + (nextLeft - left) * t, right + (nextRight - right) * t]
}

const pitch = 9
const side = 40 * pitch
export async function portrait({ file, crop, levels, outline }) {
  const pixels = await sharp(new URL(file, import.meta.url).pathname)
    .extract(crop)
    .resize(side, side)
    .greyscale()
    .sharpen({ sigma: 1.2, m1: 0.4, m2: 1.7 })
    .raw()
    .toBuffer()
  const rows = Array.from({ length: side }, (_, y) =>
    bounds(outline, crop.top + ((y + 0.5) * crop.height) / side),
  )
  return Array.from(pixels, (v, i) => {
    const [left, right] = rows[Math.floor(i / side)]
    const x = crop.left + (((i % side) + 0.5) * crop.width) / side
    if (x < left - 5 || x > right + 5) return v < 78 ? 0 : 1
    if ((x < left || x > right) && v < 115) return 0
    return 2 + levels.filter((t) => v >= t).length
  })
}

// A tile still pops as one square. Preserve thin strokes within the tile
// by grouping adjacent samples of the same shade into horizontal runs.
function mosaic(pixels, colors) {
  const cells = repeat(1600, (i) => {
    const x = i % 40,
      y = Math.floor(i / 40)
    const runs = colors.map(() => '')
    const counts = colors.map(() => 0)
    for (let row = 0; row < pitch; row++) {
      const start = (y * pitch + row) * side + x * pitch
      for (let col = 0; col < pitch;) {
        const shade = pixels[start + col]
        let width = 1
        while (col + width < pitch && pixels[start + col + width] === shade) width++
        counts[shade] += width
        runs[shade] += 'M' + col + ' ' + row + 'h' + width + 'v1h-' + width + 'Z'
        col += width
      }
    }
    const base = counts.indexOf(Math.max(...counts))
    const details = runs
      .map((d, k) => (d && k !== base ? `<path fill="${colors[k]}" d="${d}"/>` : ''))
      .join('')
    const delay = (x + y) * 13
    // Slight overlap keeps fractional browser scaling from drawing seams through the emblem.
    const left = 30.75 + x * pitch,
      top = 30.75 + y * pitch
    if (!details) return rect(left, top, 9.5, 9.5, colors[base], 1, motion('pop', delay))
    const tile = `<g transform="translate(${left} ${top}) scale(1.05556)" clip-path="url(#cell)">${rect(0, 0, 9, 9, colors[base], 0)}${details}</g>`
    return animate(tile, delay)
  })
  return `<defs><clipPath id="cell">${rect(0, 0, 9, 9, 'white', 0.6)}</clipPath></defs><g id="portrait">${cells}</g>\n`
}

export function header(config, pixels, theme, text, title) {
  const { squares: s, border, text: ink, secondary: muted, accent } = theme
  const { name, username, location, role } = config
  if (!/^[A-Z]{1,8}$/.test(name)) throw Error('Use 1 to 8 capital letters for the header')
  let body = mosaic(pixels, [s[0], s[1], ...theme.portrait])
  body += rect(421, 32, 2, 356, border)
  body += animate(
    icon('github', 465, 39, 32, ink) + text(512, 64, '@' + username, 25, muted),
    150,
    'fade',
  )
  body += repeat(5, (i) => square(1109 + 27 * i, 45, 20, s[i], 100 * i))
  const cols = name.length * 6 - 1
  const pitch = Math.min(27, 780 / cols)
  const top = 204 - 3.5 * pitch
  const gridCols = Math.round(780 / pitch)
  let seed = 131
  body += repeat(gridCols * 7, (i) => {
    seed = (seed * 16807) % 2147483647
    const col = i % gridCols,
      row = Math.floor(i / gridCols),
      x = 465 + col * pitch,
      y = top + row * pitch
    const bit = alphabet[name[Math.floor(col / 6)]]?.[row] & (16 >> (col % 6))
    const bg = square(x, y, pitch * 0.84, s[seed % 10 < 7 ? 0 : 1], 7 * col + 10 * row)
    return (
      bg +
      (bit ? square(x, y, pitch * 0.84, s[4], 390 + (col * 1100) / gridCols + row * 12, 'light') : '')
    )
  })
  body += animate(
    icon('code', 465, 330, 36, accent) + title(518, 358, role, 30, ink, 'start', 320),
    600,
    'fade',
  )
  body += animate(
    icon('pin', 877, 330, 34, accent) + text(925, 357, location, 28, muted, 'start', 315),
    850,
    'fade',
  )
  return body
}
