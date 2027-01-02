<p align="center"><a href="https://matrixlolz.github.io/whofits/"><img src="docs/whofits.png" alt="Letters to people from around the world. Most of them are stamped Return to sender, because a form refused the name or the postal code." width="860"></a></p>

# WhoFits

**Who can't sign up to your app?** WhoFits has people from around the world with names, addresses, phone numbers and birthdays written the way people write them at home. Let them fill in your form, and see who gets stuck.

**[Switch some rules on](https://matrixlolz.github.io/whofits/)** · **[Try your own form](https://matrixlolz.github.io/whofits/try/)** · **[Find your country](https://matrixlolz.github.io/whofits/places/)** · **[Good first issues](https://github.com/matrixlolz/whofits/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22)**

```
$ npx github:matrixlolz/whofits signup.html

This form turns away 4 of 23 people.

Suryani, Indonesia
  Last name: must be filled in, but there is nothing to type
S. Karthikeyan, India
  Last name: wants at least 2 characters ("S")
O Jiho (오지호), South Korea
  Last name: wants at least 2 characters ("O")
Khin Thida Win (ခင်သီတာဝင်း), Myanmar
  Last name: must be filled in, but there is nothing to type
```

## Is your country right?

Every place in the world has [a page](https://matrixlolz.github.io/whofits/places/). Most of them only have what the published tables say. Those are good, but they can't know everything: they still give Myanmar five-digit postal codes, and [the post office there uses seven](https://www.upu.int/UPU/media/upu/PostalEntitiesFiles/addressingUnit/mmrEn.pdf).

You know better than any table how things are written where you live. **[Add somebody from your country](https://matrixlolz.github.io/whofits/add/)** in your browser. There is nothing to install, a check tells you what is missing, and your name goes on the page. From then on, every form that is tested with WhoFits has to let your neighbour in.

## Use it

You need [Node](https://nodejs.org) 20 or newer. There are no other packages.

```
npx github:matrixlolz/whofits signup.html          # a file with HTML or JSX
npx github:matrixlolz/whofits https://example.com  # a page, if its form is in the HTML
npx github:matrixlolz/whofits rule postal-code "\d{5}"
npx github:matrixlolz/whofits place japan
npx github:matrixlolz/whofits help
```

It ends with an error code when somebody is turned away, so you can put it in your checks. `--only de,at,ch` tries people from some countries only, and `--json` gives the answers as data.

### In your pull requests

Somebody changes a form, and a neighbour can't sign up any more. This check says so before it is merged. Put it into `.github/workflows/forms.yml`:

```yaml
name: Forms
on: pull_request
permissions:
  contents: read
jobs:
  whofits:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: matrixlolz/whofits@main
        with:
          files: src/signup.html src/checkout.html
          allow: 3
```

The summary of the run lists who is turned away, and why. `allow` is how many people each form may turn away before the check fails, and without it that is nobody. New people join WhoFits all the time, so a form that passes today can fail next month. If you don't want that, write the number of a commit instead of `main`. If the name of a file has a space in it, start with `files: |` and write one file on each line. The Action only reads regular local files inside the checkout; a missing file or an inconclusive check fails regardless of `allow`.

### In your own tests

A form can look fine, and the code behind it still says no. Send everybody through your own function:

```
npm install --save-dev github:matrixlolz/whofits
```

```js
import test from 'node:test'
import assert from 'node:assert/strict'
import { everybody } from 'whofits'
import { signUp } from './sign-up.js'

test('everybody can sign up', async () => {
  const turnedAway = await everybody((person, type) => signUp({
    name: type('name'),
    postcode: type('postal-code'),
    phone: type('tel')
  }))
  assert.deepEqual(turnedAway.map(({ person, error }) => `${person.name}: ${error?.message}`), [])
})
```

`type('family-name')` is what this person would type, and `''` if there is nothing to type. The words are the ones that [browsers use for autofill](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/autocomplete).

With Playwright, Cypress or anything else, take the people from `import { people } from 'whofits'`. In other languages, use [people.json](https://matrixlolz.github.io/whofits/people.json) or [people.csv](https://matrixlolz.github.io/whofits/people.csv).

### With Claude Code

```
/plugin marketplace add matrixlolz/whofits
/plugin install whofits@whofits
```

Then Claude tries the forms that it writes before you ship them. Other agents can read [skills/whofits/SKILL.md](skills/whofits/SKILL.md).

## What this is not

It is not a library that formats addresses or checks phone numbers. [libphonenumber](https://github.com/google/libphonenumber), [libaddressinput](https://github.com/google/libaddressinput), [address-formatting](https://github.com/OpenCageData/address-formatting) and the [Unicode CLDR](https://cldr.unicode.org) do that well, and WhoFits builds on their tables. [Faker](https://github.com/faker-js/faker) makes thousands of random people. The people here are few, and each one is here for a reason that is written next to the name.

All of them are made up. Their phone numbers were set aside for films or are published examples, and the check refuses any other.

## How it is made

`people/`, `places/` and `mistakes/` hold what people add, one small file for each. `lib/` reads forms and tries people in them, and it is the same code on the website, on the command line and in the tests. `site/` is the website. [CONTRIBUTING.md](CONTRIBUTING.md) shows how to join in.

WhoFits is looked after by [matrixlolz](https://github.com/matrixlolz).

## Licence

[MIT](LICENSE). The tables from Google and Unicode and the fonts have their own licences, see [NOTICE](NOTICE).
