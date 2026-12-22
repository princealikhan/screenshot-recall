// Measures recall on your own library, so a change to a prompt or to search can be judged by numbers.
// data/recall-checks.json holds [["what you half remember", "IMG_1.PNG"], ...]
import fs from 'node:fs/promises'
import path from 'node:path'
import { index, search } from '../public/search.js'
import { readConfig } from './ask.js'
import { find } from './find.js'
import { readItems, root } from './store.js'

const checks = JSON.parse(await fs.readFile(path.join(root, 'data/recall-checks.json'), 'utf8'))
const items = await readItems()
const entries = items.map((item) => ({ item, fields: index(item) }))
const withAi = process.argv.includes('ai')
const config = await readConfig()

const rankOf = (ids, file) => ids.findIndex((id) => path.basename(items.find((i) => i.id === id).original) === file) + 1
const ranks = []
// Four at a time keeps AI checks short without flooding the CLI.
const queue = [...checks.entries()]
await Promise.all(Array.from({ length: withAi ? 4 : 1 }, async () => {
  for (let next; (next = queue.shift()); ) {
    const [i, [query, file]] = next
    const ids = withAi ? (await find(query, items, config)).map((m) => m.id) : search(entries, query).map((r) => r.item.id)
    ranks[i] = rankOf(ids, file)
  }
}))
for (const [i, [query, file]] of checks.entries()) if (ranks[i] !== 1) console.log(`${ranks[i] ? `ranked ${ranks[i]}` : 'missing '}  ${file}  "${query}"`)
const within = (n) => ranks.filter((r) => r && r <= n).length
console.log(`${withAi ? 'AI' : 'Instant'} search: right image first ${within(1)}/${checks.length}, in top 3 ${within(3)}/${checks.length}, over ${items.length} images`)
