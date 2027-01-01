import { readForm } from './form.js'
import { ways, atHome, who } from './fill.js'

/** Tries one value in one field, the way a browser does. Gives back what goes wrong, or nothing. */
export function refuse (field, value) {
  if (field.options?.length || field.optionsUnavailable) {
    const wanted = field.wanted ?? [value]
    const plain = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
    const fits = field.options.some((option) => (!field.required || option.value !== '') && wanted.some((text) => plain(option.value) === plain(text) || plain(option.text) === plain(text)))
    return fits ? undefined : `isn't in the list`
  }
  if (field.maxlength !== undefined && value.length > field.maxlength) return `stops after ${field.maxlength} characters`
  if (field.minlength !== undefined && value.length < field.minlength) return `wants at least ${field.minlength} characters`
  if (field.type === 'number') {
    if (!/^-?\d+(\.\d+)?$/.test(value)) return 'takes numbers only'
    if (/^0\d/.test(value)) return 'drops the zero in front'
  }
  if (field.pattern) {
    const rule = compile(field.pattern)
    if (rule && !rule.test(value)) return `doesn't fit the pattern`
  }
}

function compile (pattern) {
  for (const flags of ['v', 'u', '']) {
    try { return new RegExp(`^(?:${pattern})$`, flags) } catch { /* try the next way of reading it */ }
  }
}

/** Why a rule can't be used at all, or nothing. */
export const broken = (pattern) => pattern && !compile(pattern) ? `"${pattern}" isn't a rule that browsers can read, so they skip it.` : undefined

/** One person fills in the fields. Gives back a list of what stops them. */
export function tryFields (fields, person, { home = false } = {}) {
  const filler = home ? atHome(person) : person
  const problems = []
  for (const field of fields) {
    if (!field.token) continue
    let options = ways(filler, field.token)
    if (!options) continue
    let used = field
    if (field.options && field.token.startsWith('country')) used = { ...field, wanted: [person.place, person.placeName].filter(Boolean) }
    // A single box for the address may also hold what other fields would.
    if (!options.length) {
      if (field.required) problems.push({ field: field.label, token: field.token, value: null, what: 'must be filled in', says: field.says })
      continue
    }
    const first = refuse(used, options[0])
    if (!first) continue
    const other = options.slice(1).find((value) => !refuse(used, value))
    if (other !== undefined) continue
    problems.push({ field: field.label, token: field.token, value: options[0], what: first, says: field.says })
  }
  return problems
}

/** Everybody fills in a form. `form` is HTML, or a list of fields from readForm(). */
export function tryForm (form, people, options) {
  const fields = typeof form === 'string' ? readForm(form) : form
  const results = people.map((person) => ({ person, problems: tryFields(fields, person, options) }))
  return {
    fields,
    understood: fields.filter((field) => field.token),
    fits: results.filter((result) => !result.problems.length).map((result) => result.person),
    turnedAway: results.filter((result) => result.problems.length)
  }
}

/**
 * What a mistake does to one person. Gives back { shows, right } or nothing.
 * Mistakes with a `form` turn people away. Mistakes with a `does` get something wrong about them.
 */
export function meet (mistake, person) {
  if (mistake.form) {
    const [problem] = tryFields(readForm(mistake.form), person)
    return problem && { shows: mistake.says, problem }
  }
  const result = mistake.does(who(person))
  return result || undefined
}
