const string = (value) => (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '')
const strings = (value) => [...new Set((Array.isArray(value) ? value : []).map(string).filter(Boolean))]
const pairs = (value) =>
  Object.fromEntries(
    Object.entries(value && typeof value === 'object' && !Array.isArray(value) ? value : {})
      .map(([k, v]) => [k, Array.isArray(v) ? strings(v).join(', ') : typeof v === 'boolean' ? (v ? 'Yes' : 'No') : string(v)])
      .filter(([, v]) => v),
  )

export function cleanAnalysis(raw, categories) {
  for (const field of ['title', 'summary', 'category']) {
    if (!string(raw[field])) throw new Error(`The analysis has no ${field}`)
  }
  const category = string(raw.category)
  return {
    title: string(raw.title),
    summary: string(raw.summary),
    why_saved: string(raw.why_saved),
    source: string(raw.source),
    category: categories.find((c) => c.toLowerCase() === category.toLowerCase()) ?? category,
    tags: strings(strings(raw.tags).map((t) => t.toLowerCase())),
    looks_like: string(raw.looks_like),
    recall: strings(raw.recall),
    links: strings(raw.links),
    text: string(raw.text),
    things: (Array.isArray(raw.things) ? raw.things : [])
      .filter((t) => string(t?.name))
      .map((t) => ({ name: string(t.name), type: string(t.type), details: pairs(t.details), ai_added: pairs(t.ai_added) })),
    sensitive: raw.sensitive === true,
    // Anything but a clear "high" counts as unsure, so its original is never removed.
    confidence: raw.confidence === 'high' ? 'high' : 'low',
  }
}

// npm swallows "--limit 10" unless you type "--" first, but still passes "10" on.
// So a harness name, a number or a file name also works alone, and npm's copy of "--limit=10" is read too.
export function parseArgs(argv, env, harnessNames) {
  const options = { harness: '', limit: Infinity, files: [], redo: false }
  const words = argv.flatMap((a) => (/^--(with|limit)=/.test(a) ? [a.slice(a.indexOf('=') + 1)] : [a]))
  for (const key of ['npm_config_with', 'npm_config_limit']) {
    if (env[key] && env[key] !== 'true') words.push(env[key])
  }
  for (const [i, word] of words.entries()) {
    if (word === '--with' || word === '--limit') continue
    if (words[i - 1] === '--with' && !harnessNames.includes(word)) throw new Error(`Unknown harness "${word}". Available: ${harnessNames.join(', ')}`)
    if (word.startsWith('-')) throw new Error(`Unknown option ${word}`)
    if (word === 'redo') options.redo = true
    else if (harnessNames.includes(word)) options.harness = word
    else if (/^\d+$/.test(word)) options.limit = Number(word)
    else if (/\.\w+$/.test(word)) options.files.push(word)
    else throw new Error(`"${word}" is not a harness (${harnessNames.join(', ')}), a number, "redo" or an image name`)
  }
  return options
}
