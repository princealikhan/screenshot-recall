import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { index, search } from '../public/search.js'
import { cleanAnalysis, parseArgs } from '../src/analysis.js'
import { server } from '../src/server.js'

test('analysis: reuses category spelling, tidies odd shapes, treats missing confidence as low', () => {
  const a = cleanAnalysis({ title: 'Dune', summary: 'A film', category: 'movies', things: [{ name: 'Dune', details: { year: 2021, cast: ['A', 'B'] } }, {}] }, ['Movies'])
  assert.equal(a.category, 'Movies')
  assert.equal(a.confidence, 'low')
  assert.deepEqual(a.things, [{ name: 'Dune', type: '', details: { year: '2021', cast: 'A, B' }, ai_added: {} }])
  assert.throws(() => cleanAnalysis({ title: '', summary: 'x', category: 'y' }, []), /title/)
})

test('arguments: every way of typing the limit works, and typos never start a full run', () => {
  const names = ['claude', 'gemini']
  const expected = { harness: 'gemini', limit: 10, files: [], redo: false }
  assert.deepEqual(parseArgs(['--with', 'gemini', '--limit', '10'], {}, names), expected)
  assert.deepEqual(parseArgs(['--with=gemini', '--limit=10'], {}, names), expected)
  assert.deepEqual(parseArgs(['gemini', '10'], { npm_config_with: 'true', npm_config_limit: 'true' }, names), expected)
  assert.deepEqual(parseArgs([], { npm_config_with: 'gemini', npm_config_limit: '10' }, names), expected)
  assert.deepEqual(parseArgs(['a b.PNG'], {}, names).files, ['a b.PNG'])
  assert.throws(() => parseArgs(['--with', 'codex'], {}, names), /Unknown harness/)
  assert.throws(() => parseArgs(['--limt', '10'], {}, names), /Unknown option/)
})

test('search: a brain dump finds the image by its rare words, through endings and typos', () => {
  const make = (id, title, extra) => {
    const item = { id, title, original: '', category: '', source: '', summary: '', why_saved: '', text: '', tags: [], links: [], things: [], ...extra }
    return { item, fields: index(item) }
  }
  const entries = [
    make(1, 'Email inbox', { text: 'pricing page' }),
    make(2, 'Pricing page', {}),
    make(3, 'Café 東京タワー', {}),
    make(4, 'ScrapeGraphAI', { looks_like: 'Purple banner with a spider logo', recall: ['scrape websites for leads'] }),
  ]
  const ids = (q) => search(entries, q).map((r) => r.item.id)
  assert.deepEqual(ids('that pricing page')[0], 2)
  assert.deepEqual(ids('some guy was scraping a website, i think there was a spider'), [4])
  assert.deepEqual(ids('purpel bannr'), [4])
  assert.deepEqual(ids('mail'), [])
  assert.deepEqual(ids('cafe'), [3])
  assert.deepEqual(ids('タワー'), [3])
  assert.equal(ids('').length, 4)
  assert.ok(search(entries, 'scraping')[0].words.has('scrape'))
})

test('server: refuses other sites and paths outside the app', async () => {
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  const { port } = server.address()
  const status = (path, headers = {}, method = 'GET') => new Promise((resolve, reject) =>
    http.request({ port, host: '127.0.0.1', path, headers, method }, (r) => { r.resume(); resolve(r.statusCode) }).on('error', reject).end())
  assert.equal(await status('/'), 200)
  assert.equal(await status('/', { host: 'evil.example' }), 403)
  assert.equal(await status('/api/items', { origin: 'https://evil.example' }), 403)
  assert.equal(await status('/previews/..%2f..%2fconfig.json'), 404)
  assert.equal(await status('/api/categories/rename', { 'content-type': 'text/plain' }, 'POST'), 415)
  server.close()
})

test('delete: removes the image, preview and record, and nothing else', async (t) => {
  // The store finds its folders from its own location, so this runs a copy of the code in a temporary folder.
  const temp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'recall-')))
  t.after(() => fs.rm(temp, { recursive: true }))
  for (const name of ['src', 'public', 'package.json']) await fs.cp(new URL(`../${name}`, import.meta.url), path.join(temp, name), { recursive: true })
  const load = (name) => import(pathToFileURL(path.join(temp, 'src', name)).href)
  const store = await load('store.js')
  assert.equal(store.root, temp)
  await store.setup()

  const add = async (id, original) => {
    await store.writeItem({ id, original })
    await fs.writeFile(store.previewPath(id), 'preview')
    await fs.writeFile(path.join(temp, original), 'image')
  }
  const [a, b, c] = ['a', 'b', 'c'].map((x) => x.repeat(16))
  await add(a, '_drop/a.png')
  await add(b, '_drop/b.png')
  await add(c, 'keep.png')
  const left = async () => (await fs.readdir(temp, { recursive: true })).filter((f) => /\.(json|webp|png)$/.test(f) && f !== 'package.json').sort()
  const everything = await left()

  const { server: copy } = await load('server.js')
  await new Promise((done) => copy.listen(0, '127.0.0.1', done))
  t.after(() => copy.close())
  const remove = async (id) => (await fetch(`http://127.0.0.1:${copy.address().port}/api/items/${id}`, { method: 'DELETE' })).status

  assert.equal(await remove('0'.repeat(16)), 404)
  assert.equal(await remove(c), 404) // its original is outside _drop and _processed
  assert.deepEqual(await left(), everything)

  // A preview that cannot be removed: the record stays, and a second try finishes the job.
  await fs.rm(store.previewPath(a))
  await fs.mkdir(store.previewPath(a))
  assert.equal(await remove(a), 500)
  assert.ok(await store.exists(store.itemPath(a)))
  await fs.rmdir(store.previewPath(a))
  assert.equal(await remove(a), 200) // the original is already gone here
  assert.deepEqual(await left(), everything.filter((f) => !f.includes('a.png') && !f.includes(a)))
})
