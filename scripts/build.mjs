/**
 * Build the two runtime artifacts of the bundle:
 * - lib/index.js: the Host plugin, one ESM module.
 * - lib/client.js: the browser module in the loader's wire format, with
 *   `react` resolved from the page's module table instead of bundled.
 */
import { build } from 'esbuild'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(new URL('.', import.meta.url)))
const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))

await rm(join(root, 'lib'), { recursive: true, force: true })
await mkdir(join(root, 'lib'), { recursive: true })

await build({
  entryPoints: [join(root, 'src/host/index.ts')],
  outfile: join(root, 'lib/index.js'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  sourcemap: false,
  logLevel: 'silent',
  external: ['node:*'],
})

const client = await build({
  entryPoints: [join(root, 'src/client/index.tsx')],
  outfile: join(root, '.client.cjs'),
  bundle: true,
  write: false,
  platform: 'browser',
  format: 'cjs',
  target: 'es2020',
  jsx: 'transform',
  jsxFactory: 'React.createElement',
  jsxFragment: 'React.Fragment',
  external: ['react'],
  logLevel: 'silent',
})

const body = client.outputFiles[0].text
const indent = text => text.split('\n').map(line => (line === '' ? '' : `    ${line}`)).join('\n')

const wrapped = `window.__ModuleLoader__.load({
  id: ${JSON.stringify(pkg.name)},
  factory(require) {
    var module = { exports: {} };
    var exports = module.exports;
${indent(body)}
    return module.exports;
  },
});
`

await writeFile(join(root, 'lib/client.js'), wrapped)
await rm(join(root, '.client.cjs'), { force: true })
console.log(`built ${pkg.name}: lib/index.js, lib/client.js`)
