const STOP = new Set(('a about all an and are as at be but by can could did do does find for from get had has have he how i im in is it its just like ' +
  'looking me my of on or remember saw saved screenshot she showing so some somebody someone something stuff that the their them there they thing things ' +
  'this to was were what when where which who will with would you your').split(' '))
const CJK = /[\u3040-\u30ff\u3400-\u9fff]/
export const WORDS = /[\p{L}\p{N}\p{M}]+/gu

export const normalize = (text) => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

// Folds simple English endings, so "scraping", "scraper" and "scrape" meet.
const stem = (word) => {
  let w = word
  if (w.length > 3) w = w.replace(/ies$/, 'y').replace(/([^s])s$/, '$1')
  if (w.length > 5) w = w.replace(/(ing|ed|er)$/, '')
  return w.length > 3 ? w.replace(/e$/, '').replace(/y$/, 'i').replace(/([bdgmnprt])\1$/, '$1') : w
}

const words = (text) => normalize(text).match(WORDS) ?? []
const values = (thing) => [...Object.values(thing.details), ...Object.values(thing.ai_added)]

// Each word in an image keeps the weight of the best place it appears.
export function index(item) {
  const fields = new Map()
  const add = (weight, ...texts) => {
    for (const w of texts.flatMap(words)) if (!(fields.get(w) >= weight)) fields.set(w, weight)
  }
  add(10, item.title, ...item.things.map((t) => t.name))
  add(7, item.category, item.source, ...item.tags, ...item.things.map((t) => t.type), ...(item.recall ?? []))
  add(5, item.looks_like ?? '')
  add(4, item.summary, item.why_saved, ...item.links, ...item.things.flatMap(values))
  add(2, item.text, item.original)
  return fields
}

function editDistance(a, b, max) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    if (Math.min(...next) > max) return max + 1
    row = next
  }
  return row[b.length]
}

// How well a typed word fits each word in the library. Typos count only when nothing closer exists.
function matches(term, vocabulary) {
  const found = new Map()
  const root = stem(term)
  for (const word of vocabulary) {
    if (word === term) found.set(word, 1)
    else if (stem(word) === root) found.set(word, 0.9)
    else if (term.length > 1 && word.startsWith(term)) found.set(word, 0.7)
    else if (CJK.test(term) && word.includes(term)) found.set(word, 0.9)
  }
  const allowed = term.length > 7 ? 2 : term.length > 4 ? 1 : 0
  if (!found.size && allowed) {
    for (const word of vocabulary) {
      if (Math.abs(word.length - term.length) <= allowed && editDistance(term, word, allowed) <= allowed) found.set(word, 0.6)
    }
  }
  return found
}

// Takes a pile of half-remembered words. Rare words count more than common ones, and no single word is required.
// Returns [{ item, words }], best first, where words are the ones in the image that matched.
export function search(entries, query, { all = false } = {}) {
  const typed = [...new Set(words(query))]
  const useful = typed.filter((w) => !STOP.has(w))
  const terms = useful.length ? useful : typed
  if (!terms.length) return entries.map(({ item }) => ({ item, words: new Set() }))

  const vocabulary = new Set(entries.flatMap((e) => [...e.fields.keys()]))
  const results = entries.map(({ item }) => ({ item, words: new Set(), score: 0 }))
  for (const term of terms) {
    const found = matches(term, vocabulary)
    const hits = entries.map(({ fields }) => {
      let best = 0
      const hitWords = []
      for (const [word, quality] of found) {
        if (!fields.has(word)) continue
        hitWords.push(word)
        best = Math.max(best, quality * fields.get(word))
      }
      return { best, hitWords }
    })
    const having = hits.filter((h) => h.best).length
    const rarity = Math.log(1 + entries.length / (having || 1))
    hits.forEach(({ best, hitWords }, i) => {
      results[i].score += best * rarity
      hitWords.forEach((w) => results[i].words.add(w))
    })
  }
  results.sort((a, b) => b.score - a.score)
  const cutoff = all ? 0 : results[0]?.score * 0.35
  return results.filter((r) => r.score > 0 && r.score >= cutoff)
}
