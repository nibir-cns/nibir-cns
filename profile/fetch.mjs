import { mkdir, rename, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import config from './config.json' with { type: 'json' }
import { isoDay, offset } from './metrics.mjs'

export async function collect(
  token,
  { activityUser, repositoryOwner },
  request = fetch,
  now = new Date(),
) {
  async function graphql(query, variables) {
    const response = await request('https://api.github.com/graphql', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(45000),
    })
    if (!response.ok) throw new Error('GitHub API returned HTTP ' + response.status)
    const { data, errors } = await response.json()
    if (errors?.length) throw new Error(errors.map((e) => e.message).join('\n'))
    if (!data.user) throw new Error('GitHub user not found')
    return data.user
  }

  const from = offset(isoDay(now), -364)
  const user = await graphql(
    `
      query ($login: String!, $from: DateTime!, $to: DateTime!) {
        user(login: $login) {
          followers {
            totalCount
          }
          contributionsCollection(from: $from, to: $to) {
            totalCommitContributions
            totalPullRequestContributions
            totalIssueContributions
            contributionCalendar {
              totalContributions
              weeks {
                contributionDays {
                  date
                  contributionCount
                  contributionLevel
                }
              }
            }
          }
        }
      }
    `,
    { login: activityUser, from: from + 'T00:00:00Z', to: now.toISOString() },
  )
  const activity = user.contributionsCollection
  const calendar = activity.contributionCalendar
  const levels = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE']
  const days = calendar.weeks
    .flatMap((w) => w.contributionDays)
    .filter((d) => d.date >= from && d.date <= isoDay(now))
    .map((d) => ({
      date: d.date,
      count: d.contributionCount,
      level: levels.indexOf(d.contributionLevel),
    }))
  if (!days.length || days.some((d) => d.level < 0)) throw new Error('Invalid contribution calendar')
  const result = {
    activityUser,
    repositoryOwner,
    followers: user.followers.totalCount,
    commits: activity.totalCommitContributions,
    prs: activity.totalPullRequestContributions,
    issues: activity.totalIssueContributions,
    total: calendar.totalContributions,
    days,
    stars: 0,
    repos: 0,
    languages: {},
  }

  const fields = 'edges { size node { name } } pageInfo { hasNextPage endCursor }'
  let cursor = null
  do {
    const { repositories } = await graphql(
      `query($login:String!, $cursor:String) {
    user(login:$login) {
      repositories(first:50,after:$cursor,privacy:PUBLIC,ownerAffiliations:[OWNER]) {
        pageInfo { hasNextPage endCursor }
        nodes { name isFork stargazerCount languages(first:50) { ${fields} } }
      }
    }
  }`,
      { login: repositoryOwner, cursor },
    )
    for (const repo of repositories.nodes) {
      result.repos++
      result.stars += repo.stargazerCount
      if (repo.isFork) continue
      let page = repo.languages
      while (page) {
        for (const { size, node } of page.edges) {
          result.languages[node.name] = (result.languages[node.name] ?? 0) + size
        }
        if (!page.pageInfo.hasNextPage) break
        const next = await graphql(
          `query($login:String!, $repo:String!, $after:String!) {
        user(login:$login) { repository(name:$repo) { languages(first:50,after:$after) { ${fields} } } }
      }`,
          { login: repositoryOwner, repo: repo.name, after: page.pageInfo.endCursor },
        )
        page = next.repository.languages
      }
    }
    cursor = repositories.pageInfo.hasNextPage ? repositories.pageInfo.endCursor : null
  } while (cursor)

  return result
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const token = process.env.GITHUB_TOKEN
  if (!token) {
    console.log('No GITHUB_TOKEN. Skipping fetch. Rendering will use cached or labeled sample data.')
    process.exit(0)
  }
  const result = await collect(token, config)
  const dir = new URL('./data/', import.meta.url)
  await mkdir(dir, { recursive: true })
  await writeFile(new URL('github.tmp', dir), JSON.stringify(result, null, 2) + '\n')
  await rename(new URL('github.tmp', dir), new URL('github.json', dir))
  console.log('Updated profile/data/github.json')
}
