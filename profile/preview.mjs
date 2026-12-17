import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'

const root = new URL('../', import.meta.url)
const port = Number(process.env.PORT || 4173)

async function page() {
  const readme = await readFile(new URL('README.md', root), 'utf8')
  const preview = (mode) =>
    readme.replace(/<source[^>]+>/g, '').replaceAll('-light.svg', '-' + mode + '.svg')
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Profile preview · GitHub README</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#0d1117;font:16px/1.5 system-ui,sans-serif}
nav{position:sticky;top:0;padding:12px;text-align:center;background:#161b22;color:#fff}
a{text-decoration:none}
nav a{color:#fff;margin:0 12px}
section{padding:32px 0;scroll-margin-top:48px}
#light{background:white}
article{max-width:896px;margin:auto;padding:0 16px}
p{margin:0 0 16px}
img{vertical-align:middle}
</style>
<nav><a href="#light">Light</a> · <a href="#dark">Dark</a></nav>
<section id="light"><article>${preview('light')}</article></section>
<section id="dark"><article>${preview('dark')}</article></section>
</html>`
}

createServer(async (request, response) => {
  const url = request.url.split('?')[0]
  try {
    if (url === '/') {
      response.setHeader('Content-Type', 'text/html; charset=utf-8')
      response.end(await page())
    } else if (/^\/profile\/cards\/[a-z0-9-]+\.svg$/.test(url)) {
      response.setHeader('Content-Type', 'image/svg+xml')
      response.end(await readFile(new URL(url.slice(1), root)))
    } else {
      response.writeHead(404).end()
    }
  } catch {
    response.writeHead(500).end('Could not load preview. Run npm run render.')
  }
}).listen(port, '127.0.0.1', () => console.log('Preview at http://127.0.0.1:' + port + '/'))
