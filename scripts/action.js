// What action.yml starts. Tries everybody in each form and writes who is turned away into the summary of the run.
import { spawnSync } from 'node:child_process'
import { appendFileSync, realpathSync, statSync } from 'node:fs'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { root } from '../lib/load.js'
import { plain } from '../lib/plain.js'

const { FILES = '', ALLOW = '', GITHUB_STEP_SUMMARY } = process.env
const files = FILES.split(FILES.includes('\n') ? /[\r\n]+/ : /\s+/).map((file) => file.trim()).filter(Boolean)
const allow = ALLOW.trim() || '0'
const limit = Number(allow)
const workspace = realpathSync('.')
const lines = ['## Who fits?', '']
let failed = false

const fail = (title, text) => {
  failed = true
  lines.push(`### ❌ ${title}`, '', text, '')
}

if (!files.length) fail('No files', 'Write the forms to try into `files`, for example `files: src/signup.html`.')
else if (!/^\d+$/.test(allow) || !Number.isSafeInteger(limit)) fail('allow', `\`allow\` has to be a whole number, like 3, but it is ${plain(JSON.stringify(allow))}.`)
else for (const file of files) tryFile(file)

const text = lines.join('\n') + '\n'
if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, text)
console.log(text)
process.exitCode = failed ? 1 : 0

// The Action reads forms from the checked-out project, not arbitrary runner files.
function outside (path) {
  const part = relative(workspace, path)
  return isAbsolute(part) || part === '..' || part.startsWith('..' + sep)
}

function tryFile (file) {
  // With the whole path, a file called "people" or "--home" is not taken for a command.
  const title = plain(file)
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(file)) return fail(title, 'Use a local form file inside the checkout, not a URL.')
  let source = resolve(workspace, file)
  if (outside(source)) return fail(title, 'This file is outside the checkout.')
  try {
    source = realpathSync(source)
    if (outside(source)) return fail(title, 'This file is outside the checkout.')
    if (!statSync(source).isFile()) return fail(title, 'This is not a regular file.')
  } catch (error) {
    return fail(title, error.code === 'ENOENT' ? 'There is no file with this name.' : `Could not open the file: ${plain(error.code ?? error.message)}`)
  }
  const { stdout, stderr = '', status, error } = spawnSync(process.execPath, [join(root, 'bin', 'whofits.js'), source, '--json'], { encoding: 'utf8', maxBuffer: 2 ** 28, timeout: 30000 })
  if (error) return fail(title, `WhoFits stopped: ${plain(error.message)}`)
  let answer
  try { answer = JSON.parse(stdout) } catch { return fail(title, `WhoFits stopped: ${plain(stderr?.trim() || 'no valid JSON result')}`) }

  // Keep inconclusive checks out of the rejection count, even with a large tolerance.
  if (answer && typeof answer === 'object' && Object.hasOwn(answer, 'error')) {
    return fail(title, typeof answer.error === 'string' && answer.error.trim() ? plain(answer.error) : 'WhoFits returned an invalid error result.')
  }
  if (status !== 0 && status !== 1) return fail(title, `WhoFits stopped: ${plain(stderr?.trim() || `exit status ${status}`)}`)
  if (!validResult(answer, status)) return fail(title, 'WhoFits returned an invalid result.')
  const { people, fields, turnedAway } = answer
  if (!fields.length) return fail(title, 'There is no form field in this page. If a program draws the form in the browser, save the finished page first.')
  const unknown = fields.filter((field) => !field.asksFor)
  if (unknown.length === fields.length) return fail(title, 'We can\'t tell what the fields ask for, so nobody was tried. Give them an autocomplete attribute, like `autocomplete="family-name"`.')
  if (!people) return fail(title, 'There are no people to try.')

  const tooMany = turnedAway.length > limit
  if (tooMany) failed = true
  lines.push(`### ${tooMany ? '❌' : '✅'} ${plain(file)}`, '')
  if (!turnedAway.length) lines.push(`All ${people} people get through.`, '')
  else {
    lines.push(`This form turns away ${turnedAway.length} of ${people} people.${limit === 0 ? '' : ` Up to ${limit} are allowed.`}`, '')
    for (const { id, name, latin, place, problems } of turnedAway) {
      lines.push(`- [${plain(latin && latin !== name ? `${latin} (${name})` : name)}](https://matrixlolz.github.io/whofits/people/${id}/), ${plain(place)}`)
      for (const { field, value, what } of problems) lines.push(`  - ${plain(field)}: ${plain(value === null ? `${what}, but there is nothing to type` : `${what} (${JSON.stringify(value)})`)}`)
    }
    lines.push('')
  }
  if (unknown.length) lines.push(`Not tried, because we can't tell what they ask for: ${unknown.map((field) => plain(field.label)).join(', ')}.`, '')
}

// Check the CLI contract before reading nested fields or writing its data into Markdown.
function validResult (answer, status) {
  if (!answer || typeof answer !== 'object' || Array.isArray(answer)) return false
  const { people, fields, turnedAway } = answer
  return Number.isSafeInteger(people) && people >= 0 &&
    Array.isArray(fields) && fields.every((field) => field && typeof field.label === 'string' && (field.asksFor === null || typeof field.asksFor === 'string')) &&
    Array.isArray(turnedAway) && turnedAway.length <= people && status === (turnedAway.length ? 1 : 0) &&
    turnedAway.every((person) => person && /^[a-z]{2}\/[a-z0-9]+(-[a-z0-9]+)*$/.test(person.id) && typeof person.name === 'string' &&
      typeof person.place === 'string' && (person.latin === undefined || typeof person.latin === 'string') &&
      Array.isArray(person.problems) && person.problems.length > 0 && person.problems.every((problem) => problem &&
        typeof problem.field === 'string' && typeof problem.what === 'string' && (problem.value === null || typeof problem.value === 'string')))
}
