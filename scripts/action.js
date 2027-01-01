// What action.yml starts. Tries everybody in each form and writes who is turned away into the summary of the run.
import { spawnSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { root } from '../lib/load.js'
import { plain } from '../lib/plain.js'

const { FILES = '', ALLOW = '', GITHUB_STEP_SUMMARY } = process.env
const files = FILES.split(FILES.includes('\n') ? /[\r\n]+/ : /\s+/).map((file) => file.trim()).filter(Boolean)
const allow = ALLOW.trim() || '0'
const lines = ['## Who fits?', '']
let failed = false

const fail = (title, text) => {
  failed = true
  lines.push(`### ❌ ${title}`, '', text, '')
}

if (!files.length) fail('No files', 'Write the forms to try into `files`, for example `files: src/signup.html`.')
else if (!/^\d+$/.test(allow)) fail('allow', `\`allow\` has to be a whole number, like 3, but it is ${plain(JSON.stringify(allow))}.`)
else for (const file of files) tryFile(file)

const text = lines.join('\n') + '\n'
if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, text)
console.log(text)
process.exitCode = failed ? 1 : 0

function tryFile (file) {
  // With the whole path, a file called "people" or "--home" is not taken for a command.
  const source = /^https?:\/\//.test(file) ? file : resolve(file)
  const { stdout, stderr, status, error } = spawnSync(process.execPath, [join(root, 'bin', 'whofits.js'), source, '--json'], { encoding: 'utf8', maxBuffer: 2 ** 28 })
  if (error || (status !== 0 && status !== 1)) return fail(plain(file), status === 2 && stderr.startsWith('There is no file') ? 'There is no file with this name.' : plain(error?.message ?? stderr.trim()))
  let answer
  try { answer = JSON.parse(stdout) } catch { return fail(plain(file), `WhoFits stopped: ${plain(stderr.trim())}`) }

  const { people, fields, turnedAway } = answer
  if (!fields.length) return fail(plain(file), 'There is no form field in this page. If a program draws the form in the browser, save the finished page first.')
  const unknown = fields.filter((field) => !field.asksFor)
  if (unknown.length === fields.length) return fail(plain(file), 'We can\'t tell what the fields ask for, so nobody was tried. Give them an autocomplete attribute, like `autocomplete="family-name"`.')

  const tooMany = turnedAway.length > Number(allow)
  if (tooMany) failed = true
  lines.push(`### ${tooMany ? '❌' : '✅'} ${plain(file)}`, '')
  if (!turnedAway.length) lines.push(`All ${people} people get through.`, '')
  else {
    lines.push(`This form turns away ${turnedAway.length} of ${people} people.${allow === '0' ? '' : ` Up to ${Number(allow)} are allowed.`}`, '')
    for (const { id, name, latin, place, problems } of turnedAway) {
      lines.push(`- [${plain(latin && latin !== name ? `${latin} (${name})` : name)}](https://matrixlolz.github.io/whofits/people/${id}/), ${plain(place)}`)
      for (const { field, value, what } of problems) lines.push(`  - ${plain(field)}: ${plain(value === null ? `${what}, but there is nothing to type` : `${what} (${JSON.stringify(value)})`)}`)
    }
    lines.push('')
  }
  if (unknown.length) lines.push(`Not tried, because we can't tell what they ask for: ${unknown.map((field) => plain(field.label)).join(', ')}.`, '')
}
