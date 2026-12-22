import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
export const dropDir = path.join(root, '_drop')
export const processedDir = path.join(root, '_processed')
const itemsDir = path.join(root, 'data/items')
const previewsDir = path.join(root, 'data/previews')

export const itemPath = (id) => path.join(itemsDir, `${id}.json`)
export const previewPath = (id) => path.join(previewsDir, `${id}.webp`)
export const exists = (file) => fs.access(file).then(() => true, () => false)

export async function setup() {
  for (const dir of [dropDir, itemsDir, previewsDir]) await fs.mkdir(dir, { recursive: true })
}

export async function readItems() {
  const items = []
  for (const name of await fs.readdir(itemsDir)) {
    if (!name.endsWith('.json')) continue
    try {
      items.push(JSON.parse(await fs.readFile(path.join(itemsDir, name), 'utf8')))
    } catch (error) {
      console.error(`Skipping unreadable data/items/${name}: ${error.message}`)
    }
  }
  return items
}

// Write then rename, so stopping midway never leaves half a file.
export async function writeItem(item) {
  const temp = `${itemPath(item.id)}.tmp`
  await fs.writeFile(temp, JSON.stringify(item, null, 2) + '\n')
  await fs.rename(temp, itemPath(item.id))
}
