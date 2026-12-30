import { scenario, answer } from './model.js'
const get = id => document.getElementById(id)
let state
let command = get('prompt').value
function run(value) {
  command = value.trim()
  get('prompt').value = command
  get('out').textContent = '$ ' + command + '\n\n' + answer(command, state)
  for (const b of document.querySelectorAll('[data-cmd]'))
    b.setAttribute('aria-pressed', command === 'seed ' + b.dataset.cmd)
}
function change(mode) {
  state = scenario(mode)
  for (const b of document.querySelectorAll('[data-mode]'))
    b.setAttribute('aria-pressed', b.dataset.mode === mode)
  for (const key of ['s','m']) {
    get(key+'Key').toggleAttribute('hidden', !state[key])
    get(key+'Result').textContent = state[key] ? 'Confirmed' : 'Pending'
  }
  for (const id of ['verdict','observed','decision']) get(id).textContent = state[id]
  document.body.dataset.mode = mode
  run(command)
}
for (const b of document.querySelectorAll('[data-mode]')) b.onclick = () => change(b.dataset.mode)
for (const b of document.querySelectorAll('[data-cmd]')) b.onclick = () => run('seed ' + b.dataset.cmd)
document.querySelector('form').onsubmit = e => { e.preventDefault(); run(get('prompt').value) }
get('fault').onclick = () => {
  change('both')
  run('seed check ExclusiveAllocation')
  document.querySelector('[data-mode=both]').focus()
  document.querySelector('figure').scrollIntoView({block:'center'})
}
change('sydney')
