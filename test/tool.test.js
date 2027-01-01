import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync, readdirSync, cpSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { root, loadPeople, loadPlaces, loadMistakes } from '../lib/load.js'
import { everybody, people, tryForm } from '../index.js'
import { FEW, few } from './few.js'

const folder = mkdtempSync(join(tmpdir(), 'whofits-'))
test.after(() => rmSync(folder, { recursive: true, force: true }))

// A copy of the tool with a few people in it. New people and places never change what these tests see.
const copy = join(folder, 'copy')
for (const part of ['bin', 'lib', 'scripts/action.js', 'mistakes', 'tables', 'package.json', 'places/is.json', 'places/kr.json', ...FEW.map((id) => `people/${id}.json`)]) cpSync(join(root, part), join(copy, part), { recursive: true })
const run = (args, options = {}) => spawnSync(process.execPath, [join(options.from ?? copy, 'bin', 'whofits.js'), ...args], { encoding: 'utf8', cwd: folder, env: { ...process.env, NO_COLOR: '1' }, ...options })

test('tries a file, and ends with an error when somebody is turned away', () => {
  writeFileSync(join(folder, 'form.html'), '<label>Last name <input autocomplete="family-name" required></label>')
  const { stdout, status } = run(['form.html'])
  assert.equal(status, 1)
  assert.match(stdout, /turns away 1 of 7 people/)
  assert.match(stdout, /Suryani, Indonesia\n {2}Last name: must be filled in/)
  const all = run(['-'], { input: '<input autocomplete="name" required>' })
  assert.equal(all.status, 0)
  assert.match(all.stdout, /All \d+ people get through/)
})

test('says so when it does not understand a form', () => {
  assert.equal(run(['-'], { input: '<p>Hi</p>' }).status, 2)
  assert.match(run(['-'], { input: '<input name="q">' }).stdout, /autocomplete attribute/)
  const nothing = run(['nothing.html'])
  assert.equal(nothing.status, 2)
  assert.match(nothing.stderr, /no file called nothing.html/)
})

test('the action for pull requests', () => {
  const summary = join(folder, 'summary.md')
  const act = (files, allow = '0') => {
    rmSync(summary, { force: true })
    const { status, stdout } = spawnSync(process.execPath, [join(copy, 'scripts', 'action.js')], { encoding: 'utf8', cwd: folder, env: { ...process.env, FILES: files, ALLOW: allow, GITHUB_STEP_SUMMARY: summary } })
    const text = readFileSync(summary, 'utf8')
    assert.equal(stdout.trim(), text.trim())
    return { status, text }
  }
  writeFileSync(join(folder, 'good.html'), '<input autocomplete="name" required>')
  writeFileSync(join(folder, 'bad.html'), '<label>Last name <input autocomplete="family-name" required></label><label>Pet <input name="pet"></label>')
  assert.equal(act('good.html').status, 0)

  const both = act(' good.html  bad.html ')
  assert.equal(both.status, 1)
  assert.match(both.text, /### ✅ good\.html\n\nAll 7 people get through\./)
  assert.match(both.text, /### ❌ bad\.html\n\nThis form turns away 1 of 7 people\.\n\n- \[Suryani\]\(https:\S+\), Indonesia\n {2}- Last name: must be filled in, but there is nothing to type\n/)
  assert.match(both.text, /Not tried, because we can't tell what they ask for: Pet\./)
  const allowed = act('bad.html', '1')
  assert.equal(allowed.status, 0)
  assert.match(allowed.text, /✅ bad\.html[^]*Up to 1 are allowed/)

  // Names of files that look like something else.
  for (const name of ['my form.html', 'people', '--home', '$(exit 9).html']) {
    writeFileSync(join(folder, name), '<input autocomplete="name" required>')
    assert.equal(act(`${name}\n`).status, 0, name)
  }

  // Nobody was tried, so it must not look as if everything is fine.
  writeFileSync(join(folder, 'empty.html'), '<div id="app"></div>')
  writeFileSync(join(folder, 'unknown.html'), '<input name="q">')
  for (const [files, says] of [['', /No files/], ['gone.html', /There is no file/], ['empty.html', /no form field/], ['unknown.html', /autocomplete attribute/]]) {
    const { status, text } = act(files)
    assert.equal(status, 1, files)
    assert.match(text, says)
  }
  for (const allow of ['many', '-1', '1.5']) assert.match(act('good.html', allow).text, /whole number/)

  // A form can't put its own links, pictures or commands for the runner into the summary.
  writeFileSync(join(folder, 'nasty.html'), '<label>::error::x\n::error::![x](https://example.com) <b> <input autocomplete="family-name" required></label>')
  const { text } = act('nasty.html')
  assert.ok(!/^\s*::/m.test(text) && !/!\[x\]|<b>/.test(text), text)
})

test('the other commands work', () => {
  assert.match(run([]).stdout, /shows who your sign-up form turns away/)
  assert.match(run(['rule', 'postal-code', '\\d{5}', '--only', 'is,us']).stdout, /1 of 2/)
  assert.match(run(['place', 'south korea']).stdout, /우편번호/)
  assert.match(run(['place', 'no']).stdout, /Nobody from Norway/)
  assert.match(run(['people', 'japan']).stdout, /小林 陽 様/)
  assert.match(run(['mistakes']).stdout, /last-name-required/)
  assert.equal(JSON.parse(run(['people', '--json']).stdout).length, FEW.length)
  assert.equal(JSON.parse(run(['-', '--json'], { input: '<input autocomplete="family-name" required>' }).stdout).turnedAway.length, 1)
  assert.equal(run(['check'], { from: root }).status, 0)
})

test('somebody new can start, check and finish a file', () => {
  const at = { cwd: copy }
  assert.equal(run(['new', 'person', 'norway', 'oyvind-as'], at).status, 0)
  const path = join(copy, 'people', 'no', 'oyvind-as.json')
  const first = run(['check', join('people', 'no', 'oyvind-as.json')], at)
  assert.equal(first.status, 1)
  assert.match(first.stdout, /"name" is missing/)
  const person = JSON.parse(readFileSync(path, 'utf8'))
  Object.assign(person, {
    name: 'Øyvind Ås', about: 'His last name is two letters long, and both names start with letters from the very end of the alphabet.',
    parts: { 'given-name': 'Øyvind', 'family-name': 'Ås' }, call: { polite: 'Øyvind Ås', uses: 'full', sort: 'Ås, Øyvind' },
    envelope: ['Øyvind Ås', 'Storgata 999', '0025 OSLO'], address: { 'address-line1': 'Storgata 999', 'address-level2': 'Oslo', 'postal-code': '0025' },
    born: { date: '1980-04-05', written: '05.04.1980' }, trips: { 'throw-away-accents': 'Without the special letters he is called yvind s.' }, sources: [], by: ['octocat'], locals: ['octocat']
  })
  writeFileSync(path, JSON.stringify(person))
  const second = run(['check', join('people', 'no', 'oyvind-as.json')], at)
  assert.equal(second.status, 0, second.stdout + second.stderr)
  assert.match(run(['new', 'person', 'no', 'oyvind-as'], at).stderr, /already there/)
  assert.equal(run(['new', 'place', 'no'], at).status, 0)
  assert.equal(run(['check', join('places', 'no.json')], at).status, 1)
})

test('your own code can meet everybody', async () => {
  const turnedAway = await everybody((person, type) => {
    if (!type('family-name')) throw new Error('no last name')
    return type('family-name').length > 1
  }, few)
  assert.deepEqual(turnedAway.map(({ person, error }) => [person.id, error?.message]), [['id/suryani', 'no last name'], ['in/s-karthikeyan', undefined], ['kr/o-jiho', undefined]])
  assert.equal(tryForm('<input autocomplete="name" required>').turnedAway.length, 0)
})

test('the website is complete, and every link inside it leads somewhere', () => {
  const dist = join(folder, 'dist')
  const built = spawnSync(process.execPath, [join(root, 'scripts', 'build-site.js')], { encoding: 'utf8', env: { ...process.env, OUT: dist } })
  assert.equal(built.status, 0, built.stderr)
  const pages = readdirSync(dist, { recursive: true }).map(String).filter((name) => name.endsWith('index.html'))
  assert.ok(pages.length > 280)
  const broken = new Set()
  for (const page of pages) {
    const html = readFileSync(join(dist, page), 'utf8')
    assert.ok(!/undefined|NaN|\[object/.test(html.replace(/<pre>[\s\S]*?<\/pre>/g, '')), page)
    assert.match(html, /<title>[^<]{10,110}<\/title>/, page)
    for (const [, link] of html.matchAll(/(?:href|src)="(?!https?:|#|data:)([^"#?]*)[^"]*"/g)) {
      const target = join(dist, dirname(page), link)
      if (!existsSync(link.endsWith('/') || !link ? join(target, 'index.html') : target)) broken.add(`${page}: ${link}`)
    }
  }
  assert.deepEqual([...broken], [])
  assert.equal(JSON.parse(readFileSync(join(dist, 'people.json'), 'utf8')).length, people.length)
  assert.equal(readFileSync(join(dist, 'people.csv'), 'utf8').trim().split('\r\n').length, people.length + 1)
})

test('text from people can not become part of a page', async () => {
  const { makePages } = await import('../site/pages.js')
  const nasty = '"><img src=x onerror=alert(1)>'
  const all = loadPeople()
  const places = loadPlaces()
  Object.assign(all[0], { name: nasty, latin: nasty, about: nasty, envelope: [nasty, nasty], sources: ['javascript:alert(1)'], by: [nasty], locals: [nasty], call: { polite: nasty, friendly: nasty, sort: nasty, uses: 'given' }, phone: { written: nasty, world: nasty }, born: { date: '1990-01-01', written: nasty, note: nasty } })
  all[0].parts = { 'given-name': nasty, 'family-name': nasty }
  all[0].trips = Object.fromEntries(Object.keys(all[0].trips).map((id) => [id, nasty]))
  const place = places[all[0].place]
  Object.assign(place, { told: true, names: [{ say: nasty, source: nasty }], postcode: { called: nasty, examples: [nasty], pattern: nasty }, region: { called: nasty }, written: { date: nasty, time: nasty, number: nasty, money: nasty }, by: [nasty], locals: [nasty], noPostcode: false })
  const { pages } = makePages({ people: all, places, mistakes: await loadMistakes() })
  for (const [path, html] of Object.entries(pages)) {
    assert.ok(!html.includes('<img src=x'), path)
    assert.ok(!html.includes('href="javascript:'), path)
  }
})
