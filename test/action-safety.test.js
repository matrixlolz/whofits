import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { root } from '../lib/load.js'

const folder = mkdtempSync(join(tmpdir(), 'whofits-action-'))
test.after(() => rmSync(folder, { recursive: true, force: true }))
const workspace = join(folder, 'checkout')
const tool = join(folder, 'tool')
const summary = join(folder, 'summary.md')
mkdirSync(workspace)
for (const part of ['bin', 'lib', 'scripts/action.js', 'tables', 'places', 'package.json']) {
  cpSync(join(root, part), join(tool, part), { recursive: true })
}
mkdirSync(join(tool, 'people'))
writeFileSync(join(workspace, 'form.html'), '<input autocomplete="name" required>')
writeFileSync(join(folder, 'outside.html'), '<input autocomplete="name" required>')

function act (files = 'form.html', allow = '0', from = tool) {
  rmSync(summary, { force: true })
  const { status, stdout } = spawnSync(process.execPath, [join(from, 'scripts/action.js')], {
    encoding: 'utf8', cwd: workspace,
    env: { ...process.env, FILES: files, ALLOW: allow, GITHUB_STEP_SUMMARY: summary }
  })
  const text = readFileSync(summary, 'utf8')
  assert.equal(stdout.trim(), text.trim())
  return { status, text }
}

test('the Action fails if no people were tested, regardless of tolerance', () => {
  const result = act('form.html', '1000')
  assert.equal(result.status, 1)
  assert.match(result.text, /no people/i)
})

test('the Action refuses unsafe tolerances and files outside its checkout', () => {
  for (const allow of ['9007199254740992', '9'.repeat(310)]) {
    const result = act('form.html', allow)
    assert.equal(result.status, 1)
    assert.match(result.text, /whole number/)
  }
  for (const path of ['../outside.html', join(folder, 'outside.html')]) {
    const result = act(path)
    assert.equal(result.status, 1)
    assert.match(result.text, /outside the checkout/)
  }
  if (process.platform !== 'win32') {
    symlinkSync(join(folder, 'outside.html'), join(workspace, 'link.html'))
    const result = act('link.html')
    assert.equal(result.status, 1)
    assert.match(result.text, /outside the checkout/)
  }
  assert.match(act('.').text, /not a regular file/)
})

test('the Action retains inconclusive JSON explanations and fails malformed results', () => {
  const stub = join(folder, 'stub')
  cpSync(tool, stub, { recursive: true })
  const field = { label: 'Name', asksFor: 'name' }
  const good = { people: 1, fields: [field], turnedAway: [] }
  const badLink = { id: 'is/x) invalid', name: 'Fixture', place: 'Iceland', problems: [{ field: 'Name', value: null, what: 'missing' }] }
  for (const [answer, status, message] of [
    [{ ...good, people: 0, error: 'There are no people to try.' }, 2, /no people/],
    [{ ...good, error: 'No form fields recognized' }, 0, /No form fields recognized/],
    [null, 0, /invalid result/],
    [{ ...good, fields: null }, 0, /invalid result/],
    [{ ...good, turnedAway: null }, 0, /invalid result/],
    [good, 1, /invalid result/],
    [{ ...good, turnedAway: [badLink] }, 1, /invalid result/]
  ]) {
    writeFileSync(join(stub, 'bin', 'whofits.js'), `console.log(${JSON.stringify(JSON.stringify(answer))}); process.exitCode = ${status};`)
    const result = act('form.html', '1000', stub)
    assert.equal(result.status, 1)
    assert.match(result.text, message)
  }
})
