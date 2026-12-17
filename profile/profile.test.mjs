import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import sharp from 'sharp'
import { collect } from './fetch.mjs'
import { streaks, percentages, offset } from './metrics.mjs'
import config from './config.json' with { type: 'json' }

test('streaks respect gaps, year boundaries and inactive days', () => {
  const days = [1, 2, 4, 0, 1, 1].map((count, i) => ({ date: offset('2025-12-30', i), count }))
  const { longest, current } = streaks(days)
  assert.deepEqual(longest, { start: '2025-12-30', end: '2026-01-01', length: 3 })
  assert.equal(current.length, 2)
  assert.equal(streaks(days.slice(0, 4)).current, null)
  assert.equal(streaks([days[0], days[2]]).longest.length, 1)
  assert.deepEqual(streaks([]), { current: null, longest: null })
})

test('language allocation uses exactly 100 cells, with overflow grouped', () => {
  assert.deepEqual(percentages({}), [])
  assert.deepEqual(
    percentages({ a: 1, b: 1, c: 1 }).map((r) => r.value),
    [34, 33, 33],
  )
  const rows = percentages({ A: 33, B: 12, C: 9, D: 6, E: 5, F: 2 })
  assert.equal(rows.length, 5)
  assert.equal(rows.at(-1).name, 'Other')
  assert.equal(
    rows.reduce((s, r) => s + r.value, 0),
    100,
  )
})

test('public data, paginated repos and languages, zero activity and fork exclusion', async () => {
  const paging = (endCursor) => ({ hasNextPage: !!endCursor, endCursor })
  const langs = (size, next) => ({ edges: [{ size, node: { name: 'Python' } }], pageInfo: paging(next) })
  const pages = [
    {
      followers: { totalCount: 8 },
      contributionsCollection: {
        totalCommitContributions: 0,
        totalPullRequestContributions: 0,
        totalIssueContributions: 0,
        contributionCalendar: {
          totalContributions: 0,
          weeks: [
            {
              contributionDays: [
                { date: '2026-10-01', contributionCount: 0, contributionLevel: 'NONE' },
              ],
            },
          ],
        },
      },
    },
    {
      repositories: {
        pageInfo: paging('page2'),
        nodes: [
          { name: 'test', isFork: false, stargazerCount: 2, languages: langs(10, 'more') },
          { name: 'fork', isFork: true, stargazerCount: 1, languages: langs(500) },
        ],
      },
    },
    { repository: { languages: langs(30) } },
    {
      repositories: {
        pageInfo: paging(null),
        nodes: [{ name: 'last', isFork: false, stargazerCount: 3, languages: langs(20) }],
      },
    },
  ]
  const calls = []
  const result = await collect(
    'test',
    config,
    async (url, options) => {
      assert.equal(url, 'https://api.github.com/graphql')
      assert.equal(options.headers.Authorization, 'Bearer test')
      const { query, variables } = JSON.parse(options.body)
      assert.match(query, /user\(login:/)
      calls.push(variables)
      return Response.json({ data: { user: pages.shift() } })
    },
    new Date('2026-10-01T12:00:00Z'),
  )
  assert.deepEqual(
    calls.map((v) => v.login),
    [config.activityUser, ...Array(3).fill(config.repositoryOwner)],
  )
  assert.equal(calls[2].after, 'more')
  assert.equal(calls[3].cursor, 'page2')
  assert.equal(result.languages.Python, 60)
  assert.deepEqual([result.followers, result.stars, result.repos, result.commits], [8, 6, 3, 0])
  assert.deepEqual(result.days, [{ date: '2026-10-01', count: 0, level: 0 }])
})
test('GraphQL errors abort instead of replacing good data', async () => {
  await assert.rejects(
    collect('test', config, async () => Response.json({ errors: [{ message: 'API error' }] })),
    /API error/,
  )
})

test('README embeds paired self-contained SVGs with working local paths', async () => {
  const dir = new URL('./cards/', import.meta.url)
  const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8')
  const files = await readdir(dir)
  assert.equal(files.length, 32)
  assert.equal((readme.match(/<img [^>]*alt="[^"]+"/g) || []).length, 16)
  assert.equal((readme.match(/<a href=/g) || []).length, 8)
  for (const file of files) {
    assert.ok(readme.includes('profile/cards/' + file))
    const svg = await readFile(new URL(file, dir), 'utf8')
    assert.match(svg, /data:font\/woff2;base64,/)
    assert.match(svg, /prefers-reduced-motion/)
    assert.doesNotMatch(svg, /<script|<image|:hover|href=|url\(https?:/)
    const meta = await sharp(Buffer.from(svg)).metadata()
    assert.equal(meta.format, 'svg')
    assert.ok(meta.width && meta.height)
  }
})

test('cards embed the selected Nerd Fonts for exactly the roles used', async () => {
  for (const mode of ['light', 'dark']) {
    const load = async (name) =>
      readFile(new URL('./cards/' + name + '-' + mode + '.svg', import.meta.url), 'utf8')
    const about = await load('about')
    for (const { family } of Object.values(config.fonts)) {
      assert.ok(about.includes("@font-face{font-family:'" + family + "'"))
      assert.ok(about.includes('font-family="' + family + ', monospace"'))
    }
    assert.match(about, /font-family="JetBrainsMono Nerd Font, monospace"[^>]*>git log --graph</)
    assert.match(about, /font-family="CaskaydiaCove Nerd Font, monospace"[^>]*>\w{7}</)
    assert.equal(((await load('link-1')).match(/@font-face/g) || []).length, 1)
  }
})

test('the avatar retains fine strokes inside its 40 by 40 animated tiles', async () => {
  for (const mode of ['light', 'dark']) {
    const svg = await readFile(new URL('./cards/header-' + mode + '.svg', import.meta.url), 'utf8')
    const mosaic = svg.split('<g id="portrait">')[1].split('\n')[0]
    assert.equal((mosaic.match(/class="pop"/g) || []).length, 1600)
    assert.ok(mosaic.includes('clip-path="url(#cell)"'))
    for (const color of config.themes[mode].portrait) assert.ok(mosaic.includes(color))
  }
})
