export const command = 'gemini'
export const insideEnv = 'GEMINI_CLI'

// Runs in an empty temp folder that holds only image.jpg, in read-only mode.
export function request({ prompt, image, model }) {
  return {
    args: [
      '-p', image ? 'Follow the instructions above for this image: @image.jpg' : 'Follow the instructions above.',
      '--approval-mode', 'plan', '--skip-trust', '-e', 'none', '--allowed-mcp-server-names', 'none',
      '-o', 'json',
      ...(model ? ['-m', model] : []),
    ],
    stdin: prompt,
  }
}

export function reply(stdout) {
  const out = JSON.parse(stdout.slice(stdout.indexOf('{')))
  if (out.error || !out.response) throw new Error(out.error?.message || 'Gemini returned no response')
  return out.response
}
