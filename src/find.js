import { index, search } from '../public/search.js'
import { ask, fillPrompt, pickHarness } from './ask.js'

// shortcut: only the closest 600 images by word search go to the AI, add embeddings if libraries outgrow this.
const MAX_CATALOGUE = 600

const line = (item, n) =>
  [
    `${n}. ${item.title}`,
    item.category,
    item.source,
    `saved ${item.added_at.slice(0, 10)}`,
    `things: ${item.things.map((t) => t.name).join(', ')}`,
    `tags: ${item.tags.join(', ')}`,
    `looks like: ${item.looks_like ?? ''}`,
    `recall: ${(item.recall ?? []).join('; ')}`,
  ].join(' | ').replace(/\s+/g, ' ')

export async function find(query, items, config, wanted) {
  let pool = items
  if (items.length > MAX_CATALOGUE) {
    const close = search(items.map((item) => ({ item, fields: index(item) })), query, { all: true }).map((r) => r.item)
    pool = [...new Set([...close, ...items])].slice(0, MAX_CATALOGUE)
  }
  const reply = await ask(pickHarness(config, wanted), config, await fillPrompt('find', {
    today: new Date().toISOString().slice(0, 10),
    query,
    catalogue: pool.map((item, i) => line(item, i + 1)).join('\n'),
  }))
  const seen = new Set()
  return (Array.isArray(reply.matches) ? reply.matches : [])
    .map((m) => ({ id: pool[m?.n - 1]?.id, why: typeof m?.why === 'string' ? m.why : '' }))
    .filter((m) => m.id && !seen.has(m.id) && seen.add(m.id))
}
