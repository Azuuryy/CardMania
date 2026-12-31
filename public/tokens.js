import { icon } from './art.js'
import { esc } from './html.js'

/* A list of short values shown as tokens. `path` names the list in the game. A fixed list can only be
   put in another order. */
export const tokens = (path, values, label, { fixed = false, hint = '' } = {}) =>
  `<div class="tokens" data-list="${path}" role="group" aria-label="${esc(label)}">${values
    .map(
      (v, i) =>
        `<span class="token ${fixed ? 'fixed' : ''}" role="group" tabindex="0" data-key="token:${path}:${i}" data-value="${esc(v)}" aria-label="${esc(v)}, place ${i + 1} sur ${values.length}. Flèches pour déplacer.">${esc(v)}${
          fixed
            ? ''
            : `<button type="button" data-cmd="value:${path}:${i}" tabindex="-1" aria-label="Retirer ${esc(v)}">${icon('close')}</button>`
        }</span>`,
    )
    .join('')}${
    fixed
      ? ''
      : `<input name="add:${path}" data-new="${path}" placeholder="${esc(hint)}" aria-label="Ajouter : ${esc(label)}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done">`
  }</div>`

/* `add(path, text)` changes the game and says nothing of the page. `redraw(focus)` shows it.
   The returned function takes in what is typed but not yet confirmed. */
export function wireTokens(form, { add, drop, move, redraw }) {
  let pressed = false
  const enter = (el) => {
    if (!el?.value.trim()) return
    const text = el.value
    el.value = ''
    add(el.dataset.new, text)
  }
  const confirm = (el) => {
    enter(el)
    redraw(`[name="${el.name}"]`)
  }
  form.addEventListener('input', (e) => {
    const el = e.target
    if (el.dataset.new && /[\s,;]/.test(el.value)) el.value.trim() ? confirm(el) : (el.value = '')
  })
  form.addEventListener('keydown', (e) => {
    const el = e.target,
      stop = () => {
        e.preventDefault()
        e.stopPropagation()
      }
    if (el.dataset.new) {
      if (e.key === 'Enter') {
        stop()
        confirm(el)
      } else if (e.key === 'Escape' && el.value) {
        stop()
        el.value = ''
        redraw(`[name="${el.name}"]`)
      } else if (e.key === 'Backspace' && !el.value && !e.repeat) {
        stop()
        const all = el.parentNode.querySelectorAll('.token')
        drop(el.dataset.new, all.length - 1)
      }
    } else if (el.classList.contains('token')) {
      const list = el.parentNode,
        path = list.dataset.list,
        i = [...list.querySelectorAll('.token')].indexOf(el)
      const way = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]
      if (way) {
        stop()
        move(path, i, i + way)
      } else if (['Delete', 'Backspace'].includes(e.key) && !el.classList.contains('fixed')) {
        stop()
        drop(path, i)
      }
    }
  })
  // Leaving the field keeps what was typed. The page is redrawn once the click that caused it is over.
  form.addEventListener('focusout', (e) => {
    const el = e.target
    if (!el.dataset.new || !el.value.trim() || !form.isConnected) return
    enter(el)
    const show = () => form.isConnected && redraw()
    if (pressed) addEventListener('pointerup', () => setTimeout(show), { once: true })
    else setTimeout(show, 300)
  })
  form.addEventListener(
    'pointerdown',
    (e) => {
      pressed = true
      const over = () => (pressed = false)
      addEventListener('pointerup', () => setTimeout(over), { once: true })
      addEventListener('pointercancel', over, { once: true })
      const el = e.target.closest('.token')
      if (el && !e.target.closest('button') && !e.button) drag(el, e)
    },
    true,
  )
  form.addEventListener('click', (e) => {
    if (e.target.matches('.tokens')) e.target.querySelector('input')?.focus()
  })
  function drag(el, { clientX, clientY, pointerId }) {
    const list = el.parentNode,
      all = () => [...list.querySelectorAll('.token')],
      from = all().indexOf(el)
    let moved = false
    const follow = (e) => {
      if (e.pointerId !== pointerId) return
      if (!moved && Math.hypot(e.clientX - clientX, e.clientY - clientY) < 6) return
      moved = true
      el.classList.add('dragged')
      const over = all().find((other) => {
        const b = other.getBoundingClientRect()
        return (
          other !== el &&
          e.clientX > b.left &&
          e.clientX < b.right &&
          e.clientY > b.top &&
          e.clientY < b.bottom
        )
      })
      if (over) all().indexOf(over) > all().indexOf(el) ? over.after(el) : over.before(el)
    }
    const end = (e) => {
      if (e.pointerId !== pointerId) return
      for (const [name, f] of [
        ['pointermove', follow],
        ['pointerup', end],
        ['pointercancel', end],
      ])
        removeEventListener(name, f)
      if (!moved || !form.isConnected) return
      if (e.type === 'pointercancel') redraw()
      else move(list.dataset.list, from, all().indexOf(el))
    }
    addEventListener('pointermove', follow)
    addEventListener('pointerup', end)
    addEventListener('pointercancel', end)
  }
  return () => form.querySelectorAll('[data-new]').forEach(enter)
}
