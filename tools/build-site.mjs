// Builds the browser demo into site/ for Netlify.
import { cpSync, mkdirSync, rmSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs'

rmSync('site', { recursive: true, force: true })
mkdirSync('site/fonts', { recursive: true })
cpSync('web', 'site', { recursive: true })
mkdirSync('site/lib', { recursive: true })
// Boo's pixel art, physics and behaviour, shared with the desktop app.
// In the source tree these live in src/renderer/ and reach utils with ../../web/utils.js.
// In the built site they land in site/lib/ while utils.js sits at site/utils.js, so the
// shared files are copied with that one import rewritten to the site layout (../utils.js).
for (const f of ['sprites.js', 'world.js', 'brain.js']) {
  const src = readFileSync(`src/renderer/${f}`, 'utf-8').replaceAll('../../web/utils.js', '../utils.js')
  writeFileSync(`site/lib/${f}`, src)
}
for (const w of [400, 500, 600, 700]) {
  copyFileSync(`node_modules/@fontsource/dm-sans/files/dm-sans-latin-${w}-normal.woff2`, `site/fonts/dm-sans-latin-${w}-normal.woff2`)
}
console.log('Built the browser demo into site/')
