// Runs on GitHub for each pull request. Checks what is new and writes a summary
// that somebody can follow who does this for the first time.
import { execFileSync } from 'node:child_process'
import { appendFileSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { loadPeople, loadPlaces, loadMistakes, fictionPhones, root } from '../lib/load.js'
import { checkPerson, checkPlace, checkMistake } from '../lib/check.js'
import { parseJson } from '../lib/json.js'
import { plain } from '../lib/plain.js'
import { meet } from '../lib/try.js'

const lines = []
let wrong = 0

const { BASE, GITHUB_STEP_SUMMARY } = process.env
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean)
const changed = BASE ? git('diff', '--name-only', '--diff-filter=d', '-z', `${BASE}...HEAD`) : []
const ours = (path) => /^(people\/[^/]+\/[^/]+\.json|places\/[^/]+\.json|mistakes\/[^/]+\.js)$/.test(path)

function finish () {
  const text = lines.join('\n') + '\n'
  if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, text)
  console.log(text)
  process.exitCode = wrong ? 1 : 0
}

function report (path, notes, extra = []) {
  const fixes = notes.filter((note) => note.level === 'fix')
  if (fixes.length) wrong++
  lines.push(`### ${fixes.length ? '🔧' : '✅'} ${plain(path)}`, '')
  if (fixes.length) lines.push('Nearly there. Please change this:', '', ...fixes.map((note) => `- ${plain(note.text)}`), '', 'Edit the file on your branch, and this runs again by itself.', '')
  else lines.push('Everything fits. A person will read it next.', '')
  const looks = notes.filter((note) => note.level === 'look')
  if (looks.length) lines.push('To think about (nothing has to change):', '', ...looks.map((note) => `- ${plain(note.text)}`), '')
  lines.push(...extra)
}

// First the files that can't even be read. Nothing else works until they can.
const folders = [['people', /^[a-z]{2}\/[^/]+\.json$/], ['places', /^[^/]+\.json$/], ['mistakes', /^[^/]+\.js$/]]
for (const [folder, shape] of folders) {
  for (const entry of readdirSync(join(root, folder), { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const path = join(entry.parentPath ?? entry.path, entry.name).slice(join(root, folder).length + 1).split('\\').join('/')
    const name = `${folder}/${path}`
    if (!shape.test(path)) report(name, [{ level: 'fix', text: folder === 'people' ? 'This file is in the wrong place. A person goes into people/xx/name.json, and xx is the two-letter code of the country in small letters.' : `This kind of file doesn't belong in "${folder}".` }])
    else if (path.endsWith('.json')) {
      const { error } = parseJson(readFileSync(join(root, folder, path), 'utf8'))
      if (error) report(name, [{ level: 'fix', text: error }])
    }
  }
}
if (wrong) finish()
else await everything()

async function everything () {
  const places = loadPlaces()
  const people = loadPeople()
  const mistakes = await loadMistakes()
  const context = { places, people, mistakes, fictionPhones }
  const read = (path) => parseJson(readFileSync(join(root, path), 'utf8')).data
  const all = [...people.map((person) => `people/${person.id}.json`), ...Object.values(places).filter((place) => place.told).map((place) => `places/${place.code}.json`), ...mistakes.map((mistake) => `mistakes/${mistake.id}.js`)]
  const mine = changed.filter(ours)
  for (const path of [...new Set([...all, ...mine])]) {
    const isNew = mine.includes(path)
    let notes
    let extra = []
    if (path.startsWith('people/')) {
      const id = path.slice(7, -5)
      notes = checkPerson(id, read(path), context)
      const person = people.find((one) => one.id === id)
      if (isNew && !notes.some((note) => note.level === 'fix')) {
        const met = mistakes.map((mistake) => ({ mistake, result: meet(mistake, person) })).filter(({ result }) => result)
        extra = ['The letter:', '', ...person.envelope.map((line) => `> ${plain(line)}  `), '', `${met.length} of ${mistakes.length} mistakes stop ${plain(person.latin || person.name)}:`, '', ...met.map(({ mistake, result }) => `- ${plain(mistake.title)}: ${result.right ? `${plain(result.shows)} instead of ${plain(result.right)}` : plain(mistake.says)}`), '']
      }
    } else if (path.startsWith('places/')) notes = checkPlace(path.slice(7, -5), read(path), context)
    else notes = checkMistake(path.slice(9, -3), (await import(pathToFileURL(join(root, path)))).default, context)
    if (isNew || notes.some((note) => note.level === 'fix')) report(path, notes, extra)
  }
  if (!lines.length) lines.push(`All ${all.length} files are fine: ${people.length} people, ${Object.values(places).filter((place) => place.told).length} places and ${mistakes.length} mistakes.`)
  finish()
}
