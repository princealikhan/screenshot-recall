import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { harnesses } from './harnesses/index.js'
import { root } from './store.js'

const TIMEOUT_MS = 5 * 60_000

export async function readConfig() {
  const config = JSON.parse(await fs.readFile(path.join(root, 'config.json'), 'utf8'))
  if (!['keep', 'delete'].includes(config.originals)) throw new Error('In config.json, "originals" must be "keep" or "delete"')
  return config
}

export function pickHarness(config, wanted) {
  const names = Object.keys(harnesses)
  const name = wanted || names.find((n) => process.env[harnesses[n].insideEnv]) || config.harness
  if (!harnesses[name]) throw new Error(`Unknown harness "${name}". Available: ${names.join(', ')}`)
  return name
}

export async function fillPrompt(name, values) {
  const template = await fs.readFile(path.join(root, 'prompts', `${name}.md`), 'utf8')
  return template.replace(/{{(\w+)}}/g, (_, key) => values[key])
}

function run(command, { args, stdin }, cwd) {
  return new Promise((resolve, reject) => {
    // npm installs CLIs as .cmd files on Windows, which only start through a shell.
    const windows = process.platform === 'win32'
    const child = spawn(command, windows ? args.map((a) => JSON.stringify(a)) : args, { cwd, shell: windows, timeout: TIMEOUT_MS })
    let stdout = ''
    let stderr = ''
    child.stdout.setEncoding('utf8').on('data', (d) => (stdout += d))
    child.stderr.setEncoding('utf8').on('data', (d) => (stderr += d))
    child.stdin.on('error', () => {}) // the exit code below says what went wrong
    child.on('error', (e) => reject(e.code === 'ENOENT' ? new Error(`"${command}" is not installed or not on your PATH`) : e))
    child.on('close', (code, signal) => {
      if (code === 0) resolve(stdout)
      else reject(new Error(signal ? `${command} was stopped (${signal})` : `${command} failed: ${(stderr || stdout).trim().slice(-600)}`))
    })
    child.stdin.end(stdin)
  })
}

// Sends one prompt, with an optional JPEG, and returns the JSON object in the reply.
export async function ask(name, config, prompt, image) {
  const harness = harnesses[name]
  const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'screenshot-recall-'))
  try {
    if (image) await fs.writeFile(path.join(cwd, 'image.jpg'), image)
    const reply = harness.reply(await run(harness.command, harness.request({ prompt, image, model: config.models?.[name] }), cwd))
    return JSON.parse(reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1))
  } finally {
    await fs.rm(cwd, { recursive: true, force: true })
  }
}
