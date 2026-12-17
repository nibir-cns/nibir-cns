import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import config from './config.json' with { type: 'json' }
import { drawing, animate, esc, icon, motion, rect, repeat, square } from './drawing.mjs'
import { portrait, header } from './header.mjs'
import { percentages, sampleData, streaks } from './metrics.mjs'

const path = (file) => new URL(file, import.meta.url)
await mkdir(path('cards/'), { recursive: true })
const pixels = await portrait(config.photo)
let data
try {
  data = JSON.parse(await readFile(path('data/github.json'), 'utf8'))
  if (data.activityUser !== config.activityUser || data.repositoryOwner !== config.repositoryOwner)
    data = null
} catch (err) {
  if (err.code !== 'ENOENT') throw err
}
if (!data) {
  console.log('Rendering labeled sample charts. Run npm run fetch with GITHUB_TOKEN for live metrics.')
  data = sampleData()
}
const format = (n) => n.toLocaleString('en-US')
const date = (day, year = false) =>
  new Date(day).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: year ? 'numeric' : undefined,
    timeZone: 'UTC',
  })
const range = (start, end) =>
  start === end
    ? date(end, true)
    : date(start, start.slice(0, 4) !== end.slice(0, 4)) + ' - ' + date(end, true)
const span = (run) => (run ? range(run.start, run.end) : 'No active days')
const { current, longest } = streaks(data.days)
const languages = percentages(data.languages)
const stats = [
  ['Commits', data.commits],
  ['PRs', data.prs],
  ['Issues', data.issues],
  ['Stars', data.stars],
  ['Repos', data.repos],
]
const label = data.sample ? 'Sample data. ' : ''
const cards = new Map()

function wrap(message, max = 40) {
  const lines = ['']
  for (const word of message.split(' ')) {
    if ((lines.at(-1) + ' ' + word).length > max) lines.push(word)
    else lines[lines.length - 1] = (lines.at(-1) + ' ' + word).trim()
  }
  return lines
}

for (const [mode, theme] of Object.entries(config.themes)) {
  const { squares: s, border, card: paper, text: ink, secondary: muted } = theme
  const { text, heading, svg } = drawing(theme, mode)
  async function save(id, w, h, alt, body, url) {
    cards.set(id, { id, alt, url, width: w === 1280 ? 100 : w === 630 ? 49 : 23 })
    await writeFile(path('cards/' + id + '-' + mode + '.svg'), await svg(w, h, alt, body))
  }
  await save(
    'header',
    1280,
    420,
    [config.name, config.role, config.location].join(' · '),
    header(config, pixels, theme, text),
  )

  let log = heading(1280, 'log', 'git log --graph')
  for (const [i, { message, date }] of config.about.entries()) {
    const hash = createHash('sha1').update(message).digest('hex').slice(0, 7)
    const y = 111 + 60 * i,
      delay = i * 355
    if (i) log += rect(48, y - 59, 4, 41, s[2], 1, motion('draw', delay - 280))
    log += square(39, y - 19, 22, s[i ? 2 : 3], delay)
    let row = text(84, y, hash, 24, s[4], 700)
    if (!i) row += text(214, y, '(HEAD -> main)', 22, s[4], 750)
    const x = i ? 214 : 419
    row += text(x, y, message, 23, ink, 550, 'start', 1047 - x)
    row += text(1243, y, date, 22, muted, 500, 'end', 182)
    log += animate(row, delay + 90, 'fade')
  }
  await save(
    'about',
    1280,
    92 + 60 * config.about.length,
    'About. ' + config.about.map((r) => r.message + ' (' + r.date + ')').join('. '),
    log,
  )

  let stack = heading(1280, 'stack', 'Tech stack')
  for (const [i, [name, slug]] of config.stack.entries()) {
    const x = 34 + (i % 8) * 153,
      y = 82 + Math.floor(i / 8) * 153
    const tile =
      rect(x, y, 141, 141, s[0], 13) +
      icon(slug, x + 42, y + 24, 57, ink) +
      text(x + 70.5, y + 116, name, 21, ink, 650, 'middle', 125)
    stack += animate(tile, i * 88, 'flip')
  }
  await save(
    'stack',
    1280,
    103 + 153 * Math.ceil(config.stack.length / 8),
    'Stack. ' + config.stack.map((r) => r[0]).join(', '),
    stack,
  )

  let towers = heading(630, 'chart', 'GitHub stats', '', data.sample)
  const peak = Math.max(1, ...stats.map((r) => r[1]))
  for (const [i, [name, num]] of stats.entries()) {
    const x = 85 + 115 * i,
      blocks = num ? Math.max(1, Math.round((9 * Math.log1p(num)) / Math.log1p(peak))) : 0
    towers += text(x, 331, name, 21, muted, 650, 'middle')
    for (let j = 0; j < blocks; j++) {
      const color = s[1 + Math.floor((3 * j) / Math.max(1, blocks - 1))]
      towers += repeat(4, (k) =>
        square(x - 39 + 20 * k, 279 - j * 20, 17, color, 95 * i + 97 * j + k * 30, 'drop'),
      )
    }
    towers += animate(
      text(x, 282 - blocks * 20, format(num), 27, ink, 800, 'middle', 104),
      i * 95 + blocks * 97 + 70,
      'fade',
    )
  }
  towers += rect(33, 302, 564, 2, border)
  const activity = '@' + config.activityUser,
    owner = '@' + config.repositoryOwner
  towers += text(
    315,
    373,
    activity + ' (year)  ·  ' + owner + ' (all time)',
    18,
    muted,
    500,
    'middle',
    565,
  )
  await save(
    'stats',
    630,
    398,
    label +
      activity +
      ' past year, ' +
      owner +
      ' public stars and repositories. ' +
      stats.map((a) => a.join(' ')).join(', '),
    towers,
  )

  let lang = heading(630, 'grid', 'Languages', '', data.sample)
  const colors = [s[3], s[4], s[2], s[1], muted]
  const fills = languages.flatMap((r, i) => Array(r.value).fill(colors[i]))
  lang += repeat(100, (i) =>
    square(34 + (i % 10) * 26, 85 + Math.floor(i / 10) * 26, 22, fills[i] ?? s[0], i * 17),
  )
  if (!fills.length) lang += text(331, 222, 'No language data', 22, muted)
  languages.forEach(({ name, value }, i) => {
    const y = 220 + (i - (languages.length - 1) / 2) * 50
    lang += animate(
      square(329, y - 17, 19, colors[i]) +
        text(363, y, name, 22, ink, 600, 'start', 173) +
        text(595, y, value + '%', 23, ink, 750, 'end'),
      i * 250,
      'fade',
    )
  })
  lang += text(315, 373, owner + ' / source bytes, excluding forks', 18, muted, 500, 'middle', 560)
  await save(
    'languages',
    630,
    398,
    label +
      owner +
      ' language share by bytes. ' +
      (languages.map((l) => l.name + ' ' + l.value + '%').join(', ') || 'No languages'),
    lang,
  )

  const days = data.days
  const first = days[0].date,
    last = days.at(-1).date
  let graph = heading(
    1280,
    'pulse',
    'Contributions',
    activity + '  /  ' + range(first, last),
    data.sample,
  )
  const skip = new Date(first).getUTCDay()
  const pitch = 795 / Math.ceil((days.length + skip) / 7)
  let lit = 0
  days.forEach(({ date: day, level }, i) => {
    const x = 91 + Math.floor((skip + i) / 7) * pitch,
      y = 120 + ((skip + i) % 7) * 15
    if (day.endsWith('-01') && x < 850) {
      graph += text(
        x,
        103,
        new Date(day).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }),
        18,
        muted,
        550,
      )
    }
    graph += square(x, y, 12, s[level], i * 3)
    if (longest && day >= longest.start && day <= longest.end) {
      graph += square(x, y, 12, s[4], 1400 + lit++ * Math.min(90, 1600 / longest.length), 'run')
    }
  })
  for (const [i, day] of ['Mon', 'Wed', 'Fri'].entries()) graph += text(34, 147 + i * 30, day, 18, muted)
  graph +=
    text(91, 271, 'Less', 18, muted) +
    repeat(5, (i) => square(151 + 21 * i, 257, 16, s[i])) +
    text(265, 271, 'More', 18, muted)
  graph += rect(918, 84, 2, 207, border)
  const metrics = [
    ['Contributions', format(data.total), range(first, last)],
    ['Current streak', current?.length ?? 0, span(current)],
    ['Longest streak', longest?.length ?? 0, span(longest)],
  ]
  for (const [i, [name, num, dates]] of metrics.entries()) {
    const y = 101 + i * 78
    graph += animate(
      text(951, y, name, 21, ink, 650) +
        text(1243, y, num, 28, s[4], 800, 'end') +
        text(951, y + 29, dates, 18, muted, 500, 'start', 292),
      250 + i * 400,
      'fade',
    )
  }
  await save(
    'streak',
    1280,
    322,
    label + activity + '. ' + metrics.map(([n, v, d]) => n + ' ' + v + ' (' + d + ')').join('. '),
    graph,
  )

  await save(
    'projects',
    1280,
    79,
    'Selected projects by ' + owner,
    heading(1280, 'folder', 'Selected projects', owner),
  )
  for (const [i, p] of config.projects.entries()) {
    const lines = wrap(p.description)
    const spacing = Math.min(32, 82 / lines.length)
    let item = animate(
      icon('repo', 33, 30, 34, s[4]) +
        text(85, 58, p.name, 33, ink, 800, 'start', 448) +
        icon('arrow', 561, 30, 33, muted),
      0,
      'fade',
    )
    item += animate(
      lines
        .map((line, j) =>
          text(34, 108 + j * spacing, line, Math.min(23, spacing * 0.85), muted, 500, 'start', 561),
        )
        .join(''),
      240,
      'fade',
    )
    item +=
      square(35, 187, 17, s[3], 520) + animate(text(64, 203, p.language, 22, ink, 700), 540, 'fade')
    let right = 596
    for (const [j, tag] of [...p.tags].reverse().entries()) {
      const width = 24 + tag.length * 12
      right -= width
      item += animate(
        rect(right, 176, width, 38, s[0], 7) + text(right + width / 2, 202, tag, 19, ink, 550, 'middle'),
        830 - 125 * j,
      )
      right -= 10
    }
    await save(
      'project-' + (i + 1),
      630,
      243,
      [p.name, p.description, p.language, ...p.tags].join(' · '),
      item,
      p.url,
    )
  }
  for (const [i, { title, icon: slug, url }] of config.links.entries()) {
    const button =
      animate(icon(slug, 23, 25, 36, s[4]), 50) +
      animate(text(76, 52, title, 24, ink, 700, 'start', 174), 210, 'fade') +
      animate(icon('arrow', 259, 31, 23, muted), 430)
    await save('link-' + (i + 1), 296, 86, title + ' · ' + url.replace('mailto:', ''), button, url)
  }
  const footer =
    icon('terminal', 34, 34, 33, s[4]) +
    text(85, 59, 'git push origin main', 24, ink, 650) +
    repeat(34, (i) => square(415 + i * 15, 44, 12, s[1 + Math.floor(i / 10)], i * 47)) +
    animate(text(1243, 59, 'Everything up-to-date', 23, muted, 600, 'end'), 1750, 'fade')
  await save('footer', 1280, 100, 'git push origin main — Everything up-to-date', footer)
}

function picture({ id, alt, width, url }) {
  const src = 'profile/cards/' + id
  const image = `<picture>
    <source media="(prefers-color-scheme: dark)" srcset="${src}-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="${src}-light.svg">
    <img src="${src}-light.svg" width="${width}%" alt="${esc(alt)}">
  </picture>`
  return url ? `<a href="${esc(url)}">${image}</a>` : image
}
const rows = []
for (const card of cards.values()) {
  const row = rows.at(-1)
  if (!row || row[0].width !== card.width || (row.length + 1) * card.width > 100) rows.push([card])
  else row.push(card)
}
const readme = rows
  .map((row) => '<p align="center">\n  ' + row.map(picture).join('\n  ') + '\n</p>')
  .join('\n\n')
await writeFile(path('../README.md'), readme + '\n')
console.log('Rendered ' + cards.size + ' cards in both themes and README.md')
