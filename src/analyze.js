import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { cleanAnalysis, parseArgs } from './analysis.js'
import { ask, fillPrompt, pickHarness, readConfig } from './ask.js'
import { harnesses } from './harnesses/index.js'
import { dropDir, exists, itemPath, previewPath, processedDir, readItems, root, setup, writeItem } from './store.js'

const IMAGE = /\.(png|jpe?g|webp|gif|avif|tiff?)$/i
// Moves an original out of the drop folder, only once its record and preview are safely readable.
async function moveOriginal(item, file) {
  if (item.confidence !== 'high') return
  JSON.parse(await fs.readFile(itemPath(item.id), 'utf8'))
  await sharp(previewPath(item.id)).metadata()
  await fs.mkdir(processedDir, { recursive: true })
  const name = (await exists(path.join(processedDir, file))) ? `${item.id}-${file}` : file
  await fs.rename(path.join(dropDir, file), path.join(processedDir, name))
  await writeItem({ ...item, original: `_processed/${name}` })
}

// Phones store the capture date inside the image. The file's own date is often just when it was copied.
async function takenAt(source) {
  const { exif } = await sharp(source).metadata()
  const [, y, m, d, time] = exif?.toString('latin1').match(/(\d{4}):(\d\d):(\d\d) (\d\d:\d\d:\d\d)/) ?? []
  const date = new Date(`${y}-${m}-${d}T${time}`)
  return (Number.isNaN(date.getTime()) ? (await fs.stat(source)).mtime : date).toISOString()
}

const byCount = (values) => {
  const counts = new Map()
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1]).map(([v]) => v)
}

async function main() {
  const config = await readConfig()
  const options = parseArgs(process.argv.slice(2), process.env, Object.keys(harnesses))
  const name = pickHarness(config, options.harness)

  await setup()
  const all = (await fs.readdir(dropDir)).filter((f) => !f.startsWith('.')).sort()
  const unsupported = all.filter((f) => !IMAGE.test(f))
  if (unsupported.length) console.log(`Skipping ${unsupported.length} unsupported: ${unsupported.slice(0, 5).join(', ')}${unsupported.length > 5 ? ', …' : ''}`)
  const missing = options.files.filter((f) => !all.includes(f))
  if (missing.length) throw new Error(`Not in _drop: ${missing.join(', ')}`)

  const items = new Map((await readItems()).map((i) => [i.id, i]))
  const todo = []
  const queued = new Set()
  for (const file of options.files.length ? options.files : all.filter((f) => IMAGE.test(f))) {
    const id = createHash('sha256').update(await fs.readFile(path.join(dropDir, file))).digest('hex').slice(0, 16)
    const known = items.get(id)
    if (known && options.redo) {
      if (!queued.has(id)) todo.push({ id, file })
      queued.add(id)
    } else if (known) {
      if (!(await exists(path.join(root, known.original)))) {
        known.original = `_drop/${file}` // the file was renamed
        await writeItem(known)
      }
      if (config.originals === 'delete') await moveOriginal(known, file)
    } else if (!options.redo && !queued.has(id)) {
      queued.add(id)
      todo.push({ id, file })
    }
  }

  const batch = todo.slice(0, options.limit)
  console.log(`${todo.length} ${options.redo ? 'to redo' : 'new'}, analyzing ${batch.length} with ${name}. Ctrl+C is safe, the next run continues.`)
  let failed = 0
  let failedInARow = 0
  for (const [i, { id, file }] of batch.entries()) {
    const started = Date.now()
    process.stdout.write(`[${i + 1}/${batch.length}] ${file} … `)
    try {
      const source = path.join(dropDir, file)
      const image = await sharp(source).rotate().resize(2576, 2576, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#fff' }).jpeg({ quality: 88 }).toBuffer()
      // Read again each time, so category edits made in the app during a run are respected.
      const current = await readItems()
      const categories = byCount(current.map((x) => x.category))
      const tags = byCount(current.flatMap((x) => x.tags)).slice(0, 150)
      const prompt = await fillPrompt('analyze', { categories: categories.join('\n') || '(none yet)', tags: tags.join(', ') || '(none yet)' })
      const analysis = cleanAnalysis(await ask(name, config, prompt, image), categories)
      const before = current.find((x) => x.id === id)
      if (before?.category_is_yours) Object.assign(analysis, { category: before.category, category_is_yours: true })
      const { width, height } = await sharp(source).rotate().resize(1200, 1600, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 78 }).toFile(previewPath(id))
      const item = { id, original: `_drop/${file}`, added_at: await takenAt(source), analyzed_at: new Date().toISOString(), analyzed_with: name, preview: { width, height }, ...analysis }
      await writeItem(item)
      if (config.originals === 'delete') await moveOriginal(item, file)
      failedInARow = 0
      console.log(`${item.category} / ${item.title} (${Math.round((Date.now() - started) / 1000)}s)`)
    } catch (error) {
      failed++
      console.log(`FAILED: ${error.message}`)
      if (++failedInARow === 3) {
        console.log('Three failures in a row, stopping. You may be signed out or at a usage limit.')
        break
      }
    }
  }
  if (failed) {
    console.log(`${failed} failed. Their images are untouched, run again to retry.`)
    process.exitCode = 1
  }
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
