import { icon } from './art.js'
import { maxFile, unpack } from './gamefile.js'

export const importForm = `<form class="import">
  <label class="drop">${icon('enter')}<b>Choisir un fichier</b><span>ou le déposer ici</span><input type="file" accept=".json,application/json"></label>
  <label>Ou coller le texte d’un jeu<textarea name="text" rows="4" spellcheck="false"></textarea></label>
  <p role="alert"></p><button class="primary" type="submit">Importer</button></form>`

// Nothing leaves this form unless the whole file is a valid game.
export function bindImport(form, onGame) {
  const area = form.querySelector('textarea')
  const report = (message) => (form.querySelector('[role=alert]').textContent = message)
  const load = (text) => {
    let game
    try {
      game = unpack(text.trim())
    } catch (err) {
      return report(err.message)
    }
    onGame(game)
  }
  const open = async (file) => {
    if (!file) return
    // Reading is skipped for large files; unpack then explains why.
    load(file.size > maxFile * 4 ? 'x'.repeat(maxFile + 1) : await file.text())
  }
  form.querySelector('[type=file]').onchange = (e) => {
    open(e.target.files[0])
    e.target.value = ''
  }
  form.ondragover = (e) => {
    e.preventDefault()
    form.classList.add('over')
  }
  form.ondragleave = () => form.classList.remove('over')
  form.ondrop = (e) => {
    e.preventDefault()
    form.classList.remove('over')
    open(e.dataTransfer.files[0])
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    if (area.value.trim()) load(area.value)
    else report('Choisis un fichier ou colle un texte.')
  }
}
