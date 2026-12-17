import sharp from 'sharp'
import { animate, icon, rect, repeat, square } from './drawing.mjs'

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

export async function portrait({ file, crop, highlightWhite, silhouette }) {
  const pixels = await sharp(new URL(file, import.meta.url).pathname)
    .extract(crop)
    .resize(40, 40)
    .greyscale()
    .raw()
    .toBuffer()
  return Array.from(pixels, (v, i) => {
    const y = Math.floor(i / 40)
    // Optional row widths isolate a head against a patterned background.
    if (silhouette) {
      const n = silhouette.findIndex(([row]) => row >= y)
      const [a, u] = silhouette[Math.max(0, n - 1)],
        [b, w] = silhouette[n]
      if (Math.abs((i % 40) - 19.5) > u + ((w - u) * (y - a)) / (b - a || 1)) return 0
    } else if (v > 240) return 0
    const tone = highlightWhite ? v : 255 - v
    return 1 + [25, 45, 70, 110, 155, 210].filter((t) => tone >= t).length
  })
}

function between(a, b) {
  return (
    '#' +
    [1, 3, 5]
      .map((i) =>
        Math.round((parseInt(a.slice(i, i + 2), 16) + parseInt(b.slice(i, i + 2), 16)) / 2)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}

export function header(config, pixels, { squares: s, border, text: ink, secondary: muted }, text) {
  const { name, username, location, role } = config
  if (!/^[A-Z]{1,8}$/.test(name)) throw Error('Use 1 to 8 capital letters for the header')
  const shades = [
    s[0],
    s[1],
    between(s[1], s[2]),
    s[2],
    between(s[2], s[3]),
    s[3],
    between(s[3], s[4]),
    s[4],
  ]
  let body = repeat(1600, (i) => {
    const x = i % 40,
      y = Math.floor(i / 40)
    return square(31 + x * 9, 31 + y * 9, 7.6, shades[pixels[i]], (x + y) * 13)
  })
  body += rect(421, 32, 2, 356, border)
  body += animate(
    icon('github', 465, 39, 32, ink) + text(512, 64, '@' + username, 25, muted, 650),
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
      (bit ? square(x, y, pitch * 0.84, s[3], 390 + (col * 1100) / gridCols + row * 12, 'light') : '')
    )
  })
  body += animate(
    icon('code', 465, 330, 36, s[4]) + text(518, 358, role, 30, ink, 700, 'start', 320),
    600,
    'fade',
  )
  body += animate(
    icon('pin', 877, 330, 34, s[4]) + text(925, 357, location, 28, muted, 550, 'start', 315),
    850,
    'fade',
  )
  return body
}
