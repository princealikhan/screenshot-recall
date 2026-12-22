export const command = 'claude'
export const insideEnv = 'CLAUDECODE'

// The image goes in on stdin and every tool is off, so text in a screenshot cannot trigger actions.
export function request({ prompt, image, model }) {
  const content = [
    ...(image ? [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image.toString('base64') } }] : []),
    { type: 'text', text: prompt },
  ]
  return {
    args: [
      '-p', '--safe-mode', '--strict-mcp-config', '--no-session-persistence', '--verbose',
      '--tools', '', '--system-prompt', 'You catalogue images and find them again. Reply with one JSON object only.',
      '--input-format', 'stream-json', '--output-format', 'stream-json',
      ...(model ? ['--model', model] : []),
    ],
    stdin: JSON.stringify({ type: 'user', message: { role: 'user', content } }) + '\n',
  }
}

export function reply(stdout) {
  const result = stdout.split('\n').filter(Boolean).map((line) => JSON.parse(line)).findLast((e) => e.type === 'result')
  if (!result || result.is_error) throw new Error(result?.result || 'Claude returned no result')
  return result.result
}
