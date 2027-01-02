// Reads the fields of a form from HTML. No packages and no browser needed, so the
// same code runs on the website, on the command line and in tests.

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', hellip: '…', times: '×' }

const decode = (text) => text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, inside) => {
  if (inside[0] !== '#') return ENTITIES[inside.toLowerCase()] ?? whole
  const code = inside[1].toLowerCase() === 'x' ? parseInt(inside.slice(2), 16) : parseInt(inside.slice(1), 10)
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole
})

// Goes through the text once, from left to right, so that a long page stays fast.
function * tags (html) {
  let at = 0
  while (at < html.length) {
    const start = html.indexOf('<', at)
    if (start < 0) break
    if (start > at) yield { text: decode(html.slice(at, start)) }
    if (html.startsWith('<!--', start)) {
      const end = html.indexOf('-->', start + 4)
      at = end < 0 ? html.length : end + 3
      continue
    }
    const name = /^<(\/?)([a-z][a-z0-9-]*)/i.exec(html.slice(start, start + 60))
    if (!name) { yield { text: '<' }; at = start + 1; continue }
    const tag = readTag(html, start + name[0].length)
    if (!tag) return // The text ends in the middle of a tag. Browsers drop that part too.
    at = tag.end
    const kind = name[2].toLowerCase()
    if ((kind === 'script' || kind === 'style') && !name[1]) {
      const close = kind === 'script' ? /<\/script/gi : /<\/style/gi
      close.lastIndex = at
      at = close.exec(html)?.index ?? html.length
      continue
    }
    yield { close: Boolean(name[1]), name: kind, attributes: tag.attributes }
  }
  if (at < html.length) yield { text: decode(html.slice(at)) }
}

// Reads the attributes up to the >. Also understands the way React writes them:
// maxLength={20}, required={true}, onChange={(event) => { … }}
function readTag (html, at) {
  const attributes = {}
  const { length } = html
  const isSpace = (c) => c === ' ' || c === '\n' || c === '\t' || c === '\r' || c === '\f'
  while (at < length) {
    while (at < length && (isSpace(html[at]) || html[at] === '/')) at++
    if (html[at] === '>') return { attributes, end: at + 1 }
    if (html[at] === '{') { // {...props}
      at = closing(html, at)
      continue
    }
    const from = at
    while (at < length && !isSpace(html[at]) && html[at] !== '=' && html[at] !== '>' && html[at] !== '/') at++
    const name = html.slice(from, at).toLowerCase()
    while (at < length && isSpace(html[at])) at++
    let value = ''
    if (html[at] === '=') {
      at++
      while (at < length && isSpace(html[at])) at++
      const first = html[at]
      if (first === '"' || first === "'") {
        const end = html.indexOf(first, at + 1)
        if (end < 0) return
        value = html.slice(at + 1, end)
        at = end + 1
      } else if (first === '{') {
        const end = closing(html, at)
        const inner = html.slice(at + 1, end - 1).trim()
        at = end
        if (inner === 'false') continue
        value = inner === 'true' ? '' : inner.replace(/^(["'`])([\s\S]*)\1$/, '$2')
      } else {
        const start = at
        while (at < length && !isSpace(html[at]) && html[at] !== '>') at++
        value = html.slice(start, at)
      }
    }
    if (name) attributes[name] ??= decode(value)
  }
}

// The place after the } that belongs to the { at this place.
function closing (html, at) {
  let depth = 0
  for (; at < html.length; at++) {
    if (html[at] === '{') depth++
    else if (html[at] === '}' && --depth === 0) return at + 1
  }
  return at
}

// Is this switched on for sure? disabled={sending} in React depends on the program, and mostly it is off.
const isOn = (value) => value !== undefined && ['', 'true', 'disabled', 'readonly', 'hidden'].includes(value.trim().toLowerCase())

/** Every field in a piece of HTML, with the rules it has and what it seems to ask for. */
export function readForm (html) {
  const fields = []
  const labels = {}
  let label = null
  let select = null
  let option = null
  let disabledGroup = false
  // One entry for each open fieldset: is it, or one around it, disabled?
  const fieldsets = []
  let button = null
  let before = ''
  // A list that a program fills in, like {countries.map(…)} or {{ country.name }}. We can't see what is in it.
  let filledIn = false
  const endOption = () => {
    if (option && select) select.options.push({ value: option.value ?? option.text.trim(), text: option.text.trim(), disabled: option.disabled })
    option = null
  }
  const endSelect = () => {
    endOption()
    if (select) {
      if (filledIn || select.options.every((choice) => !choice.value)) select.options = []
      else {
        select.options = select.options.filter((choice) => !choice.disabled).map(({ value, text }) => ({ value, text }))
        if (!select.options.length) select.optionsUnavailable = true
      }
    }
    select = null
    filledIn = false
    disabledGroup = false
  }
  for (const part of tags(html)) {
    if (part.text !== undefined) {
      if (select && part.text.includes('{')) filledIn = true
      if (option) option.text += part.text
      else if (button || select) continue
      else {
        if (label) label.text += part.text
        if (part.text.trim()) before = part.text.trim()
      }
      continue
    }
    const { name, close, attributes: own } = part
    if (name === 'label') {
      if (close) {
        if (label) {
          label.text = label.text.replace(/\s+/g, ' ').trim()
          if (label.for) labels[label.for] = label.text
          for (const field of label.fields) field.label ||= label.text
        }
        label = null
      } else label = { for: own.for ?? own.htmlfor, text: '', fields: [] }
      continue
    }
    if (name === 'button') { button = close ? null : own; continue }
    if (name === 'fieldset') {
      if (close) fieldsets.pop()
      else fieldsets.push(isOn(own.disabled) || fieldsets.at(-1) === true)
      continue
    }
    if (name === 'optgroup') { endOption(); disabledGroup = !close && isOn(own.disabled); continue }
    if (name === 'option') { endOption(); if (!close) option = { value: own.value, text: '', disabled: disabledGroup || isOn(own.disabled) }; continue }
    if (name === 'select') endSelect()
    if (close || !['input', 'select', 'textarea'].includes(name)) continue
    const type = name === 'input' ? (own.type || 'text').toLowerCase() : name
    if (['hidden', 'submit', 'button', 'reset', 'image', 'checkbox', 'radio', 'file', 'range', 'color', 'password', 'search'].includes(type)) continue
    // A whole part with hidden stays in: it is often the next step of the form, which a script shows later.
    if (isOn(own.disabled) || isOn(own.readonly) || isOn(own.hidden) || fieldsets.at(-1)) continue
    const field = {
      type,
      id: own.id,
      name: own.name,
      autocomplete: own.autocomplete,
      placeholder: own.placeholder,
      label: own['aria-label'] || '',
      near: before,
      required: 'required' in own || own['aria-required'] === 'true',
      pattern: name === 'input' ? own.pattern : undefined,
      minlength: number(own.minlength),
      maxlength: number(own.maxlength),
      says: own.title || own['data-says'],
      options: name === 'select' ? [] : undefined
    }
    if (label) label.fields.push(field)
    if (name === 'select') select = field
    fields.push(field)
    before = ''
  }
  endSelect()
  for (const field of fields) {
    if (field.id && labels[field.id]) field.label = labels[field.id]
    field.token = guess(field)
    field.label ||= field.near || field.placeholder || (field.name || field.id || '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').toLowerCase() || field.token || 'this field'
    field.label = field.label.replace(/\s*[*:]\s*$/, '')
    delete field.near
  }
  return fields
}

const number = (text) => /^\d+$/.test(text ?? '') ? Number(text) : undefined

const KNOWN = new Set(['name', 'honorific-prefix', 'given-name', 'additional-name', 'family-name', 'honorific-suffix', 'street-address', 'address-line1', 'address-line2', 'address-line3', 'address-level1', 'address-level2', 'address-level3', 'address-level4', 'postal-code', 'country', 'country-name', 'tel', 'tel-national', 'tel-country-code', 'email', 'bday', 'bday-day', 'bday-month', 'bday-year'])

// What a field asks for, when it has no autocomplete attribute. The first match wins.
const HINTS = [
  [/e-?mail/, 'email'],
  [/country.?code|dial.?code|calling.?code/, 'tel-country-code'],
  [/phone|mobile|\btel\b|\bcell\b|whats.?app/, 'tel'],
  [/zip|post.?code|postal|pin.?code|\bpin\b|\bplz\b|\bcep\b|eircode/, 'postal-code'],
  [/user.?name|login|nick|company|organi[sz]ation|card|coupon|file/, null],
  [/first.?name|given.?name|fore.?name|\bfname\b|\bf.name\b/, 'given-name'],
  [/last.?name|family.?name|sur.?name|\blname\b|\bl.name\b/, 'family-name'],
  [/middle.?name|middle.?initial|\bmname\b/, 'additional-name'],
  [/^(full|your|complete|contact|customer|real|legal)?.?name\b|\bfull.?name\b|\bname$/, 'name'],
  [/country|nation/, 'country'],
  [/address.?(line)?.?2|street.?2|apartment|\bapt\b|suite/, 'address-line2'],
  [/address.?(line)?.?3/, 'address-line3'],
  [/address|street/, 'address-line1'],
  [/city|town|suburb|municipality/, 'address-level2'],
  [/\bstate\b|province|region|county|prefecture|emirate/, 'address-level1'],
  [/birth.?day|birth.?date|date.?of.?birth|\bdob\b|\bbday\b|born/, 'bday']
]

function guess (field) {
  const said = (field.autocomplete || '').toLowerCase().split(/\s+/).pop()
  if (KNOWN.has(said)) return said
  if (field.type === 'email') return 'email'
  if (field.type === 'tel') return 'tel'
  const words = [field.name, field.id, field.label, field.placeholder, field.near]
  for (const text of words) {
    if (!text) continue
    const plain = text.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_\-.[\]]+/g, ' ').replace(/\s*[*:]\s*$/, '').trim().toLowerCase()
    for (const [pattern, token] of HINTS) if (pattern.test(plain)) return token
  }
  return null
}
