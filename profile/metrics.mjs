export const isoDay = (date) => date.toISOString().slice(0, 10)
export const offset = (day, n) => isoDay(new Date(Date.parse(day) + n * 86400000))

export function streaks(days) {
  let current = null,
    longest = null
  for (const { date, count } of days) {
    if (!count) {
      current = null
      continue
    }
    if (!current || offset(current.end, 1) !== date) current = { start: date, length: 0 }
    current.end = date
    current.length++
    if (!longest || current.length > longest.length) longest = { ...current }
  }
  return { current, longest }
}

// Largest remainders keep the grid and the legend in agreement.
export function percentages(bytes) {
  const rows = Object.entries(bytes)
    .filter(([, size]) => size > 0)
    .sort((a, b) => b[1] - a[1])
  const total = rows.reduce((s, [, size]) => s + size, 0)
  if (!total) return []
  if (rows.length > 5) rows.push(['Other', rows.splice(4).reduce((s, [, size]) => s + size, 0)])
  const shares = rows.map(([name, size]) => {
    const exact = (100 * size) / total
    return { name, value: Math.floor(exact), remainder: exact % 1 }
  })
  const extra = 100 - shares.reduce((s, r) => s + r.value, 0)
  for (const row of [...shares].sort((a, b) => b.remainder - a.remainder).slice(0, extra)) row.value++
  return shares.filter((row) => row.value)
}

// Reproducible demonstration only. Never written to the API cache.
export function sampleData() {
  const days = Array.from({ length: 365 }, (_, i) => {
    const level =
      (i >= 196 && i <= 215) || i >= 359
        ? 1 + (i % 4)
        : i % 7 === 0 || i % 13 === 0 || i === 195 || i === 216 || i === 358
          ? 0
          : Math.floor((Math.sin(26 * i) + 1) * 5371) % 5
    return { date: offset('2025-12-18', i), count: level, level }
  })
  return {
    sample: true,
    days,
    total: days.reduce((n, d) => n + d.count, 0),
    commits: 428,
    prs: 67,
    issues: 14,
    stars: 92,
    repos: 26,
    languages: { Python: 46, TypeScript: 24, Kotlin: 17, Rust: 9, Other: 4 },
  }
}
