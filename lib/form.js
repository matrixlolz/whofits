// Reads the fields of a form from HTML. No packages and no browser needed, so the
// same code runs on the website, on the command line and in tests.

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'])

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
    yield { close: Boolean(name[1]), name: kind, attributes: tag.attributes, on: tag.on, selfClosing: tag.selfClosing }
  }
  if (at < html.length) yield { text: decode(html.slice(at)) }
}

// Reads the attributes up to the >. Also understands the way React writes them:
// maxLength={20}, required={true}, onChange={(event) => { … }}
function readTag (html, at) {
  const attributes = {}
  const on = new Set()
  const { length } = html
  const isSpace = (c) => c === ' ' || c === '\n' || c === '\t' || c === '\r' || c === '\f'
  while (at < length) {
    while (at < length && isSpace(html[at])) at++
    if (html[at] === '>') return { attributes, on, end: at + 1 }
    if (html[at] === '/') {
      if (html[at + 1] === '>') return { attributes, on, selfClosing: true, end: at + 2 }
      at++
      continue
    }
    if (html[at] === '{') { // {...props}
      at = closing(html, at)
      continue
    }
    const from = at
    while (at < length && !isSpace(html[at]) && html[at] !== '=' && html[at] !== '>' && html[at] !== '/') at++
    const name = html.slice(from, at).toLowerCase()
    while (at < length && isSpace(html[at])) at++
    let value = ''
    // In HTML, the presence of a boolean attribute makes it true regardless of its spelling.
    // In JSX, treat an expression as on only when its literal value is certainly truthy.
    let definitelyOn = true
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
        definitelyOn = inner === 'true' || /^(?:"[^"\\]+"|'[^'\\]+')$/.test(inner)
        value = inner === 'true' ? '' : inner.replace(/^(["'`])([\s\S]*)\1$/, '$2')
      } else {
        const start = at
        while (at < length && !isSpace(html[at]) && html[at] !== '>') at++
        value = html.slice(start, at)
      }
    }
    if (name && !Object.hasOwn(attributes, name)) {
      attributes[name] = decode(value)
      if (definitelyOn) on.add(name)
    }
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

/** Every field in a piece of HTML, with the rules it has and what it seems to ask for. */
export function readForm (html) {
  const fields = []
  const labels = {}
  let label = null
  let select = null
  let option = null
  let disabledGroup = false
  // A disabled fieldset does not disable descendants of its first direct legend.
  // Count active disabled ancestors rather than inheriting a single disabled bit.
  // Track the element stack for direct children; a closing tag pops any unclosed
  // descendants. This is a static markup reader, not a full browser tree builder.
  const containers = []
  const openNames = new Map()
  let disabledFieldsets = 0
  const updateContainers = ({ name, close, on, selfClosing }) => {
    if (close) {
      if (!openNames.has(name)) return
      while (containers.length) {
        const frame = containers.pop()
        const count = openNames.get(frame.name) - 1
        if (count) openNames.set(frame.name, count)
        else openNames.delete(frame.name)
        if (frame.disabled) disabledFieldsets--
        if (frame.legendOf?.disabled) disabledFieldsets++
        if (frame.name === name) break
      }
      return
    }
    const parent = containers.at(-1)
    const firstLegend = name === 'legend' && parent?.name === 'fieldset' && !parent.firstLegendSeen
    if (firstLegend) parent.firstLegendSeen = true
    if (selfClosing || VOID.has(name)) return
    const frame = {
      name,
      disabled: name === 'fieldset' && on.has('disabled'),
      legendOf: firstLegend ? parent : null,
      firstLegendSeen: false
    }
    if (frame.disabled) disabledFieldsets++
    if (frame.legendOf?.disabled) disabledFieldsets--
    containers.push(frame)
    openNames.set(name, (openNames.get(name) || 0) + 1)
  }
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
    const { name, close, attributes: own, on } = part
    updateContainers(part)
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
    if (name === 'optgroup') { endOption(); disabledGroup = !close && !part.selfClosing && on.has('disabled'); continue }
    if (name === 'option') { endOption(); if (!close) option = { value: own.value, text: '', disabled: disabledGroup || on.has('disabled') }; continue }
    if (name === 'select') endSelect()
    if (close || !['input', 'select', 'textarea'].includes(name)) continue
    const type = name === 'input' ? (own.type || 'text').toLowerCase() : name
    if (['hidden', 'submit', 'button', 'reset', 'image', 'checkbox', 'radio', 'file', 'range', 'color', 'password', 'search'].includes(type)) continue
    // A whole part with hidden stays in: it is often the next step of the form, which a script shows later.
    if (on.has('disabled') || on.has('readonly') || on.has('hidden') || disabledFieldsets > 0) continue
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
