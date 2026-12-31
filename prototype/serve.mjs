// Throwaway static server for the prototype. Only the files listed here are reachable.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { networkInterfaces } from 'node:os'

const js = 'text/javascript'
const files = {
  '/': ['index.html', 'text/html'],
  '/style.css': ['style.css', 'text/css'],
  '/app.js': ['app.js', js],
  '/motion.js': ['motion.js', js],
  '/faces.js': ['faces.js', js],
  '/icons.svg': ['../node_modules/lucide-static/sprite.svg', 'image/svg+xml'],
  '/dm.woff2': [
    '../node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2',
    'font/woff2',
  ],
}
for (const f of [
  'table',
  'teams',
  'policy',
  'desk',
  'library',
  'formats',
  'art',
  'rules',
  'engine',
  'games',
])
  files['/engine/' + f + '.js'] = ['../public/' + f + '.js', js]

const port = Number(process.env.PORT || 3220)
const host = process.env.LAN ? '0.0.0.0' : '127.0.0.1'
createServer(async (req, res) => {
  const path = req.url.split('?')[0]
  if (!Object.hasOwn(files, path)) return res.writeHead(404).end()
  const [file, type] = files[path]
  try {
    const data = await readFile(new URL(file, import.meta.url))
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(data)
  } catch {
    res.writeHead(500).end()
  }
}).listen(port, host, () => {
  console.log('PC        http://127.0.0.1:' + port)
  if (process.env.LAN)
    for (const list of Object.values(networkInterfaces()))
      for (const a of list)
        if (a.family === 'IPv4' && !a.internal) console.log('Téléphone http://' + a.address + ':' + port)
})
