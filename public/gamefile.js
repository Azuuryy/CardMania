import { presets, upgrade } from './games.js'
import { validate } from './rules.js'

export const maxFile = 60000
const damaged = 'Ce jeu est incomplet ou abîmé. Rien n’a été importé.'
const stranger = 'Ce n’est pas un jeu CardMania.'

export const pack = ({ key, cfg }) => JSON.stringify({ format: 'cardmania', version: 1, key, cfg })
export function unpack(text) {
  if (text.length > maxFile) throw Error('Ce fichier est trop gros pour un jeu CardMania.')
  let file
  try {
    file = JSON.parse(text)
  } catch {
    throw Error(stranger)
  }
  if (file?.format !== 'cardmania') throw Error(stranger)
  if (file.version !== 1) throw Error('Ce jeu vient d’une version plus récente de CardMania.')
  const { key, cfg } = file
  if (!Object.hasOwn(presets, key) || cfg?.version !== 2) throw Error(damaged)
  try {
    return { key, cfg: validate(upgrade(key, cfg)) }
  } catch {
    throw Error(damaged)
  }
}
export function freeTitle(title, taken) {
  if (!taken.includes(title)) return title
  for (let n = 2; ; n++) {
    const next = title.slice(0, 39 - String(n).length) + ' ' + n
    if (!taken.includes(next)) return next
  }
}
export function fileName(title) {
  const name = title
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase()
  return (name || 'jeu') + '.cardmania.json'
}
