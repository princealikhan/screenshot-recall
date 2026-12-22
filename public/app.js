import { index, normalize, search, WORDS } from './search.js'

const $ = (id) => document.getElementById(id)
const GROUP_SIZE = 12
let entries = []
let shown = []
let answer = null // what the AI found for the current words: [{ item, why }]
let asking = 0
let ai = 'AI'
const filter = { category: '', tag: '' }

// Everything the AI wrote is added as text, never as HTML.
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...children.flat().filter((c) => c != null && c !== ''))
  return node
}

// Splits text so the words that matched your memory get the yellow marker.
function marked(text, words) {
  if (!words?.size) return [text]
  const parts = []
  let end = 0
  for (const match of text.matchAll(WORDS)) {
    if (!words.has(normalize(match[0]))) continue
    parts.push(text.slice(end, match.index), el('mark', {}, match[0]))
    end = match.index + match[0].length
  }
  return [...parts, text.slice(end)]
}

const count = (values) => {
  const counts = new Map()
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
}
const images = (n) => `${n} ${n === 1 ? 'image' : 'images'}`

async function api(url, data, method) {
  const options = data ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) } : { method }
  const response = await fetch(url, options)
  const result = await response.json()
  if (!response.ok) throw new Error(result.error)
  return result
}

async function load() {
  const { items, harness } = await api('/api/items')
  ai = harness[0].toUpperCase() + harness.slice(1)
  items.sort((a, b) => b.added_at.localeCompare(a.added_at))
  entries = items.map((item) => ({ item, fields: index(item) }))
  answer = answer?.map((r) => ({ ...r, item: items.find((i) => i.id === r.item.id) })).filter((r) => r.item) ?? null
  // A filter whose last image was deleted or moved would leave an empty page.
  if (!items.some((i) => i.category === filter.category)) filter.category = ''
  if (!items.some((i) => (!filter.category || i.category === filter.category) && i.tags.includes(filter.tag))) filter.tag = ''
  render()
}

const loadFailed = (error) => ($('status').textContent = `Could not load your images: ${error.message}`)

function toggle(key, value) {
  filter[key] = filter[key] === value ? '' : value
  render()
}

function filterButton(key, value, label) {
  const button = el('button', { type: 'button', onclick: () => {
    toggle(key, value)
    // The list is redrawn, so keep keyboard focus on the same filter.
    ;[...document.querySelectorAll('nav button')].find((b) => b.dataset.key === key && b.dataset.value === value)?.focus()
  } }, label)
  button.dataset.key = key
  button.dataset.value = value
  button.setAttribute('aria-pressed', filter[key] === value)
  return button
}

function picture(item, props) {
  return el('img', { src: `/previews/${item.id}`, alt: '', ...item.preview, ...props })
}

function tile({ item, why, words }) {
  const node = el('li', {}, el('button', { type: 'button', onclick: () => open(item) },
    picture(item, { loading: 'lazy' }),
    el('strong', {}, marked(item.title, words)),
    el('small', {}, why || item.source)))
  const ratio = item.preview ? item.preview.width / item.preview.height : 0.47
  node.style.setProperty('--ratio', ratio)
  node.classList.toggle('wide', ratio > 1.2)
  return node
}

function best({ item, why, words }) {
  const show = el('button', { type: 'button', onclick: () => open(item) }, picture(item))
  show.setAttribute('aria-label', `Open ${item.title}`)
  return el('article', { className: 'best' }, show,
    el('div', { className: 'best-text' },
      el('h2', {}, marked(item.title, words)),
      why ? el('p', { className: 'reason' }, why) : null,
      el('p', {}, marked(item.summary, words)),
      item.looks_like ? el('p', { className: 'soft' }, marked(item.looks_like, words)) : null,
      el('button', { type: 'button', className: 'primary', onclick: () => open(item) }, 'Open this one')))
}

function groups(results) {
  return count(results.map((r) => r.item.category)).map(([category, total]) => {
    const inside = results.filter((r) => r.item.category === category)
    return el('section', { className: 'group' },
      el('header', {}, el('h2', {}, category),
        total > GROUP_SIZE ? el('button', { type: 'button', onclick: () => { toggle('category', category); scrollTo(0, 0) } }, `Show all ${total}`) : null),
      el('ul', { className: 'sheet' }, inside.slice(0, GROUP_SIZE).map(tile)))
  })
}

function render() {
  const query = $('query').value.trim()
  const found = answer ?? search(entries, query)
  const inCategory = found.filter((r) => !filter.category || r.item.category === filter.category)
  const results = inCategory.filter((r) => !filter.tag || r.item.tags.includes(filter.tag))
  const browsing = !query && !filter.category && !filter.tag

  const categories = count(found.map((r) => r.item.category))
  if (filter.category && !categories.some(([c]) => c === filter.category)) categories.unshift([filter.category, 0])
  $('categories').replaceChildren(
    filterButton('category', '', ['Everything', el('span', {}, String(found.length))]),
    ...categories.map(([c, n]) => filterButton('category', c, [c, el('span', {}, String(n))])))
  const tags = count(inCategory.flatMap((r) => r.item.tags)).slice(0, 18).map(([t]) => t)
  if (filter.tag && !tags.includes(filter.tag)) tags.unshift(filter.tag)
  $('tags').replaceChildren(...tags.map((t) => filterButton('tag', t, [t])))

  $('rename').hidden = !filter.category || Boolean(query)
  $('clear').hidden = !query
  $('ask-button').disabled = !query || !entries.length || asking > 0
  $('ask-button').textContent = asking ? `${ai} is looking…` : `Ask ${ai}`
  $('ask-note').textContent = `Results change as you type. For a vague memory, press Enter and ${ai} reads your notes on every image. Your words and those notes go to ${ai}.`

  $('status').textContent = !entries.length
    ? 'Nothing here yet. Put images in the _drop folder, run "npm run analyze", then reload this page.'
    : answer ? (results.length ? `${ai} found ${images(results.length)}` : `${ai} found nothing that fits. Try another detail, such as a color, a person or where you saw it.`)
    : asking ? `${ai} is looking through ${images(entries.length)}. Quick matches are below.`
    : !results.length ? `No quick matches. Press Enter to ask ${ai}, or clear a filter.`
    : query ? `${images(results.length)} might be it`
    : images(results.length)

  // The dialog steps through images in the order they appear on the page.
  shown = browsing ? categories.flatMap(([c]) => results.filter((r) => r.item.category === c)) : results
  $('results').replaceChildren(...(browsing ? groups(results)
    : query && results.length ? [best(results[0]), el('ul', { className: 'sheet' }, results.slice(1).map(tile))]
    : [el('ul', { className: 'sheet' }, results.map(tile))]))
}

const facts = (data, words) => el('dl', {}, Object.entries(data).flatMap(([k, v]) => [el('dt', {}, k.replaceAll('_', ' ')), el('dd', {}, marked(v, words))]))

function copyButton(text, label) {
  const button = el('button', { type: 'button', onclick: async () => {
    await navigator.clipboard.writeText(text)
    button.textContent = 'Copied'
    setTimeout(() => (button.textContent = label), 1500)
  } }, label)
  return button
}

function link(text) {
  const looksLikeUrl = /^(https?:\/\/)?[\w-]+(\.[\w-]+)+([/?#:]\S*)?$/i.test(text) && !/(\.\.\.|…)$/.test(text)
  if (!looksLikeUrl) return el('span', {}, text)
  return el('a', { href: /^https?:/i.test(text) ? text : `https://${text}`, target: '_blank', rel: 'noopener noreferrer' }, text)
}

function deleteControl(item) {
  const start = el('button', { type: 'button', className: 'danger', onclick: () => {
    start.hidden = true
    question.hidden = false
    keep.focus()
  } }, 'Delete')
  const keep = el('button', { type: 'button', onclick: () => {
    problem.textContent = ''
    question.hidden = true
    start.hidden = false
    start.focus()
  } }, 'Keep it')
  const yes = el('button', { type: 'button', className: 'danger sure', onclick: async () => {
    problem.textContent = ''
    yes.disabled = keep.disabled = true
    try {
      await api(`/api/items/${item.id}`, null, 'DELETE')
    } catch (error) {
      yes.disabled = keep.disabled = false
      problem.textContent = `Could not delete it: ${error.message}`
      yes.focus()
      return
    }
    if (question.isConnected) $('detail').close()
    await load().catch(loadFailed)
    // The tile that had keyboard focus is gone.
    if (!$('detail').open) $('status').focus({ preventScroll: true })
  } }, 'Delete image')
  const problem = el('p', { role: 'alert' })
  // "Keep it" comes first, so a double-click on "Delete" cannot land on "Delete image".
  const question = el('div', { hidden: true, role: 'group' },
    el('p', { id: 'delete-question' }, el('strong', {}, `Delete "${item.title}"?`)),
    el('p', {}, 'The image, its preview and its notes will be deleted from this computer. This cannot be undone.'),
    problem, el('div', { className: 'actions' }, keep, yes))
  question.setAttribute('aria-labelledby', 'delete-question')
  return el('div', { className: 'delete' }, start, question)
}

function step(item, by) {
  const next = shown[shown.findIndex((r) => r.item.id === item.id) + by]
  return el('button', { type: 'button', disabled: !next, onclick: () => open(next.item, by) }, by < 0 ? 'Previous' : 'Next')
}

function open(item, direction) {
  const dialog = $('detail')
  const words = shown.find((r) => r.item.id === item.id)?.words
  const section = (title, ...children) => [el('h3', {}, title), ...children]

  const image = el('img', { src: `/originals/${item.id}`, alt: item.title })
  const original = el('a', { href: `/originals/${item.id}`, target: '_blank' }, 'Open the original image')
  image.onerror = () => {
    image.onerror = null
    image.src = `/previews/${item.id}`
    original.replaceWith('The original is gone, this is the saved preview.')
  }

  const input = el('input', { value: item.category, required: true, maxLength: 60 })
  input.setAttribute('aria-label', 'Category')
  input.setAttribute('list', 'category-names')
  const form = el('form', { className: 'category', onsubmit: async (event) => {
    event.preventDefault()
    try {
      await api(`/api/items/${item.id}`, { category: input.value })
      dialog.close()
      await load()
    } catch (error) {
      alert(error.message)
    }
  } }, input, el('datalist', { id: 'category-names' }, count(entries.map((e) => e.item.category)).map(([value]) => el('option', { value }))), el('button', {}, 'Save category'))

  const things = item.things.map((t) => el('div', { className: 'thing' },
    el('h4', {}, marked(t.name, words)), el('p', { className: 'soft' }, t.type),
    Object.keys(t.details).length ? facts(t.details, words) : null,
    Object.keys(t.ai_added).length ? el('div', { className: 'added' }, el('p', {}, 'Added by AI, not in the image'), facts(t.ai_added, words)) : null))

  const [previous, next] = [step(item, -1), step(item, 1)]
  dialog.replaceChildren(el('div', { className: 'detail' },
    el('div', { className: 'tools' }, previous, next, el('button', { type: 'button', onclick: () => dialog.close() }, 'Close')),
    el('div', { className: 'picture' }, image),
    el('div', { className: 'info' },
      el('h2', { id: 'detail-title' }, marked(item.title, words)),
      item.sensitive ? el('p', { className: 'alert' }, 'This image may show private details such as codes or card numbers.') : null,
      item.confidence === 'low' ? el('p', { className: 'alert' }, 'The AI was unsure about this one.') : null,
      el('p', {}, marked(item.summary, words)),
      item.why_saved ? section('Why you probably saved it', el('p', {}, marked(item.why_saved, words))) : null,
      item.links.length ? section('Links', el('ul', { className: 'links' }, item.links.map((l) => el('li', {}, link(l), copyButton(l, 'Copy'))))) : null,
      things.length ? section('What is in it', ...things) : null,
      item.looks_like ? section('What it looks like', el('p', {}, marked(item.looks_like, words))) : null,
      item.text ? section('Text in the image', copyButton(item.text, 'Copy text'), el('div', { className: 'text' }, marked(item.text, words))) : null,
      item.tags.length ? section('Tags', el('div', { className: 'chips' }, item.tags.map((t) => el('button', { type: 'button', onclick: () => {
        reset()
        Object.assign(filter, { category: '', tag: t })
        dialog.close()
        render()
      } }, t)))) : null,
      section('Category', form),
      section('Saved', el('p', {}, `${new Date(item.added_at).toLocaleDateString(undefined, { dateStyle: 'long' })}${item.source ? `, from ${item.source}` : ''}. `, original)),
      deleteControl(item))))
  if (!dialog.open) dialog.showModal()
  const target = direction < 0 ? previous : next
  if (direction && !target.disabled) target.focus()
}

function reset() {
  $('query').value = ''
  answer = null
  asking = 0
}

let request = 0
async function askAi() {
  const query = $('query').value.trim()
  if (!query || asking || !entries.length) return
  const mine = (asking = ++request)
  answer = null
  render()
  try {
    const { matches } = await api('/api/find', { query })
    if (asking !== mine) return // the words changed while waiting
    answer = matches.map(({ id, why }) => ({ why, item: entries.find((e) => e.item.id === id)?.item })).filter((r) => r.item)
    asking = 0
    render()
  } catch (error) {
    if (asking !== mine) return
    asking = 0
    render()
    $('status').textContent = `${ai} could not search: ${error.message}. Quick matches are below.`
  }
}

$('query').addEventListener('input', () => {
  answer = null
  asking = 0
  render()
})
$('query').addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return
  event.preventDefault()
  askAi()
})
$('ask').addEventListener('submit', (event) => {
  event.preventDefault()
  askAi()
})
$('clear').addEventListener('click', () => {
  reset()
  render()
  $('query').focus()
})
document.addEventListener('keydown', (event) => {
  if (event.target.matches('input, textarea')) return
  if ($('detail').open) {
    const [previous, next] = document.querySelectorAll('.tools button')
    if (event.key === 'ArrowLeft') previous.click()
    if (event.key === 'ArrowRight') next.click()
  } else if (event.key === '/') {
    event.preventDefault()
    $('query').focus()
  }
})
$('detail').addEventListener('click', (event) => event.target === $('detail') && $('detail').close())
$('rename').addEventListener('click', async () => {
  const from = filter.category
  const to = prompt(`New name for "${from}". Use an existing category's name to merge into it.`, from)?.trim()
  if (!to || to === from) return
  if (entries.some((e) => e.item.category === to) && !confirm(`Move everything in "${from}" into "${to}"? This cannot be undone.`)) return
  try {
    await api('/api/categories/rename', { from, to })
    filter.category = to
    await load()
  } catch (error) {
    alert(error.message)
  }
})

load().catch(loadFailed)
