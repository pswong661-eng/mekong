// Mekong Naga: shared simulation and FX painter for the realistic Phaya Naga art.
// The dragon and Mekong landscape are painted by each theme's backdrop CSS;
// this module adds live blackbody fireballs, embers, smoke wisps, water ripples
// and shimmering river reflections in the reserved lane above the composer.

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)
const lerp = (a, b, t) => a + (b - a) * t
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

const THEME_MODULES = []
const registerThemeModule = make => { THEME_MODULES.push(make()) }

// Base theme or any accent retint (`<id>-accent-<hex>`).
const matchesTheme = (name, id) => name === id || (typeof name === 'string' && name.startsWith(`${id}-accent-`))
const themeFor = name => THEME_MODULES.find(mod => matchesTheme(name, mod.id)) || null

// Space reserved after the last message so fireballs and reflections never cover text.
const CLEARANCE = 118
const FONT = "'Noto Sans Lao', 'Phetsarath OT', 'DejaVu Sans', system-ui, sans-serif"

/* ── Theme CSS ───────────────────────────────────────────────────────────
   Theme CSS is how a theme styles the app, so the slot selectors live here
   and only here. The painted backdrop is a fixed CSS background with a
   readability veil; no JavaScript touches the app's DOM. */

/* @css-template-begin */
const cssFor = (mod, art) => {
  const T = `:root:is([data-hermes-theme="${mod.id}"], [data-hermes-theme^="${mod.id}-accent-"])`
  const COMPOSER = '[data-slot="composer-surface"]'
  const g = mod.ground
  const groundMix = p => `color-mix(in srgb, var(--mn-ground) ${p}, transparent)`
  const lightBg = `linear-gradient(90deg, ${groundMix('32%')} 0%, ${groundMix('48%')} 32%, ${groundMix('56%')} 70%, ${groundMix('28%')} 100%)`
  const darkBg = `linear-gradient(90deg, ${groundMix('20%')} 0%, ${groundMix('36%')} 32%, ${groundMix('44%')} 70%, ${groundMix('20%')} 100%)`
  return `
${T} {
  --skin-rule: color-mix(in srgb, var(--theme-foreground) 14%, transparent);
  --skin-veil: 80%;
  --skin-rail: 62%;
  --portal-skin-window: ${g.light};
  --mn-ground: ${g.light};
  background: ${lightBg}, url("${art.light}") center 30% / cover no-repeat fixed, var(--ui-bg-chrome, ${g.light}) !important;
  --ui-chat-surface-background: transparent;
  --ui-sidebar-surface-background: transparent;
  --ui-editor-surface-background: transparent;
  --ui-terminal-surface-background: var(--ui-bg-chrome, ${g.light});
}
${T}.dark {
  --portal-skin-window: ${g.dark};
  --mn-ground: ${g.dark};
  --skin-veil: 72%;
  --skin-rail: 50%;
  background: ${darkBg}, url("${art.dark}") center 30% / cover no-repeat fixed, var(--ui-bg-chrome, ${g.dark}) !important;
}
${T}:has([data-chat-landing="true"]) {
  background: linear-gradient(${groundMix('10%')}, ${groundMix('18%')}), url("${art.light}") center 30% / cover no-repeat fixed, var(--ui-bg-chrome, ${g.light}) !important;
}
${T}.dark:has([data-chat-landing="true"]) {
  background: linear-gradient(${groundMix('8%')}, ${groundMix('20%')}), url("${art.dark}") center 30% / cover no-repeat fixed, var(--ui-bg-chrome, ${g.dark}) !important;
}
${T} body { background: transparent !important; }
${T} [data-contrib-shell], ${T} [data-slot='sidebar-wrapper'] { background-color: transparent !important; }
${T} [data-glass-opaque], ${T} [data-glass-raised] {
  --ui-chat-surface-background: var(--ui-bg-chrome, ${g.light});
  --ui-editor-surface-background: var(--ui-bg-chrome, ${g.light});
  --ui-sidebar-surface-background: var(--ui-bg-sidebar, ${g.light});
}
${T}[data-shell='portal'] {
  --portal-surface-canvas: transparent !important;
  --portal-surface-stage: var(--ui-bg-chrome, ${g.light}) !important;
  --ui-chat-surface-background: transparent !important;
  --ui-editor-surface-background: transparent !important;
  --artwork-paint: linear-gradient(transparent) !important;
  --portal-surface-stage-veil: transparent !important;
  --portal-surface-stage-veil-conversation: transparent !important;
  --artwork-panel-noise: linear-gradient(transparent) !important;
  --artwork-stage-noise: linear-gradient(transparent) !important;
  --portal-sidebar-panel-background: color-mix(in srgb, var(--ui-bg-chrome, ${g.light}) var(--skin-veil), transparent) !important;
}
@media (max-width: 639.98px) {
  ${T}[data-shell='portal'][data-portal-sheet] { --portal-surface-canvas: var(--ui-bg-chrome, ${g.light}) !important; }
}
${T} [data-slot="global-nav"] {
  background-color: color-mix(in srgb, var(--ui-bg-chrome, ${g.light}) var(--skin-rail), transparent);
}
${T} [data-slot="sidebar"] {
  background-color: color-mix(in srgb, var(--ui-bg-chrome, ${g.light}) var(--skin-veil), transparent) !important;
  -webkit-backdrop-filter: blur(14px) saturate(1.18);
  backdrop-filter: blur(14px) saturate(1.18);
}
${T} ${COMPOSER} {
  --composer-fill: color-mix(in srgb, var(--ui-bg-editor, ${g.light}) 84%, transparent) !important;
  -webkit-backdrop-filter: blur(14px) saturate(1.2);
  backdrop-filter: blur(14px) saturate(1.2);
  border-color: color-mix(in srgb, var(--theme-primary) 40%, var(--skin-rule)) !important;
}
${T}.dark ${COMPOSER} {
  box-shadow: 0 0 28px -10px color-mix(in srgb, var(--theme-primary) 46%, transparent);
}
`
}
/* @css-template-end */

/* ── Geometry & Simulation ───────────────────────────────────────────── */

function laneOf(g) {
  const c = g && g.composer
  if (!c || !(c.width >= 260)) return null
  const top = c.top - CLEARANCE + 8
  if (top < 10 || c.top < 128) return null
  const left = Math.max(8, c.left)
  const right = Math.min(g.width - 8, c.left + c.width)
  if (right - left < 240) return null
  const waterY = c.top - 22
  return {
    left, right, width: right - left,
    waterY, top, composerTop: c.top - 10,
    h: waterY - top
  }
}

function createSim(mod, now) {
  return {
    mod, dark: true, ink: mod.INK.dark,
    t: 0, seen: now, thinking: false, landing: true,
    u: 0.5, pitch: -0.1, jaw: 0.2,
    fireAcc: 0.35, burstTimer: 2.4, flash: 0,
    pointer: { x: 0, y: 0, t: 0 },
    fireballs: [], sparks: [], ripples: [], droplets: [], smoke: [], krathongs: [],
    callout: { text: '', timer: 0, max: 0 },
    rng: 1337
  }
}

function rand(s) {
  s.rng = (s.rng * 1664525 + 1013904223) >>> 0
  return s.rng / 4294967296
}

function mouthPos(s, lane) {
  if (!lane) return { x: 0, y: 0 }
  return { x: lane.left + lane.width * 0.28, y: lane.waterY - lane.h * 0.32 }
}

function spawnRipple(s, lane, x, size = 1) {
  if (!lane || s.ripples.length > 70) return
  s.ripples.push({ x, y: lane.waterY + (rand(s) - 0.3) * 3, r: 3 * size, vr: (20 + rand(s) * 14) * size, age: 0, life: 1.3 + rand(s) * 0.5 })
}

function spawnDroplets(s, lane, x, count, power = 1) {
  if (!lane || s.droplets.length > 140) return
  for (let i = 0; i < count; i++) {
    s.droplets.push({
      x: x + (rand(s) - 0.5) * 10,
      y: lane.waterY - 1,
      vx: (rand(s) - 0.5) * 46 * power,
      vy: -(22 + rand(s) * 44) * power,
      r: 0.7 + rand(s) * 0.9,
      age: 0, life: 0.45 + rand(s) * 0.3
    })
  }
}

function spawnFireball(s, lane, opts = {}) {
  if (!lane || s.fireballs.length > 44) return
  const scale = opts.scale || 1
  const r = (4.6 + rand(s) * 3.4) * scale
  const x = opts.x != null ? opts.x : lane.left + 22 + rand(s) * Math.max(20, lane.width - 44)
  const life = opts.life || (3.0 + rand(s) * 1.4)
  s.fireballs.push({
    x, y: opts.y != null ? opts.y : (opts.fromAir ? (lane.top + 34 + rand(s) * Math.max(10, lane.h - 36)) : lane.waterY - 1),
    vx: opts.vx != null ? opts.vx : (rand(s) - 0.5) * 14,
    vy: opts.vy != null ? opts.vy : -(44 + rand(s) * 40),
    vyT: opts.vyT != null ? opts.vyT : -(8 + rand(s) * 44),
    r, scale, life,
    delay: opts.delay || 0,
    age: 0,
    wob: rand(s) * Math.PI * 2,
    tint: rand(s),
    trail: [],
    launched: false
  })
}

function showCallout(s, text, dur = 2.0) {
  s.callout = { text, timer: dur, max: dur }
}

function isBusy(s) {
  return Boolean(s.thinking)
}

function onInput(s, now, lane) {
  s.seen = now
  s.jaw = Math.min(1, s.jaw + 0.12)
  if (lane && s.fireballs.length < 26 && rand(s) < 0.5) {
    spawnFireball(s, lane, { scale: 0.72 + rand(s) * 0.35 })
  }
  if (lane) spawnSparks(s, lane, 5)
}

function spawnSparks(s, lane, count, x, y) {
  if (!lane || s.sparks.length > 220) return
  const sx = x != null ? x : lane.left + rand(s) * lane.width
  const sy = y != null ? y : lane.waterY - 2
  for (let i = 0; i < count; i++) {
    s.sparks.push({
      x: sx, y: sy,
      vx: (rand(s) - 0.5) * 34,
      vy: -(14 + rand(s) * 38),
      r: 0.7 + rand(s) * 1.1,
      age: 0, life: 0.7 + rand(s) * 0.9
    })
  }
}

function onPointer(s, lane, x, y, now) {
  if (!lane) return
  s.seen = now
  s.pointer = { x, y, t: now }
}

function action1(s, lane) {
  s.seen = (typeof performance !== 'undefined' ? performance.now() : 0)
  s.flash = 1
  if (!lane) return
  showCallout(s, s.calloutText || 'ບັ້ງໄຟພະຍານາກ!', 4.5)
  const w = lane.width
  const spots = [
    [0.14, -38, 1.05, 0], [0.31, -78, 0.88, 0.22], [0.47, -26, 1.2, 0.08],
    [0.62, -64, 0.95, 0.35], [0.79, -44, 1.12, 0.16], [0.87, -95, 0.78, 0.5],
    [0.38, -18, 0.82, 0.55], [0.71, -22, 0.9, 0.65]
  ]
  for (const [fx, yOff, sc, delay] of spots) {
    const x = lane.left + w * (fx + (rand(s) - 0.5) * 0.06)
    spawnFireball(s, lane, {
      x, fromAir: yOff > -60, scale: sc, delay: delay * 0.9,
      vy: -(26 + rand(s) * 30), vyT: -(10 + rand(s) * 24)
    })
    const fb = s.fireballs[s.fireballs.length - 1]
    fb.y = clamp(lane.waterY + yOff * 0.65 - rand(s) * 12, lane.top + fb.r * 5.2, lane.waterY - 3)
    fb.life = 3.4 + rand(s) * 1.2
  }
}

function action2(s, lane) {
  // Ok Phansa Mekong fireball surge: glowing orbs streaming up across the river.
  if (!lane) return
  s.flash = 1
  for (let i = 0; i < 18; i++) {
    const u = 0.04 + 0.92 * (i / 17)
    spawnFireball(s, lane, {
      x: lane.left + lane.width * u + (rand(s) - 0.5) * 12,
      delay: (i % 6) * 0.09 + Math.floor(i / 6) * 0.22,
      scale: 0.85 + rand(s) * 0.65,
      vy: -40 - rand(s) * 30,
      vyT: -16 - rand(s) * 14
    })
  }
  showCallout(s, s.mod.action2.callout, 2.2)
}

function step(s, dt, lane) {
  s.t += dt
  s.jaw = Math.max(0.18, s.jaw - dt * 0.7)
  s.flash = Math.max(0, s.flash - dt * 1.3)
  if (s.callout.timer > 0) s.callout.timer = Math.max(0, s.callout.timer - dt)
  if (!lane) return

  // Ambient river fireballs: calm rhythm at rest, richer while the agent is working.
  const rate = isBusy(s) ? 3.4 : 1.15
  s.fireAcc -= dt * rate
  if (s.fireAcc <= 0) {
    s.fireAcc = 0.9 + rand(s) * 0.7
    const fromAir = rand(s) < 0.55
    spawnFireball(s, lane, { fromAir, scale: isBusy(s) ? 0.75 + rand(s) * 0.6 : 0.7 + rand(s) * 0.5 })
  }
  if (isBusy(s)) {
    s.burstTimer -= dt
    if (s.burstTimer <= 0) {
      s.burstTimer = 4.2 + rand(s) * 2.0
      for (let i = 0; i < 4; i++) {
        spawnFireball(s, lane, { delay: i * 0.14, x: lane.left + lane.width * (0.12 + i * 0.2), scale: 1.1, vx: 16, vy: -62 })
      }
      s.flash = Math.min(1, s.flash + 0.5)
    }
  }

  for (let i = s.fireballs.length - 1; i >= 0; i--) {
    const fb = s.fireballs[i]
    fb.age += dt
    const ea = fb.age - fb.delay
    if (ea >= fb.life) { s.fireballs.splice(i, 1); continue }
    if (ea < 0) continue
    if (!fb.launched) {
      fb.launched = true
      spawnDroplets(s, lane, fb.x, 6, 0.8 + fb.scale * 0.35)
    }
    fb.trail.push({ x: fb.x, y: fb.y })
    if (fb.trail.length > 7) fb.trail.shift()
    fb.vy += (fb.vyT - fb.vy) * dt * 1.1
    fb.x += (fb.vx + Math.sin(s.t * 2.1 + fb.wob) * 6) * dt
    fb.y += fb.vy * dt
    if (s.pointer.t) {
      const dx = fb.x - s.pointer.x, dy = fb.y - s.pointer.y
      const d2 = dx * dx + dy * dy
      if (d2 < 1600 && d2 > 1) { fb.x += dx * dt * 0.6; fb.y += dy * dt * 0.6 }
    }
    if (rand(s) < dt * 14) spawnSparks(s, lane, 1, fb.x, fb.y + fb.r * 0.4)
    if (rand(s) < dt * 2.2 && s.smoke.length < 40) {
      s.smoke.push({ x: fb.x, y: fb.y - fb.r, r: fb.r * 0.9, age: 0, life: 1.4 + rand(s) * 0.8, drift: (rand(s) - 0.5) * 12 })
    }
  }

  for (let i = s.sparks.length - 1; i >= 0; i--) {
    const p = s.sparks[i]
    p.age += dt
    if (p.age >= p.life) { s.sparks.splice(i, 1); continue }
    p.vx *= (1 - dt * 0.8)
    p.vy -= dt * 6
    p.x += p.vx * dt
    p.y += p.vy * dt
  }
  for (let i = s.droplets.length - 1; i >= 0; i--) {
    const p = s.droplets[i]
    p.age += dt
    p.vy += 110 * dt
    p.x += p.vx * dt
    p.y += p.vy * dt
    if (p.age >= p.life || p.y >= lane.waterY) s.droplets.splice(i, 1)
  }
  for (let i = s.ripples.length - 1; i >= 0; i--) {
    const r = s.ripples[i]
    r.age += dt
    r.r += r.vr * dt
    r.vr *= (1 - dt * 1.6)
    if (r.age >= r.life) s.ripples.splice(i, 1)
  }
  for (let i = s.smoke.length - 1; i >= 0; i--) {
    const p = s.smoke[i]
    p.age += dt
    p.r += dt * 7
    p.x += (p.drift) * dt
    p.y -= dt * 12
    if (p.age >= p.life) s.smoke.splice(i, 1)
  }
}

/* ── Painter ─────────────────────────────────────────────────────────── */

function drawFireball(ctx, x, y, r, alpha, t, seed, dark = true) {
  const fl = 0.9 + 0.1 * Math.sin(t * 15 + seed * 5) + 0.05 * Math.sin(t * 27 + seed * 11)
  const R = r * fl * 1.25
  ctx.save()
  // Wide soft atmospheric bloom (additive light works on both dark and mid backgrounds).
  ctx.globalCompositeOperation = 'lighter'
  const g1 = ctx.createRadialGradient(x, y, 0, x, y, R * 5.2)
  g1.addColorStop(0, `rgba(255, 148, 40, ${(0.36 * alpha).toFixed(3)})`)
  g1.addColorStop(0.4, `rgba(255, 92, 20, ${(0.16 * alpha).toFixed(3)})`)
  g1.addColorStop(1, 'rgba(255, 70, 12, 0)')
  ctx.fillStyle = g1
  ctx.beginPath(); ctx.arc(x, y, R * 5.2, 0, Math.PI * 2); ctx.fill()

  // Molten glowing sphere body (no hard rim, gradient fades to zero at edge).
  if (!dark) ctx.globalCompositeOperation = 'source-over'
  const midR = R * 2.3
  const g2 = ctx.createRadialGradient(x, y, 0, x, y, midR)
  if (dark) {
    g2.addColorStop(0, `rgba(255, 252, 228, ${(0.98 * alpha).toFixed(3)})`)
    g2.addColorStop(0.22, `rgba(255, 228, 130, ${(0.95 * alpha).toFixed(3)})`)
    g2.addColorStop(0.42, `rgba(255, 164, 48, ${(0.85 * alpha).toFixed(3)})`)
    g2.addColorStop(0.68, `rgba(255, 92, 20, ${(0.42 * alpha).toFixed(3)})`)
    g2.addColorStop(1, 'rgba(255, 70, 12, 0)')
  } else {
    g2.addColorStop(0, `rgba(255, 236, 168, ${(0.95 * alpha).toFixed(3)})`)
    g2.addColorStop(0.2, `rgba(255, 186, 52, ${(0.95 * alpha).toFixed(3)})`)
    g2.addColorStop(0.42, `rgba(246, 108, 18, ${(0.88 * alpha).toFixed(3)})`)
    g2.addColorStop(0.72, `rgba(224, 64, 12, ${(0.38 * alpha).toFixed(3)})`)
    g2.addColorStop(1, 'rgba(210, 48, 10, 0)')
  }
  ctx.fillStyle = g2
  ctx.beginPath(); ctx.arc(x, y, midR, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
}

function ensureFxLayer(s, LW, LH) {
  try {
    let cv = null
    if (typeof OffscreenCanvas !== 'undefined') cv = new OffscreenCanvas(LW, LH)
    else if (typeof document !== 'undefined' && document.createElement) cv = document.createElement('canvas')
    if (!cv || !cv.getContext) return null
    cv.width = LW; cv.height = LH
    const fc = cv.getContext('2d')
    if (!fc) return null
    s._fxc2d = fc
    return cv
  } catch (e) { return null }
}

function paint(ctx, s, lane, w, h) {
  if (!lane) return
  const lw = lane.width, lh = lane.composerTop - lane.top
  const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) ? Math.min(2, window.devicePixelRatio) : 1
  const LW = Math.max(2, Math.round(lw * dpr)), LH = Math.max(2, Math.round(lh * dpr))

  let layer = s._fxLayer
  if (!layer || layer.width !== LW || layer.height !== LH || !s._fxc2d) {
    layer = ensureFxLayer(s, LW, LH)
    s._fxLayer = layer
  }
  const useLayer = Boolean(layer && s._fxc2d)
  const fc = useLayer ? s._fxc2d : ctx

  fc.save()
  if (useLayer) {
    fc.globalCompositeOperation = 'source-over'
    fc.globalAlpha = 1
    fc.setTransform(1, 0, 0, 1, 0, 0)
    fc.clearRect(0, 0, LW, LH)
    fc.setTransform(dpr, 0, 0, dpr, 0, 0)
    fc.translate(-lane.left, -lane.top)
  }
  fc.beginPath()
  fc.rect(lane.left, lane.top, lw, lh)
  fc.clip()

  const ink = s.ink
  const dark = s.dark
  const wy = lane.waterY
  const bandBot = lane.composerTop
  const activeOrbs = []
  for (const fb of s.fireballs) {
    const ea = fb.age - fb.delay
    if (ea < 0) continue
    const env = clamp(ea * 3.5, 0, 1) * clamp((fb.life - ea) / 1.1, 0, 1)
    const ceil = smoothstep(lane.top, lane.top + fb.r * 4.5, fb.y)
    const a = env * ceil
    if (a > 0.02) activeOrbs.push({ fb, a })
  }

  // 1. Warm river firelight aura (drawn into the layer; feather mask removes all edges).
  const glowAlpha = (dark ? 0.2 : 0.15) + s.flash * 0.2 + (isBusy(s) ? 0.06 : 0)
  const auraR = Math.max(50, lane.h * 1.6)
  const cxm = lane.left + lane.width * 0.5
  const aura = fc.createRadialGradient(cxm, wy, 4, cxm, wy, auraR)
  aura.addColorStop(0, ink.waterGlow.replace('ALPHA', glowAlpha.toFixed(3)))
  aura.addColorStop(0.5, ink.waterGlow.replace('ALPHA', (glowAlpha * 0.4).toFixed(3)))
  aura.addColorStop(1, ink.waterGlow.replace('ALPHA', '0'))
  fc.save()
  fc.globalCompositeOperation = 'lighter'
  fc.fillStyle = aura
  fc.fillRect(lane.left, lane.top, lw, lh)
  fc.restore()

  // 2. Smoke wisps.
  fc.save()
  for (const p of s.smoke) {
    const a = Math.sin(Math.PI * clamp(p.age / p.life, 0, 1)) * (dark ? 0.09 : 0.06)
    if (a <= 0.005) continue
    const sg = fc.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r)
    sg.addColorStop(0, `rgba(58, 38, 32, ${a.toFixed(3)})`)
    sg.addColorStop(1, 'rgba(58, 38, 32, 0)')
    fc.fillStyle = sg
    fc.beginPath(); fc.arc(p.x, p.y, p.r, 0, Math.PI * 2); fc.fill()
  }
  fc.restore()

  // 3. Fireballs & tapering comet trails (additive light).
  fc.save()
  fc.globalCompositeOperation = 'lighter'
  for (const { fb, a } of activeOrbs) {
    for (let i = 0; i < fb.trail.length; i++) {
      const tp = fb.trail[i]
      const frac = (i + 1) / fb.trail.length
      const tr = fb.r * (0.35 + frac * 1.05)
      const tg = fc.createRadialGradient(tp.x, tp.y, 0, tp.x, tp.y, tr * 1.5)
      tg.addColorStop(0, `rgba(255, 168, 54, ${(0.24 * frac * a).toFixed(3)})`)
      tg.addColorStop(0.5, `rgba(255, 92, 18, ${(0.12 * frac * a).toFixed(3)})`)
      tg.addColorStop(1, 'rgba(230, 50, 10, 0)')
      fc.fillStyle = tg
      fc.beginPath(); fc.ellipse(tp.x, tp.y, tr * 0.85, tr * 1.4, 0, 0, Math.PI * 2); fc.fill()
    }
    drawFireball(fc, fb.x, fb.y, fb.r, a, s.t, fb.wob, dark)
  }

  // 4. Sparks.
  for (const p of s.sparks) {
    const a = clamp(1 - p.age / p.life, 0, 1)
    const tw = 0.65 + 0.35 * Math.sin(s.t * 24 + p.x)
    fc.fillStyle = `rgba(255, ${Math.round(140 + 90 * a)}, 52, ${(a * tw * 0.8).toFixed(3)})`
    fc.beginPath(); fc.arc(p.x, p.y, p.r, 0, Math.PI * 2); fc.fill()
  }

  // 5. Shimmering water reflections.
  fc.save()
  if (!dark) fc.globalCompositeOperation = 'source-over'
  const waterDepth = Math.max(4, (wy + 14) - wy)
  for (const { fb, a } of activeOrbs) {
    if (fb.y > wy + 6) continue
    const dist = Math.max(0, wy - fb.y)
    const refScale = clamp(1 - dist / (lane.h * 1.6), 0.25, 1)
    for (let r = 0; r < 5; r++) {
      const f = r / 5
      const ry = wy + 1.2 + f * waterDepth * 0.8
      const wobble = Math.sin(s.t * 8 + r * 2.1 + fb.wob) * (1.5 + f * 4)
      const ww = Math.max(3, fb.r * (2.4 - f * 1.2) * (0.75 + 0.25 * Math.sin(s.t * 11 + r * 3)))
      const ha = a * refScale * (1 - f) * (1 - f) * 0.32
      if (ha < 0.01) continue
      const hg = fc.createRadialGradient(fb.x + wobble, ry, 0, fb.x + wobble, ry, ww)
      hg.addColorStop(0, `rgba(255, 178, 74, ${ha.toFixed(3)})`)
      hg.addColorStop(1, 'rgba(255, 90, 20, 0)')
      fc.fillStyle = hg
      fc.beginPath(); fc.ellipse(fb.x + wobble, ry, ww, 1.3, 0, 0, Math.PI * 2); fc.fill()
    }
  }
  fc.restore()

  // 6. Launch droplets.
  fc.save()
  fc.fillStyle = dark ? 'rgba(255, 212, 140, 0.55)' : 'rgba(255, 236, 196, 0.7)'
  for (const d of s.droplets) {
    if (d.y > wy) continue
    fc.globalAlpha = clamp(1 - d.age / d.life, 0, 1)
    fc.beginPath(); fc.arc(d.x, d.y, d.r, 0, Math.PI * 2); fc.fill()
  }
  fc.restore()

  // 7. Callout badge (drawn on main context below the feather band if layer used).
  if (useLayer) {
    // Soft edge feather mask on the offscreen layer -> zero rectangle seams on any side.
    fc.save()
    fc.setTransform(1, 0, 0, 1, 0, 0)
    fc.globalCompositeOperation = 'destination-in'
    fc.globalAlpha = 1
    const topFadePx = Math.min(LH * 0.38, 34 * dpr)
    const botFadePx = Math.min(LH * 0.35, 22 * dpr)
    const vg = fc.createLinearGradient(0, 0, 0, LH)
    vg.addColorStop(0, 'rgba(0,0,0,0)')
    vg.addColorStop(topFadePx / LH, 'rgba(0,0,0,1)')
    vg.addColorStop((LH - botFadePx) / LH, 'rgba(0,0,0,1)')
    vg.addColorStop(1, 'rgba(0,0,0,0)')
    fc.fillStyle = vg
    fc.fillRect(0, 0, LW, LH)
    const sidePx = Math.min(LW * 0.12, 60 * dpr)
    const hg2 = fc.createLinearGradient(0, 0, LW, 0)
    hg2.addColorStop(0, 'rgba(0,0,0,0)')
    hg2.addColorStop(sidePx / LW, 'rgba(0,0,0,1)')
    hg2.addColorStop(1 - sidePx / LW, 'rgba(0,0,0,1)')
    hg2.addColorStop(1, 'rgba(0,0,0,0)')
    fc.fillStyle = hg2
    fc.fillRect(0, 0, LW, LH)
    fc.restore()
  }

  fc.restore()

  if (useLayer) {
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(layer, 0, 0, LW, LH, lane.left * dpr, lane.top * dpr, LW, LH)
    ctx.restore()
  }

  if (s.callout.timer > 0 && s.callout.text) {
    const frac = s.callout.timer / s.callout.max
    const a = Math.min(1, frac * 2.4) * 0.92
    ctx.save()
    ctx.globalAlpha = a
    ctx.font = `600 13px ${FONT}`
    const tw = ctx.measureText(s.callout.text).width
    const bx = lane.left + 18, by = lane.top + 30, bw = tw + 22, bh = 26
    ctx.fillStyle = 'rgba(24, 14, 18, 0.72)'
    ctx.beginPath()
    if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 13)
    else ctx.rect(bx, by, bw, bh)
    ctx.fill()
    ctx.strokeStyle = 'rgba(255, 196, 96, 0.4)'
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.fillStyle = '#ffe2a8'
    ctx.textBaseline = 'middle'
    ctx.fillText(s.callout.text, bx + 11, by + bh * 0.5 + 0.5)
    ctx.restore()
  }
}
