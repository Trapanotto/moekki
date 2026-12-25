import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const file = (name) => readFileSync(join('dist', name))
const embedded = (name, type) => 'data:' + type + ';base64,' + file(name).toString('base64')
let page = file('index.html').toString()
const maps = {}
for (const key of [
  'taivas',
  'kuusi',
  'honka',
  'haapa',
  'savu',
  'vuolukivi',
  'frotee',
  'havu',
  'kaarna',
  'hanki',
  'villa',
  'nahka',
  'sormet',
])
  maps[key] = embedded(key + '.webp', 'image/webp')
maps.varjo = embedded('varjo.bin', 'application/octet-stream')
for (const name of readdirSync('dist/people')) maps['people/' + name.replace('.bin', '')] = embedded('people/' + name, 'application/octet-stream')
const script = /<script [^>]*src="([^"]+\.js)"[^>]*><\/script>/g
const style = /<link [^>]*href="([^"]+\.css)"[^>]*>/g
if ([...page.matchAll(script)].length !== 1 || !page.match(style) || page.includes('modulepreload'))
  throw Error('Offline packaging expects a single entry chunk.')
page = page.replace(style, (_, name) => {
  const css = file(name)
    .toString()
    .replace(
      /url\(\s*["']?\.\/([^"'()]+\.(woff2?))["']?\s*\)/g,
      (_, path, ext) => 'url(' + embedded('assets/' + path, 'font/' + ext) + ')',
    )
  return '<style>' + css + '</style>'
})
page = page.replace('./arrival.jpg', embedded('arrival.jpg', 'image/jpeg'))
page = page.replace('./signet.svg', embedded('signet.svg', 'image/svg+xml'))
page = page.replace(
  script,
  (_, path) =>
    '<script type="application/json" id="embedded-maps">' +
    JSON.stringify(maps) +
    '</script><script type="audio/mpeg" id="embedded-sound">' +
    embedded('aani.mp3', 'audio/mpeg') +
    '</script>\n<script type="module">' +
    file(path)
      .toString()
      .replace(/<\/script/gi, '<\\/script') +
    '</script>',
)
const licenses = ['@fontsource-variable/manrope', '@fontsource/cormorant-garamond'].map((name) =>
  readFileSync(join('node_modules', name, 'LICENSE'), 'utf8'),
)
licenses.push(readFileSync('docs/audio.md', 'utf8'), readFileSync('docs/people.md', 'utf8'))
writeFileSync('dist/THIRD-PARTY.txt', licenses.join('\n'))
page = page.replace(
  '</body>',
  () => '<template id="licenses">' + licenses.join('\n').replaceAll('<', '&lt;') + '</template></body>',
)
writeFileSync('dist/Moekki.html', page)
console.log('Standalone edition in dist/Moekki.html')
