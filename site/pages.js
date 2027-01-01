import { meet, tryForm } from '../lib/try.js'
import { computerWrites } from '../lib/places.js'

const REPO = 'https://github.com/matrixlolz/whofits'
const BASE = 'https://matrixlolz.github.io/whofits/'
const COLORS = ['#1f6b4f', '#7a2c62', '#a4620c', '#0b6876', '#a63a2b', '#3b459c', '#56661a', '#ad2f63', '#3d5568', '#b34f12']

export const esc = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const safeLink = (url) => /^https:\/\//.test(url) ? esc(url) : '#'
const colorOf = (code) => COLORS[(code.charCodeAt(0) * 7 + code.charCodeAt(1) * 3) % COLORS.length]
const shown = (person) => person.latin || person.name
const list = (items, word = 'and') => items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ` ${word} ` + items.at(-1)
const count = (number, one, many = one + 's') => `${number} ${number === 1 ? one : many}`
const site = (url) => { try { return new URL(url).hostname.replace(/^www\./, '').replace(/^(en|de|es|fr)\.(?=wikipedia)/, '') } catch { return 'source' } }
const profile = (login) => `<a href="https://github.com/${esc(login)}">${esc(login)}</a>`

export function makePages ({ people, places, mistakes }) {
  const pages = {}
  const all = Object.values(places).sort((a, b) => a.name.localeCompare(b.name, 'en'))
  const from = (code) => people.filter((person) => person.place === code)
  const met = new Map(people.map((person) => [person.id, mistakes.map((mistake) => ({ mistake, result: meet(mistake, person) })).filter(({ result }) => result)]))
  const turned = (mistake) => people.filter((person) => met.get(person.id).some((item) => item.mistake.id === mistake.id))
  const missing = all.filter((place) => !place.told && !from(place.code).length)
  const makers = [...new Set([...people, ...all, ...mistakes].flatMap((item) => [...(item.by ?? []), ...(item.locals ?? [])]))]
  const ownName = (place) => {
    try {
      const name = new Intl.DisplayNames(place.locale, { type: 'region' }).of(place.code.toUpperCase())
      return name && name !== place.name ? name : ''
    } catch {
      return ''
    }
  }
  const findText = (place) => [place.name, place.code, ownName(place)].filter(Boolean).join(' ').toLowerCase()


  function page (path, { title, description, body, scripts = [], search = true }) {
    const up = path === '404' ? '/whofits/' : '../'.repeat(path ? path.split('/').length : 0) || './'
    pages[path] = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${path === '404' ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${BASE}${path ? path + '/' : ''}">`}
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:image" content="${BASE}share.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${up}icon.svg" type="image/svg+xml">
<link rel="preload" href="${up}fonts/barlow-condensed-latin-700-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${up}style.css">
</head>
<body>
<a class="skip" href="#main">Go to the content</a>
<header class="top"><div class="in"><a class="brand" href="${up}">WhoFits</a><a href="${up}try/">Try your form</a><a href="${up}places/">Places</a><a href="${up}mistakes/">Mistakes</a><a href="${up}add/">Add yours</a><a href="${REPO}">GitHub</a></div></header>
<main id="main">
${body(up)}
</main>
<footer class="band"><div class="in">
<p>All people here are made up. Their phone numbers were set aside for films and examples, and their streets are invented. The list of places is the one that browsers use. It says nothing about borders.</p>
<p>WhoFits is open source under the MIT licence. Tables: Unicode CLDR, Google's libphonenumber (Apache 2.0) and Google's Address Data Service (CC BY 4.0). <a href="${up}people.json">People as JSON</a>, <a href="${up}people.csv">as CSV</a>, <a href="${up}places.json">places as JSON</a>.</p>
</div></footer>
${scripts.map((name) => `<script type="module" src="${up}${name}"></script>`).join('\n')}
</body>
</html>
`
  }

  const stamp = (place, large) => `<span class="${large ? 'large ' : ''}stamp" style="--c:${colorOf(place.code)}">${place.code.toUpperCase()}<small>${esc(place.name)}</small></span>`
  const envelope = (person, up, { returned, why, big, tag = 'a' } = {}) => `<${tag} class="env${big ? ' big' : ''}${returned ? ' returned' : ''}"${tag === 'a' ? ` href="${up}people/${person.id}/"` : ''} data-id="${person.id}">
${stamp(places[person.place])}${big ? '' : `<strong>${esc(shown(person))}</strong>`}
<span class="lines">${(big ? person.envelope : person.envelope.filter((line) => ![person.name, person.latin, ...Object.values(person.parts)].some((part) => part && line.includes(part))).slice(0, 3)).map((line) => `<bdi>${esc(line)}</bdi>`).join('<br>')}</span>
<span class="why">${esc(why ?? '')}</span><span class="back" aria-hidden="true">Return<br>to sender</span></${tag}>`

  // ---- Home
  const rules = mistakes.filter((mistake) => mistake.form).sort((a, b) => turned(b).length - turned(a).length)
  const first = ['last-name-required', 'letters-only-names', 'five-digit-postcode']
  const start = people.map((person) => {
    const problem = met.get(person.id).find(({ mistake }) => first.includes(mistake.id))
    return { person, why: problem && `${problem.mistake.says.replace(/^\((.*)\)$/, '$1')}` }
  })
  const sample = tryForm('<label>Last name <input autocomplete="family-name" required minlength="2"></label>', people).turnedAway
  page('', {
    title: 'WhoFits: who can\'t sign up to your app?',
    description: `Test your sign-up form with ${people.length} realistic people from ${new Set(people.map((person) => person.place)).size} countries. See whose name, address or phone number it refuses, and how to fix it. Free and open source.`,
    scripts: ['home.js', 'album.js'],
    body: (up) => `<section class="band field"><div class="in hero">
<div class="left">
<h1>Who can't sign up to your app?</h1>
<p>These people are made up, but their names and addresses are written the way people really write them. Switch on a rule that your form has, and see whose letter comes back.</p>
<p class="count" id="count" aria-live="polite">${start.filter((item) => item.why).length} of ${people.length} are turned away</p>
<ul class="rules">${rules.map((mistake) => `<li><label><input type="checkbox" id="rule-${mistake.id}" value="${mistake.id}"${first.includes(mistake.id) ? ' checked' : ''}>${esc(mistake.title)}<b>${turned(mistake).length}</b></label></li>`).join('')}</ul>
<div class="row"><a class="button" href="${up}try/">Try your own form</a><a href="${up}mistakes/">How to do it better</a></div>
</div>
<div class="pile" id="pile">${start.map(({ person, why }) => envelope(person, up, { returned: Boolean(why), why })).join('\n')}</div>
</div></section>
<div class="edge"></div>
<section class="band"><div class="in stack">
<h2>${missing.length} places are still empty. Is yours one of them?</h2>
<p>Coloured stamps have a page written by people. The dashed ones only have what the standard tables say. Those are good, but they can't know everything: they still give Myanmar five-digit postal codes, and the post office there uses seven. If you know how things are written where you live, you can fill a stamp in an evening, in your browser.</p>
<div class="row"><a class="button" href="${up}add/">Add somebody from your country</a><input class="search" type="search" id="find" placeholder="Find a place" aria-label="Find a place"></div>
${album(up)}
</div></section>
<section class="band" style="background:var(--panel)"><div class="in cols">
<div class="stack"><h2>For your tests and your AI</h2>
<p>The same people work on the command line, in your test suite and in Claude Code. One command tells you who can't get through a form.</p>
<p><a href="${REPO}#readme">Read how to set it up</a></p></div>
<pre><code>$ npx github:matrixlolz/whofits signup.html

This form turns away ${sample.length} of ${people.length} people.

${sample.slice(0, 4).map(({ person, problems }) => esc(`${shown(person)}, ${person.placeName}\n  Last name: ${problems[0].value === null ? 'must be filled in, but there is nothing to type' : `${problems[0].what} ("${problems[0].value}")`}`)).join('\n')}</code></pre>
</div></section>
<section class="band"><div class="in stack"><h2>Made by</h2><p>${list(makers.map(profile))}. Everybody whose work is merged is named here and on the pages they wrote.</p></div></section>`
  })

  function album (up) {
    return `<p class="found" id="found" role="status"></p><ul class="album" id="album">${all.map((place) => {
      const told = place.told || from(place.code).length
      return `<li data-find="${esc(findText(place))}"><a${told ? ` class="told" style="--c:${colorOf(place.code)}"` : ''} href="${up}${place.slug}/">${place.code.toUpperCase()}<small lang="en">${esc(place.name)}</small></a></li>`
    }).join('')}</ul>`
  }

  page('places', {
    title: 'How names, addresses, phone numbers and dates are written in every country | WhoFits',
    description: 'A page for each country: postal code format, address order, phone number format, date format and what names look like, for people who make forms.',
    scripts: ['album.js'],
    body: (up) => `<section class="band"><div class="in stack"><h1>How people write things, place by place</h1>
<p>Coloured stamps have a page written by people. The dashed ones only have what the standard tables say. You can change that.</p>
<div class="row"><input class="search" type="search" id="find" placeholder="Find a place" aria-label="Find a place"><a class="button" href="${up}add/">Add somebody from your country</a></div>
${album(up)}
<h2>All countries in one table</h2>
<ul class="points">${lists.map((item) => `<li><a href="${up}${item.path}/">${esc(item.title)}</a></li>`).join('')}</ul>
</div></section>`
  })

  // ---- One page for each place
  for (const place of all) {
    const mine = from(place.code)
    const computer = computerWrites(place)
    const facts = ['names', 'addresses', 'phones', 'dates', 'other'].filter((part) => place[part])
    const headings = { names: 'Names', addresses: 'Addresses', phones: 'Phone numbers', dates: 'Dates and times', other: 'Good to know' }
    const told = place.told || mine.length > 0
    const post = place.noPostcode ? `There are none in ${place.name}` : place.postcode
      ? `${place.postcode.examples.map((code) => `<code>${esc(code)}</code>`).join(' or ')}${place.postcode.called ? `, called <span lang="${place.locale}">${esc(place.postcode.called)}</span>` : ''}${place.told || !place.postcode.source ? '' : ` <a class="src" href="${safeLink(place.postcode.source)}">${esc(site(place.postcode.source))}</a>`}`
      : told ? 'We don\'t know of any' : 'None in the standard table'
    const plainLabels = { name: 'name', 'street-address': 'street', 'address-level3': 'district', 'address-level2': 'town', 'address-level1': 'region', 'postal-code': 'postal code' }
    const labels = { name: 'Name', organization: 'Company', 'street-address': 'Street', 'address-level3': 'District', 'address-level2': 'Town', 'address-level1': place.region?.called ?? 'Region', 'postal-code': place.postcode?.called ?? 'Postal code' }
    const order = place.address.order.filter((token) => token !== 'organization')
    if (place.postcode && !order.includes('postal-code')) order.push('postal-code')
    const row = (name, value) => value ? `<dt>${name}</dt><dd>${value}</dd>` : ''
    const both = (part) => place.written?.[part] ? `${esc(place.written[part])}${place.written[part].replace(/\s/g, ' ') === computer[part]?.replace(/\s/g, ' ') || !computer[part] ? '' : ` <span class="soft">(browsers write ${esc(computer[part])})</span>`}` : esc(computer[part])
    const trips = mistakes.map((mistake) => ({ mistake, who: mine.filter((person) => met.get(person.id).some((item) => item.mistake.id === mistake.id)) })).filter(({ who }) => who.length)
    const edit = place.told ? `${REPO}/edit/main/places/${place.code}.json` : null
    page(place.slug, {
      title: `${place.name}: address, name, phone and date format | WhoFits`,
      description: `How to write names, addresses, phone numbers and dates in ${place.name}. ${place.noPostcode ? 'No postal codes.' : place.postcode ? `Postal codes look like ${place.postcode.examples[0]}.` : ''} ${place.phone ? `Phone code ${place.phone.code}.` : ''} Dates look like ${place.written?.date ?? computer.date}. For people who make forms.`.replace(/\s+/g, ' '),
      body: (up) => `<section class="band"><div class="in stack">
<div class="row head">${stamp(place, true)}<div class="stack"><h1>How names, addresses and phone numbers are written in ${esc(place.name)}</h1>
<p class="soft">${told ? `Written by ${list([...new Set([...place.by, ...mine.flatMap((person) => person.by)])].map(profile))}. ${place.locals.length ? `Confirmed by people from there: ${list(place.locals.map(profile))}.` : `Nobody from ${esc(place.name)} has confirmed it yet. <a href="#you">Can you?</a>`}` : `So far this page only has what the standard tables say. <a href="#you">Are you from ${esc(place.name)}?</a>`}</p></div></div>
<div class="cols" style="margin-top:36px"><div class="stack">
<h2>At a glance</h2>
<dl class="facts">
${row('Postal code', post)}
${row('Order of an address', order.map((token) => plainLabels[token] + (labels[token].toLowerCase() === plainLabels[token] ? '' : ` (<span lang="${place.locale}">${esc(labels[token])}</span>)`)).join(', '))}
${row('Phone', place.phone && `<code>${esc(place.phone.code)}</code>${place.phone.example ? `, at home written like <code>${esc(place.phone.example.written)}</code>` : ''}`)}
${row('Date', both('date'))}
${row('Date with words', `<span lang="${place.locale}" dir="auto">${esc(computer.longDate)}</span>`)}
${row('Time', both('time'))}
${row('Number', both('number'))}
${row('Money', place.written?.money && esc(place.written.money))}
</dl>
${!place.told && place.postcode?.source ? `<p class="small soft">Careful: Google's address table, which many forms use, has no codes for ${esc(place.name)} yet. The postal union does.</p>` : ''}
${place.tableSaid ? `<p class="small soft">Careful: the standard table says that codes here look like ${place.tableSaid.examples.map((code) => `<code>${esc(code)}</code>`).join(' or ')}.</p>` : ''}
${told ? '' : `<p class="small soft">From the Unicode CLDR${place.phone ? ', Google\'s libphonenumber' : ''} and Google\'s Address Data Service. The language shown is ${esc(place.language)}.</p>`}
${facts.map((part) => `<h2>${headings[part]}</h2><ul class="points">${place[part].map((fact) => `<li>${esc(fact.say)} ${fact.source === 'local' ? '<span class="src">(from somebody who lives there)</span>' : `<a class="src" href="${safeLink(fact.source)}">${esc(site(fact.source))}</a>`}</li>`).join('')}</ul>`).join('\n')}
<h2>A form that fits</h2>
<pre><code>${esc(formFor(place, order, labels))}</code></pre>
</div>
<div class="stack">
${mine.length ? `<h2>${mine.length === 1 ? 'Somebody' : 'People'} from ${esc(place.name)}</h2>${mine.map((person) => `${envelope(person, up, { big: true })}<p><a href="${up}people/${person.id}/"><strong>${esc(shown(person))}</strong></a>${person.latin ? ` (<bdi lang="${place.locale}">${esc(person.name)}</bdi>)` : ''}. ${esc(person.about)}</p>`).join('\n')}` : ''}
${trips.length ? `<h2>What forms from abroad get wrong here</h2><ul class="meet">${trips.map(({ mistake, who }) => { const why = who.map((person) => person.trips[mistake.id]).find(Boolean); return `<li><strong><a href="${up}mistakes/${mistake.id}/">${esc(mistake.title)}</a></strong>${why ? `<br>${esc(why)}` : ''}</li>` }).join('')}</ul>` : ''}
<div class="note" id="you"><h2>Are you from ${esc(place.name)}?</h2>
${told
  ? `<p>Then you know this better than any table. Read the page, and tell us what is wrong, old or missing. Your name goes on it.</p><div class="row">${edit ? `<a class="button" href="${edit}">Correct this page</a>` : `<a class="button" href="${up}add/?what=place&place=${place.code}">Write this page</a>`}<a class="button quiet" href="${up}add/?place=${place.code}">Add another person</a></div>`
  : `<p>Then this page is waiting for you. Is the postal code right? Do people really write the date like that? What do sign-up forms from abroad get wrong about you? You can write it in your browser, and your name goes on it.</p><div class="row"><a class="button" href="${up}add/?place=${place.code}">Add somebody from ${esc(place.name)}</a><a class="button quiet" href="${up}add/?what=place&place=${place.code}">Write this page</a></div>`}
</div></div></div></div></section>`
    })
  }

  function formFor (place, order, labels) {
    const needed = new Set(place.address.needed)
    const field = { name: 'name', 'street-address': 'street-address', 'address-level3': 'address-level3', 'address-level2': 'address-level2', 'address-level1': 'address-level1', 'postal-code': 'postal-code' }
    const lines = ['<label>Full name <input name="name" autocomplete="name" required></label>']
    for (const token of order) {
      if (token === 'name') continue
      const required = token === 'street-address' || (needed.has(token) && !(token === 'postal-code' && !place.postcode)) ? ' required' : ''
      if (token === 'street-address') lines.push(`<label>${labels[token]} <textarea name="street" autocomplete="street-address" rows="3"${required}></textarea></label>`)
      else lines.push(`<label>${labels[token]} <input name="${token.replace('address-level1', 'region').replace('address-level2', 'town').replace('address-level3', 'district').replace('postal-code', 'postcode')}" autocomplete="${field[token]}"${required}></label>`)
    }
    if (place.phone) lines.push('<label>Phone <input name="phone" type="tel" autocomplete="tel"></label>')
    return lines.join('\n')
  }

  // ---- One page for each person
  for (const person of people) {
    const place = places[person.place]
    const problems = met.get(person.id)
    const { id, place: _, placeName, about, trips, sources, by, locals, ...data } = person
    page('people/' + person.id, {
      title: `${shown(person)}, ${place.name}: a name and address to test forms with | WhoFits`,
      description: about,
      body: (up) => `<section class="band field"><div class="in cols">
${envelope(person, up, { big: true, tag: 'div' })}
<div class="stack"><h1${shown(person).split(/[\s-]/).some((word) => word.length > 14) ? ' class="long"' : ''}>${esc(shown(person))}</h1><p style="font-size:20px">${esc(about)}</p><p class="soft">From <a href="${up}${place.slug}/">${esc(place.name)}</a>. Written by ${list(by.map(profile))}. ${locals.length ? `Confirmed by ${list(locals.map(profile))}, who ${locals.length > 1 ? 'are' : 'is'} from there.` : 'Not yet confirmed by somebody from there.'}</p></div>
</div></section><div class="edge"></div>
<section class="band"><div class="in cols"><div class="stack">
<h2>${problems.length ? `What goes wrong with this name and address` : 'Nothing goes wrong here'}</h2>
${problems.length ? `<ul class="meet">${problems.sort((a, b) => Boolean(trips[b.mistake.id]) - Boolean(trips[a.mistake.id])).map(({ mistake, result }) => `<li><strong><a href="${up}mistakes/${mistake.id}/">${esc(mistake.title)}</a></strong><br>${result.right ? `<span class="said">${esc(result.shows)}</span> should be <bdi>${esc(result.right)}</bdi>` : `<span class="said">${esc(mistake.says)}</span>`}${trips[mistake.id] ? `<br>${esc(trips[mistake.id])}` : ''}</li>`).join('')}</ul>` : `<p>Every mistake we know lets ${esc(shown(person))} through. That is why nobody notices them.</p>`}
</div><div class="stack">
<h2>At a glance</h2>
<dl class="facts"><dt>First name</dt><dd>${esc(person.parts['given-name'])}</dd>${person.parts['additional-name'] ? `<dt>Between</dt><dd>${esc(person.parts['additional-name'])}</dd>` : ''}<dt>Last name</dt><dd>${esc(person.parts['family-name'] ?? 'there is none')}</dd><dt>In a polite letter</dt><dd><bdi>${esc(person.call.polite)}</bdi></dd>${person.call.friendly ? `<dt>Among friends</dt><dd><bdi>${esc(person.call.friendly)}</bdi></dd>` : ''}<dt>In a list</dt><dd><bdi>${esc(person.call.sort)}</bdi></dd><dt>Phone</dt><dd>${esc(person.phone.written)}<br><span class="soft">from abroad ${esc(person.phone.world)}</span></dd><dt>Birthday</dt><dd>${esc(person.born.written)}<br><span class="soft">${esc(person.born.note ?? `that is ${person.born.date}`)}</span></dd></dl>
<h2>For your tests</h2><pre><code>${esc(JSON.stringify(data, null, 2))}</code></pre>
<p class="small soft">Sources: ${sources?.length ? sources.map((url) => `<a href="${safeLink(url)}">${esc(site(url))}</a>`).join(', ') : 'somebody from there'}. <a href="${REPO}/edit/main/people/${person.id}.json">Something wrong? Correct it.</a></p>
</div></div></section>`
    })
  }

  // ---- Mistakes
  page('mistakes', {
    title: 'Mistakes that sign-up forms make with names, addresses and phone numbers | WhoFits',
    description: `${mistakes.length} common rules in forms and programs that turn real people away, with the people they hit and a better way for each.`,
    body: (up) => `<section class="band"><div class="in stack"><h1>${mistakes.length} mistakes that turn people away</h1><p>Each one is a rule that somebody thought was safe. The bar shows how many of our ${people.length} people run into it.</p>
<ul class="meet" style="margin-top:28px">${[...mistakes].sort((a, b) => turned(b).length - turned(a).length).map((mistake) => `<li style="max-width:none"><strong style="font-size:20px"><a href="${up}mistakes/${mistake.id}/">${esc(mistake.title)}</a></strong><div class="row" style="flex-wrap:nowrap;margin:6px 0"><span style="height:12px;background:var(--red);width:${turned(mistake).length / people.length * 70}%"></span><span class="small">${turned(mistake).length} of ${people.length}</span></div><span class="soft">${esc(mistake.instead)}</span></li>`).join('')}</ul>
<p><a href="${REPO}/blob/main/CONTRIBUTING.md#add-a-mistake">Do you know another one? Add it.</a></p></div></section>`
  })
  for (const mistake of mistakes) {
    const who = turned(mistake)
    page('mistakes/' + mistake.id, {
      title: `${mistake.title}: who gets stuck | WhoFits`,
      description: `${mistake.why} ${mistake.instead}`,
      body: (up) => `<section class="band field"><div class="in cols"><div class="stack"><h1>${esc(mistake.title)}</h1><p style="font-size:20px">${esc(mistake.why)}</p><p class="count">${who.length} of ${people.length} people run into this</p></div>
${mistake.form ? `<div class="mock">${mistake.form.replace(/ required/g, '')}<p class="err">${esc(mistake.says)}</p></div>` : `<pre><code>${esc(mistake.code)}</code></pre>`}</div></section><div class="edge"></div>
<section class="band"><div class="in stack"><h2>Do this instead</h2><p>${esc(mistake.instead)}</p><pre><code>${esc(mistake.fix)}</code></pre>
<h2>Whose letter comes back</h2>
<div class="pile">${who.map((person) => { const result = met.get(person.id).find((item) => item.mistake.id === mistake.id).result; return `<div>${envelope(person, up, { returned: true, why: result.right ? `${result.shows} should be ${result.right}` : mistake.says.replace(/^\((.*)\)$/, '$1') })}${person.trips[mistake.id] ? `<p class="small" style="margin-top:10px">${esc(person.trips[mistake.id])}</p>` : ''}</div>` }).join('')}</div>
<h2>Where it comes from</h2><p class="small soft">Sources: ${mistake.sources.map((url) => `<a href="${safeLink(url)}">${esc(site(url))}</a>`).join(', ')}. Written by ${list(mistake.by.map(profile))}. The rule itself: <a href="${REPO}/blob/main/mistakes/${mistake.id}.js">mistakes/${mistake.id}.js</a></p></div></section>`
    })
  }

  // ---- Tables of all countries
  function table (item) {
    page(item.path, {
      title: item.title + ' | WhoFits',
      description: item.description,
      scripts: ['album.js'],
      body: (up) => `<section class="band"><div class="in stack"><h1>${esc(item.title)}</h1><p>${item.intro}</p>
<input class="search" type="search" id="find" placeholder="Find a place" aria-label="Find a place">
<p class="found" id="found" role="status"></p>
<div class="scroll"><table><thead><tr>${item.columns.map((name) => `<th scope="col">${name}</th>`).join('')}</tr></thead><tbody id="album">${item.places().map((place) => `<tr data-find="${esc(findText(place))}">${item.cells(place, up).map((text) => `<td>${text}</td>`).join('')}</tr>`).join('\n')}</tbody></table></div>
<div class="note"><h2>Is your country right?</h2><p>Lines with a star were written by people. The others come straight from the published tables. If yours is wrong, open its page and tell us.</p></div></div></section>`
    })
  }
  for (const item of lists) table({ ...item, places: () => item.which(all), cells: item.cells })

  // ---- Try a form
  page('try', {
    title: 'Test your sign-up form with people from around the world | WhoFits',
    description: 'Paste the HTML of your form and see who can\'t get through: which names, addresses, postal codes and phone numbers it refuses. Everything stays in your browser.',
    scripts: ['try.js'],
    body: () => `<section class="band"><div class="in stack"><h1>Try your own form</h1><p>Paste the HTML of a form, or JSX from React. ${people.length} people fill it in. Nothing leaves your browser.</p>
<div class="cols" style="margin-top:28px"><div class="stack"><label class="f"><span>Your form</span><textarea class="code" id="form" spellcheck="false" autocomplete="off"></textarea></label>
<div class="pick"><label><input type="checkbox" id="home"> People use their own script</label></div>
<div id="fields" class="small soft"></div></div>
<div class="stack" aria-live="polite" id="answer"></div></div></div></section>`
  })

  // ---- Add somebody
  page('add', {
    title: 'Add somebody from your country | WhoFits',
    description: 'Make up a person from where you live, with a name and an address the way people really write them. In your browser, with nothing to install.',
    scripts: ['add.js'],
    body: () => `<section class="band"><div class="in stack"><h1>Add somebody from your country</h1><p>Make up a person who could live where you live. Then every form that is tested with WhoFits has to let them in. It takes about half an hour, and nothing to install.</p>
<div class="cols" style="margin-top:28px"><form id="make" class="stack" autocomplete="off"></form><div class="sticky stack" id="side"></div></div></div></section>`
  })

  page('404', { title: 'Return to sender | WhoFits', description: 'There is no page here.', body: (up) => `<section class="band"><div class="in stack"><h1>Return to sender</h1><p>There is no page at this address. <a href="${up}places/">All places</a> and <a href="${up}">the people</a> are still here.</p></div></section>` })
  return { pages, base: BASE }
}

const star = (place, up) => `<a href="${up}${place.slug}/">${esc(place.name)}</a>${place.told ? ' *' : ''}`
const lists = [
  { path: 'postal-code-formats', title: 'Postal code formats and regex for every country', description: 'What postal codes look like in each country, with examples and a pattern (regex) you can copy.', intro: 'Use the pattern as a hint and not as a wall: take small letters, spaces and dashes too, and let people through when they say that their code is right. <a href="../countries-without-postal-codes/">Some countries have none at all</a>.', columns: ['Place', 'Looks like', 'Pattern', 'Called'], which: (all) => all.filter((place) => place.postcode), cells: (place, up) => [star(place, up), place.postcode.examples.map((code) => `<code>${esc(code)}</code>`).join('<br>'), `<code>${esc(place.postcode.pattern.length > 90 ? place.postcode.pattern.slice(0, 60) + '…' : place.postcode.pattern)}</code>`, esc(place.postcode.called ?? '')] },
  { path: 'countries-without-postal-codes', title: 'Countries without postal codes', description: 'Places where people have no postal code to type, so a form must not insist on one.', intro: 'If your form needs a postal code, people from these places have to invent one. Only the ones with a star were confirmed with a source. The others have none in the standard table. We have already found six places that got codes and aren\'t in that table yet, so tell us when you know of another.', columns: ['Place', 'Phone code'], which: (all) => all.filter((place) => !place.postcode), cells: (place, up) => [star(place, up), esc(place.phone?.code ?? '')] },
  { path: 'date-formats-by-country', title: 'Date and number formats by country', description: 'How 31 December 2026, a quarter to two and 1234567.89 are written in each country.', intro: 'The same day, the same time and the same number, the way browsers write them in the main language of each place.', columns: ['Place', 'Date', 'Time', 'Number'], which: (all) => all, cells: (place, up) => { const computer = computerWrites(place); return [star(place, up), ...['date', 'time', 'number'].map((part) => `<bdi>${esc(place.written?.[part] ?? computer[part])}</bdi>`)] } },
  { path: 'phone-number-formats', title: 'Phone number formats and country codes', description: 'The country code and the way people write a phone number in each country, with an example that belongs to nobody.', intro: 'The numbers are the published examples of Google\'s libphonenumber. People write them with spaces, dashes, brackets and dots, with or without the country code, so take all of that.', columns: ['Place', 'Code', 'At home', 'From abroad'], which: (all) => all.filter((place) => place.phone?.example), cells: (place, up) => [star(place, up), esc(place.phone.code), esc(place.phone.example.written), esc(place.phone.example.world)] }
]
