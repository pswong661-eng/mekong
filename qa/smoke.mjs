// Smoke test: load the built bundle with stub SDK/React modules, call
// register(ctx), then drive both Naga simulations and painters against a
// recording 2D context. Run: node qa/smoke.mjs
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
let code = readFileSync(join(root, 'desktop', 'plugin.js'), 'utf8')
const dir = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'mekong-'))
const stubs = {
  '@hermes/plugin-sdk': `
    export const THEMES_AREA = 'themes', PALETTE_AREA = 'palette', CHAT_OVERLAY_AREA = 'chat.overlay'
    export const atom = v => { const ls = new Set(); return { get: () => v, set(n) { v = n; ls.forEach(f => f(v)) }, listen(f) { ls.add(f); return () => ls.delete(f) } } }
    export const requested = []
    export const requestTheme = name => { requested.push(name); return true }
    export const useChatOverlay = () => { throw new Error('not in render') }
    export const useTheme = () => ({ themeName: 'mekong-sunset', resolvedMode: 'dark' })
    export const useValue = s => s.get()`,
  'react': 'export const useEffect = () => {}, useRef = v => ({ current: v })',
  'react/jsx-runtime': 'export const jsx = (type, props) => ({ type, props })'
}
for (const [name, src] of Object.entries(stubs)) {
  const file = join(dir, name.replace(/[@/]/g, '_') + '.mjs')
  writeFileSync(file, src)
  code = code.split(`from '${name}'`).join(`from '${pathToFileURL(file).href}'`)
}
code += '\nexport const __test = { THEME_MODULES, createSim, laneOf, step, paint, action1, action2, onInput, onPointer, isBusy, themeFor, mouthPos, CLEARANCE }\n'
const bundleFile = join(dir, 'bundle.mjs')
writeFileSync(bundleFile, code)
const mod = await import(pathToFileURL(bundleFile).href)
const sdk = await import(pathToFileURL(join(dir, '_hermes_plugin-sdk.mjs')).href)

const regs = []
const store = new Map()
const plugin = mod.default
assert.ok(plugin?.id === 'mekong-naga' && typeof plugin.register === 'function', 'valid default HermesPlugin export')
plugin.register({
  register: r => regs.push(r),
  storage: { get: (k, f) => (store.has(k) ? store.get(k) : f), set: (k, v) => store.set(k, v), remove: k => store.delete(k) },
  onDispose: () => {}
})
const byArea = a => regs.filter(r => r.area === a)
const themes = byArea('themes')
assert.equal(themes.length, 2, 'two THEMES_AREA registrations')
assert.equal(byArea('chat.overlay').length, 1, 'one CHAT_OVERLAY_AREA registration')
const names = themes.map(t => t.data.name).sort()
assert.deepEqual(names, ['mekong-dawn', 'mekong-sunset'])
for (const t of themes) {
  assert.ok(t.data.label && t.data.colors && typeof t.data.colors.background === 'string', `${t.data.name} colors`)
  assert.equal(typeof t.data.colors.primary, 'string')
  assert.ok(t.data.darkColors && typeof t.data.darkColors.background === 'string')
  assert.ok(t.data.customCSS.includes('data:image/webp;base64,UklGR'), `${t.data.name} backdrop in CSS`)
  assert.ok((t.data.customCSS.match(/url\("data:image\/webp/g) || []).length >= 2, `${t.data.name} dark+light`)
}
const palette = byArea('palette')
palette.find(p => p.data.id === 'mekong-naga.use.mekong-dawn').data.run()
palette.find(p => p.data.id === 'mekong-sunset.fireball-volley').data.run()
assert.deepEqual(sdk.requested, ['mekong-dawn', 'mekong-sunset'])
palette.find(p => p.data.id === 'mekong-naga.props').data.run()
assert.equal(store.get('props'), false)
assert.throws(() => regs.find(r => r.area === 'chat.overlay').render().type({}), /not in render/)

const calls = { n: 0 }
const g = new Proxy({}, {
  get: (t, k) => (k in t ? t[k] : (k === 'measureText' ? () => ({ width: 40 }) : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : (...a) => { calls.n++ })),
  set: (t, k, v) => { t[k] = v; return true }
})
const { THEME_MODULES, createSim, laneOf, step, paint, action1, action2, onInput, onPointer, isBusy, themeFor, mouthPos, CLEARANCE } = mod.__test
assert.ok(CLEARANCE <= 120, 'clearance within 120px cap')
assert.equal(themeFor('mekong-dawn-accent-ff0000').id, 'mekong-dawn')
assert.equal(themeFor('nous'), null)
const geo = { width: 960, height: 680, composer: { left: 170, top: 520, width: 620 } }
for (const m of THEME_MODULES) {
  for (const dark of [true, false]) {
    const s = createSim(m, 0)
    s.dark = dark; s.ink = dark ? m.INK.dark : m.INK.light
    const lane = laneOf(geo)
    assert.ok(lane && lane.h > 60)
    let now = 0
    for (let i = 0; i < 320; i++) {
      now += 33
      s.thinking = i > 60 && i < 150
      if (i % 5 === 0) onInput(s, now, lane)
      if (i === 30) action1(s, lane)
      if (i === 120 || i === 210) action2(s, lane)
      if (i % 11 === 0) onPointer(s, lane, lane.left + 300, lane.waterY - 10, now)
      step(s, 0.033, lane)
      paint(g, s, lane, geo.width, geo.height)
      assert.ok(Number.isFinite(s.u) && Number.isFinite(s.pitch) && Number.isFinite(s.jaw))
      for (const fb of s.fireballs) assert.ok(Number.isFinite(fb.x) && Number.isFinite(fb.y))
    }
    assert.ok(s.fireballs.length >= 0 && s.smoke.length >= 0)
    const mpos = mouthPos(s, lane)
    assert.ok(mpos.y < lane.waterY && mpos.y >= lane.top - 20)
  }
  assert.equal(laneOf({ width: 300, height: 300, composer: { left: 20, top: 250, width: 180 } }), null)
  assert.equal(laneOf({ width: 900, height: 300, composer: { left: 20, top: 60, width: 600 } }), null)
  console.log(`sim ok: ${m.id}`)
}
console.log(`registrations: ${regs.length} total, THEMES_AREA=${themes.length}, CHAT_OVERLAY_AREA=${byArea('chat.overlay').length}, PALETTE_AREA=${palette.length}`)
console.log(`draw calls recorded: ${calls.n}`)
console.log('SMOKE OK')
