const find = document.getElementById('find')
const items = [...document.querySelectorAll('#album > [data-find]')]
const status = document.getElementById('found')
const plain = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
let timer
find.addEventListener('input', () => {
  const wanted = plain(find.value)
  let count = 0
  for (const item of items) {
    item.hidden = !plain(item.dataset.find).includes(wanted)
    if (!item.hidden) count++
  }
  clearTimeout(timer)
  timer = setTimeout(() => {
    if (!status) return
    status.textContent = wanted && count === 0
      ? 'Nothing found. Try the name in English.'
      : `${count} ${count === 1 ? 'place' : 'places'}`
  }, 250)
})

// The search stays in the address, so a reload, the Back button and a shared link show it again.
find.addEventListener('input', () => {
  const address = new URL(location.href)
  if (find.value.trim()) address.searchParams.set('find', find.value.trim())
  else address.searchParams.delete('find')
  history.replaceState(history.state, '', address)
})
const asked = new URLSearchParams(location.search).get('find')
if (asked) {
  find.value = asked
  find.dispatchEvent(new Event('input'))
}
