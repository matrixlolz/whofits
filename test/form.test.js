import test from 'node:test'
import assert from 'node:assert/strict'
import { readForm } from '../lib/form.js'
import { tryForm, refuse, broken } from '../lib/try.js'
import { ways, atHome } from '../lib/fill.js'
import { few as people } from './few.js'

const someone = (id) => people.find((person) => person.id === id)
const tokens = (html) => readForm(html).map((field) => field.token)

test('knows fields by their autocomplete attribute', () => {
  assert.deepEqual(tokens('<input autocomplete="shipping family-name"><textarea autocomplete="street-address"></textarea><select autocomplete="country"></select>'), ['family-name', 'street-address', 'country'])
})

test('guesses fields from names, labels and placeholders', () => {
  assert.deepEqual(tokens('<input name="firstName"><input id="user_last_name"><label>Date of birth <input></label><input placeholder="Postcode"><label for="t">City</label><input id="t"><input type="tel">'),
    ['given-name', 'family-name', 'bday', 'postal-code', 'address-level2', 'tel'])
  assert.deepEqual(tokens('Full name: <input> Username <input name="username"> <input name="company_name"> <input name="card_name">'), ['name', null, null, null])
})

test('a text belongs to one field only', () => {
  const [zip, state] = readForm('<div>ZIP <input name="zip"></div><select name="state"><option>CA</select>')
  assert.equal(zip.label, 'ZIP')
  assert.equal(state.label, 'state')
})

test('reads JSX', () => {
  const [field] = readForm(`<label htmlFor="ln">Last name</label>\n<input id="ln" required={true} disabled={false} maxLength={20} pattern={"[A-Z]+"} onChange={(e) => { set(e.target.value > 3) }} />`)
  assert.equal(field.label, 'Last name')
  assert.equal(field.token, 'family-name')
  assert.equal(field.required, true)
  assert.equal(field.maxlength, 20)
  assert.equal(field.pattern, '[A-Z]+')
})

test('leaves out fields in a disabled fieldset', () => {
  const names = (html) => readForm(html).map((field) => field.name)
  assert.deepEqual(names('<fieldset disabled><input name="city"></fieldset><input name="zip">'), ['zip'])
  assert.deepEqual(names('<fieldset disabled><fieldset><input name="city"></fieldset><input name="tel"></fieldset><input name="zip">'), ['zip'])
  assert.deepEqual(names('<fieldset><fieldset disabled><input name="city"></fieldset><input name="tel"></fieldset>'), ['tel'])
  assert.deepEqual(names('<fieldset disabled={false}><input name="city"></fieldset>'), ['city'])
  assert.deepEqual(names('</fieldset><input name="city">'), ['city'])
})

test('leaves out a hidden field, but not a hidden part of the form', () => {
  const names = (html) => readForm(html).map((field) => field.name)
  assert.deepEqual(names('<input name="city" required hidden><select name="country" hidden><option value="IS">Iceland</select><input name="zip">'), ['zip'])
  assert.deepEqual(names('<input name="city" hidden={false}>'), ['city'])
  assert.deepEqual(names('<div hidden><input name="city"></div>'), ['city'])
})

test('leaves out what nobody types into', () => {
  assert.equal(readForm('<input type="hidden" name="name"><input type="checkbox" name="name"><input type="password"><input name="city" disabled><button name="name">x</button>').length, 0)
  assert.equal(readForm('<!-- <input name="city"> --><script>"<input name=city>"</script><style><input name="city"></style>').length, 0)
})

test('survives broken HTML', () => {
  for (const html of ['', '<', '<input', '<input name="city', '</select></label></option>', '<label><label><input name=city>', '<select name=state><option>A<option>B', '<!-- never closed <input>', '<input name=&#x110000; >', '<script>']) {
    assert.ok(Array.isArray(readForm(html)), html)
  }
  assert.deepEqual(readForm('<select name=state><option value=1>A<option>B</select>')[0].options, [{ value: '1', text: 'A' }, { value: 'B', text: 'B' }])
})

test('does not hang on nasty input', () => {
  const start = Date.now()
  for (const piece of ['<input ', '<a b="', '<label>', '{{{{', '<input a={', '<!--', '<script></script>', '<select><option>x', '&#x', '<input name=city>']) readForm(piece.repeat(20000))
  assert.ok(Date.now() - start < 5000, `took ${Date.now() - start} ms`)
})

test('refuses values the way browsers do', () => {
  assert.equal(refuse({ pattern: '\\d{5}' }, '12345'), undefined)
  assert.ok(refuse({ pattern: '\\d{5}' }, '123456'))
  assert.ok(refuse({ pattern: 'a|b' }, 'ab'), 'a pattern has to fit the whole text')
  assert.ok(refuse({ maxlength: 3 }, 'four'))
  assert.ok(refuse({ minlength: 2 }, 'O'))
  assert.ok(refuse({ type: 'number' }, '1A'))
  assert.ok(refuse({ type: 'number' }, '03127'), 'the zero in front gets lost')
  assert.equal(refuse({ pattern: '[' }, 'x'), undefined, 'browsers skip a broken pattern')
  assert.ok(broken('['))
  assert.equal(broken('\\p{L}+'), undefined)
})

test('people type numbers and codes in the way that gets them through', () => {
  const jiho = someone('kr/o-jiho')
  assert.equal(tryForm('<input type="tel" pattern="\\+?[0-9]+">', [jiho]).turnedAway.length, 0)
  const sian = someone('gb/sian-rees-jones')
  assert.equal(tryForm('<input autocomplete="postal-code" pattern="[A-Z0-9]+">', [sian]).turnedAway.length, 0)
})

test('countries are found by code or by name', () => {
  const list = '<select autocomplete="country"><option value="1">Iceland</option><option value="JP">Nippon</option></select>'
  const { fits } = tryForm(list, people)
  assert.deepEqual(fits.map((person) => person.place).sort(), ['is', 'jp'])
})

test('somebody without a last name leaves the box empty', () => {
  const suryani = someone('id/suryani')
  assert.deepEqual(ways(suryani, 'family-name'), [])
  assert.equal(tryForm('<input autocomplete="family-name">', [suryani]).fits.length, 1)
  assert.equal(tryForm('<input autocomplete="family-name" required>', [suryani]).turnedAway.length, 1)
})

test('at home, people use their own script', () => {
  const yo = someone('jp/kobayashi-yo')
  assert.deepEqual(ways(atHome(yo), 'given-name'), ['陽'])
  assert.deepEqual(ways(atHome(yo), 'name'), ['小林 陽'])
  assert.equal(tryForm('<input autocomplete="given-name" minlength="2">', [yo]).fits.length, 1)
  assert.equal(tryForm('<input autocomplete="given-name" minlength="2">', [yo], { home: true }).turnedAway.length, 1)
})

test('a list that a program fills in turns nobody away', () => {
  const choose = '<option value="">Choose</option>'
  for (const inside of ['', '{options}', choose, `${choose}{options}`, `${choose}{countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}`, '<option v-for="c in countries" :value="c.code">{{ c.name }}</option>']) {
    const { turnedAway } = tryForm(`<label>Country <select autocomplete="country" required>${inside}</select></label>`, people)
    assert.equal(turnedAway.length, 0, inside)
  }
  assert.ok(tryForm(`<select autocomplete="country" required>${choose}<option value="IS">Iceland</option></select>`, people).turnedAway.length > 0)
})

test('static select choices are usable, while unknown dynamic lists remain unknown', () => {
  const iceland = { id: 'is/synthetic', place: 'is', placeName: 'Iceland' }
  const check = (inside) => tryForm(`<select autocomplete="country" required>${inside}</select>`, [iceland])
  for (const inside of [
    '<option disabled value="IS">Iceland</option>',
    '<option disabled value="IS">Iceland</option><option value="JP">Japan</option>',
    '<optgroup disabled label="Unavailable"><option value="IS">Iceland</option></optgroup><option value="JP">Japan</option>',
    '<option value="">Choose</option><option disabled value="IS">Iceland</option>',
    '<option value="">Iceland</option><option value="JP">Japan</option>'
  ]) {
    const result = check(inside)
    assert.equal(result.fits.length, 0, inside)
    assert.equal(result.turnedAway[0].problems[0].what, "isn't in the list")
  }
  for (const inside of [
    '<option value="IS">Iceland</option>',
    '<option disabled={false} value="IS">Iceland</option>',
    '<optgroup disabled><option value="JP">Japan<optgroup label="Available"><option value="IS">Iceland',
    '<option disabled value="JP">Japan</option><option value="IS">Iceland</option>',
    '',
    '<option value="">Choose</option>',
    '<option disabled value="IS">Iceland</option>{options}',
    '<option v-for="c in countries" :value="c.code">{{ c.name }}</option>'
  ]) assert.equal(check(inside).fits.length, 1, inside)
  const fields = readForm('<select autocomplete="country"><optgroup disabled><option value="IS">Iceland</select><select autocomplete="country"><option value="IS">Iceland</select>')
  assert.equal(fields[0].optionsUnavailable, true)
  assert.deepEqual(fields[1].options, [{ value: 'IS', text: 'Iceland' }])
})

test('keeps a field that the program switches off for a moment', () => {
  const names = (html) => readForm(html).map((field) => field.name)
  assert.deepEqual(names('<input name="city" disabled={sending}><input name="zip" readOnly={!editing}>'), ['city', 'zip'])
  assert.deepEqual(names('<fieldset disabled={sending}><input name="city"><input name="zip" hidden={!hasZip}></fieldset>'), ['city', 'zip'])
  assert.deepEqual(names('<input name="city" disabled><input name="zip" disabled={true}><input name="tel" disabled="disabled"><input name="name" readonly="">'), [])
})

test('distinguishes present HTML attributes from dynamic JSX expressions', () => {
  const names = (html) => readForm(html).map((field) => field.name)
  // Boolean HTML attributes are on by presence, even when their values say false.
  assert.deepEqual(names('<input name="city" disabled="false"><input name="zip" readonly=0><input name="tel" hidden="until-found">'), [])
  assert.deepEqual(names('<fieldset disabled="false"><input name="city"></fieldset><input name="zip">'), ['zip'])
  assert.deepEqual(names('<input name="city" disabled={false}><input name="zip" disabled={sending}><input name="tel" disabled={0}><input name="name" disabled={""}>'), ['city', 'zip', 'tel', 'name'])
  assert.deepEqual(names('<input name="city" disabled={"false"}><input name="zip" disabled={true}>'), [])
  const iceland = { id: 'is/synthetic', place: 'is', placeName: 'Iceland' }
  const check = (inside) => tryForm(`<select autocomplete="country" required>${inside}<option value="JP">Japan</option></select>`, [iceland])
  assert.equal(check('<option disabled="false" value="IS">Iceland</option>').turnedAway.length, 1)
  assert.equal(check('<optgroup disabled="false"><option value="IS">Iceland</option></optgroup>').turnedAway.length, 1)
  assert.equal(check('<option disabled={sending} value="IS">Iceland</option>').fits.length, 1)
})

test('empty self-closing JSX groups do not disable their siblings', () => {
  const names = (html) => readForm(html).map((field) => field.name)
  assert.deepEqual(names('<><fieldset disabled /><input name="city" /></>'), ['city'])
  assert.deepEqual(names('<fieldset disabled><fieldset /><input name="city" /></fieldset><input name="zip" />'), ['zip'])
  const result = tryForm('<><fieldset disabled /><input autocomplete="family-name" required /></>', [someone('id/suryani')])
  assert.equal(result.turnedAway.length, 1)
  const [field] = readForm('<select autocomplete="country"><optgroup disabled /><option value="IS">Iceland</option></select>')
  assert.deepEqual(field.options, [{ value: 'IS', text: 'Iceland' }])
})

test('the first direct legend of a disabled fieldset keeps its controls enabled', () => {
  const names = (html) => readForm(html).map((field) => field.name)
  assert.deepEqual(names('<fieldset disabled><legend>Choice <input name="city"></legend><legend><input name="zip"></legend><input name="tel"></fieldset><input name="name">'), ['city', 'name'])
  assert.deepEqual(names('<fieldset disabled><div><legend><input name="city"></legend></div><legend><div><input name="zip"></div></legend></fieldset>'), ['zip'])
  assert.deepEqual(names('<fieldset disabled><legend><fieldset disabled><legend><input name="city"></legend><input name="zip"></fieldset><input name="tel"></legend><input name="name"></fieldset>'), ['city', 'tel'])
  assert.deepEqual(names('<fieldset disabled><fieldset><legend><input name="city"></legend></fieldset><legend><input name="zip" disabled></legend></fieldset>'), [])
  assert.deepEqual(names('<fieldset disabled><legend /><legend><input name="city" /></legend></fieldset>'), [])
  const result = tryForm('<fieldset disabled><legend><input autocomplete="family-name" required></legend></fieldset>', [someone('id/suryani')])
  assert.equal(result.turnedAway.length, 1)
})
