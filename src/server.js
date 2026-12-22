import fs from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { pickHarness, readConfig } from './ask.js'
import { find } from './find.js'
import { dropDir, exists, itemPath, previewPath, processedDir, readItems, root, setup, writeItem } from './store.js'

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.avif': 'image/avif', '.tif': 'image/tiff', '.tiff': 'image/tiff',
}
const PAGES = { '/': 'index.html', '/app.js': 'app.js', '/search.js': 'search.js', '/style.css': 'style.css', '/font.woff2': 'font.woff2' }

const fail = (status, message) => Object.assign(new Error(message), { status })

async function readItem(id) {
  if (!(await exists(itemPath(id)))) throw fail(404, 'Not found')
  return JSON.parse(await fs.readFile(itemPath(id), 'utf8'))
}

function originalPath(item) {
  const original = path.join(root, item.original)
  if (![dropDir, processedDir].includes(path.dirname(original))) throw fail(404, 'The original image is not in _drop or _processed')
  return original
}

async function body(req) {
  if (req.headers['content-type'] !== 'application/json') throw fail(415, 'Send JSON')
  let text = ''
  for await (const chunk of req) if ((text += chunk).length > 10_000) throw fail(413, 'Too large')
  try {
    return JSON.parse(text)
  } catch {
    throw fail(400, 'Invalid JSON')
  }
}

function categoryName(value) {
  const name = typeof value === 'string' ? value.trim() : ''
  if (!name || name.length > 60) throw fail(400, 'A category needs 1 to 60 characters')
  return name
}

async function handle(req, res) {
  // Other websites open in the same browser must not be able to read or change the library.
  const host = req.headers.host ?? ''
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) throw fail(403, 'Local only')
  if (req.headers.origin && req.headers.origin !== `http://${host}`) throw fail(403, 'Local only')

  const json = (data) => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(data))
  const file = async (name) => {
    if (!(await exists(name))) throw fail(404, 'Not found')
    res.writeHead(200, { 'content-type': TYPES[path.extname(name).toLowerCase()] ?? 'application/octet-stream', 'x-content-type-options': 'nosniff' })
    res.end(await fs.readFile(name))
  }
  const { pathname } = new URL(req.url, 'http://localhost')
  const [, route, id] = pathname.match(/^\/(api\/items|previews|originals)\/([0-9a-f]{16})$/) ?? []

  if (req.method === 'GET') {
    if (Object.hasOwn(PAGES, pathname)) return file(path.join(root, 'public', PAGES[pathname]))
    if (pathname === '/api/items') return json({ items: await readItems(), harness: pickHarness(await readConfig()) })
    if (route === 'previews') return file(previewPath(id))
    if (route === 'originals') return file(originalPath(await readItem(id)))
  }
  if (req.method === 'POST' && route === 'api/items') {
    const category = categoryName((await body(req)).category)
    const item = { ...(await readItem(id)), category, category_is_yours: true }
    await writeItem(item)
    return json(item)
  }
  if (req.method === 'DELETE' && route === 'api/items') {
    // The record goes last, so a failure midway can be retried from the app.
    const files = [originalPath(await readItem(id)), previewPath(id), itemPath(id)]
    try {
      for (const name of files) await fs.rm(name, { force: true })
    } catch (error) {
      throw fail(500, error.message)
    }
    return json({ id })
  }
  if (req.method === 'POST' && pathname === '/api/categories/rename') {
    const { from, to } = await body(req)
    const category = categoryName(to)
    for (const item of await readItems()) if (item.category === from) await writeItem({ ...item, category, category_is_yours: true })
    return json({ category })
  }
  if (req.method === 'POST' && pathname === '/api/find') {
    const { query } = await body(req)
    if (typeof query !== 'string' || !query.trim()) throw fail(400, 'Type what you remember first')
    try {
      return json({ matches: await find(query.trim().slice(0, 4000), await readItems(), await readConfig()) })
    } catch (error) {
      throw fail(502, error.message)
    }
  }
  throw fail(404, 'Not found')
}

export const server = http.createServer((req, res) =>
  handle(req, res).catch((error) => {
    if (!error.status) console.error(error)
    if (!res.headersSent) res.writeHead(error.status ?? 500, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ error: error.status ? error.message : 'Something went wrong, see the terminal' }))
  }),
)

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const port = Number(process.env.PORT) || 4321
  await setup()
  server.on('error', (e) => {
    console.error(e.code === 'EADDRINUSE' ? `Port ${port} is busy. Try: PORT=${port + 1} npm start` : e.message)
    process.exitCode = 1
  })
  server.listen(port, '127.0.0.1', () => console.log(`Open http://localhost:${port}`))
}
