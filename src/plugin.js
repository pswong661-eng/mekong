// Mekong Naga: Laos temple sunset and Mekong dawn fireball looks on one engine.
// Themes style the app through THEMES_AREA (CSS only). The animated river is a
// single CHAT_OVERLAY_AREA canvas that reads busy state, composer geometry and
// activity from the SDK. The plugin never queries or observes app DOM.
import {
  CHAT_OVERLAY_AREA, PALETTE_AREA, THEMES_AREA,
  atom, requestTheme, useChatOverlay, useTheme, useValue
} from '@hermes/plugin-sdk'
import { useEffect, useRef } from 'react'
import { jsx } from 'react/jsx-runtime'

const PLUGIN = 'mekong-naga'
const $animate = atom(true)
const $props = atom(true)
const $activeTheme = atom('')
// Palette actions for the overlays: { theme, action, n }.
const $command = atom(null)

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

function Lane() {
  const { themeName, resolvedMode } = useTheme()
  const mod = themeFor(themeName)
  const animate = useValue($animate)
  const props = useValue($props)
  const overlay = useChatOverlay(mod && props ? CLEARANCE : 0)
  const canvasRef = useRef(null)
  const live = useRef({ overlay, animate, dark: resolvedMode === 'dark' })
  live.current = { overlay, animate, dark: resolvedMode === 'dark' }
  const wakeRef = useRef(() => {})

  useEffect(() => { $activeTheme.set(mod ? mod.id : '') }, [mod])

  useEffect(() => {
    if (!mod || !props) return undefined
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const g2d = canvas.getContext('2d')
    const s = createSim(mod, performance.now())
    let raf = 0
    let last = 0
    let lane = null

    const draw = () => {
      const { overlay: o, dark } = live.current
      const dpr = Math.min(2, devicePixelRatio || 1)
      const w = Math.max(1, Math.round(o.width * dpr))
      const h = Math.max(1, Math.round(o.height * dpr))
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
      s.dark = dark
      s.ink = dark ? mod.INK.dark : mod.INK.light
      lane = o.scrolledUp ? null : laneOf(o)
      g2d.setTransform(dpr, 0, 0, dpr, 0, 0)
      g2d.clearRect(0, 0, o.width, o.height)
      if (lane && !o.scrolledUp) paint(g2d, s, lane, o.width, o.height)
    }

    const shouldRun = now => {
      const { overlay: o, animate: on } = live.current
      if (!on || reducedMotion() || document.visibilityState === 'hidden' || o.scrolledUp) return false
      const quiet = (now - s.seen) / 1000
      return isBusy(s) || mod.CFG.lull <= 0 || quiet < (o.focused ? mod.CFG.lull : mod.CFG.lullAway)
    }

    const frame = now => {
      raf = 0
      const { overlay: o } = live.current
      s.thinking = Boolean(o.busy)
      s.landing = Boolean(o.landing)
      const minGap = 1000 / mod.CFG.fps
      if (now - last >= minGap - 1) {
        const dt = Math.min(0.1, last ? (now - last) / 1000 : minGap / 1000)
        last = now
        step(s, dt, lane)
        draw()
      }
      if (shouldRun(now)) raf = requestAnimationFrame(frame)
      else last = 0
    }

    const wake = () => {
      draw()
      if (!raf && shouldRun(performance.now())) raf = requestAnimationFrame(frame)
    }
    wakeRef.current = wake

    const off = live.current.overlay.onActivity(event => {
      const now = performance.now()
      if (event.type === 'input') onInput(s, now, lane)
      else if (event.type === 'pointer') onPointer(s, lane, event.x, event.y, now)
      else if (event.type === 'leave') { s.typingIdle = 99; s.pointer.t = 0 }
      wake()
    })

    const stopCommands = $command.listen(cmd => {
      if (!cmd || cmd.theme !== mod.id) return
      s.seen = performance.now()
      if (cmd.action === 'action1') {
        action1(s, lane)
        if (lane) {
          const m = mouthPos(s, lane)
          live.current.overlay.playTextEffect?.({ mode: 'ripple', x: m.x, y: m.y })
        }
      } else {
        action2(s, lane)
      }
      wake()
    })

    // Only the plugin's own lifecycle: pause while the window is hidden.
    const onVisibility = () => wake()
    document.addEventListener('visibilitychange', onVisibility)
    wake()

    return () => {
      if (raf) cancelAnimationFrame(raf)
      off()
      stopCommands()
      document.removeEventListener('visibilitychange', onVisibility)
      wakeRef.current = () => {}
    }
  }, [mod, props])

  // Busy, focus, landing, scroll, size or mode changed: repaint and maybe resume.
  useEffect(() => { wakeRef.current() },
    [overlay.busy, overlay.focused, overlay.landing, overlay.scrolledUp, overlay.width, overlay.height,
      overlay.composer?.left, overlay.composer?.top, overlay.composer?.width, animate, resolvedMode])

  if (!mod || !props) return null
  return jsx('canvas', {
    ref: canvasRef,
    'aria-hidden': true,
    style: { position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }
  })
}

function register(ctx) {
  $animate.set(ctx.storage.get('animate', true) !== false)
  $props.set(ctx.storage.get('props', true) !== false)
  let n = 0
  const fire = (theme, action) => {
    if ($activeTheme.get() !== theme) requestTheme(theme)
    $command.set({ theme, action, n: ++n })
  }

  for (const mod of THEME_MODULES) {
    ctx.register({
      id: `theme-${mod.id}`,
      area: THEMES_AREA,
      data: { ...mod.theme, customCSS: cssFor(mod, artFor(mod.id)) }
    })
    ctx.register({
      id: `use-${mod.id}`,
      area: PALETTE_AREA,
      data: {
        id: `${PLUGIN}.use.${mod.id}`,
        label: `Mekong Naga: Switch to ${mod.label}`,
        keywords: [...mod.keywords, 'theme', 'skin', 'laos', 'naga'],
        run() { requestTheme(mod.id) }
      }
    })
    for (const key of ['action1', 'action2']) {
      const action = mod[key]
      ctx.register({
        id: `${mod.id}-${action.id}`,
        area: PALETTE_AREA,
        data: { id: `${mod.id}.${action.id}`, label: action.label, keywords: action.keywords, run() { fire(mod.id, key) } }
      })
    }
  }

  ctx.register({
    id: 'animate',
    area: PALETTE_AREA,
    data: {
      id: `${PLUGIN}.animate`,
      label: 'Mekong Naga: Toggle animation',
      keywords: ['mekong', 'naga', 'animation', 'motion'],
      detail: () => ($animate.get() ? 'On' : 'Off'),
      detailVariant: 'state',
      run() { $animate.set(!$animate.get()); ctx.storage.set('animate', $animate.get()) }
    }
  })
  ctx.register({
    id: 'props',
    area: PALETTE_AREA,
    data: {
      id: `${PLUGIN}.props`,
      label: 'Mekong Naga: Toggle Naga & river lane',
      keywords: ['mekong', 'naga', 'river', 'props'],
      detail: () => ($props.get() ? 'On' : 'Off'),
      detailVariant: 'state',
      run() { $props.set(!$props.get()); ctx.storage.set('props', $props.get()) }
    }
  })
  ctx.register({ id: 'lane', area: CHAT_OVERLAY_AREA, render: () => jsx(Lane, {}) })
}

export default { id: PLUGIN, name: 'Mekong Naga', register }
