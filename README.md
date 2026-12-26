# Mekong Naga — Hermes Desktop Skins

> **Unofficial community skins — not from Nous Research.**
> These two skins are designed and created for **Hermes Agent (Hermes Desktop)** by an independent creator. They are **not official Hermes / Nous Research skins**, and are not affiliated with, endorsed by, or sponsored by Nous Research.

Two Laos-inspired looks built on one animated river engine:

- **`mekong-sunset` (Mekong Temple Sunset)** — golden-hour temple and stupa on the far bank, warm coral/plum sunset sky, shimmering Mekong water, and a jade-and-gold Phaya Naga with a flame crest and Lao lotus-bud crown.
- **`mekong-dawn` (Mekong Dawn Fireballs)** — indigo pre-dawn breaking into rose-gold sunrise over the Mekong, and a sapphire-and-gold Naga breathing glowing fireballs into the morning sky.

Each look ships full Dark and Light palettes, terminal palettes, and an embedded offline WebP backdrop (dark + light). On the empty landing screen the readability veil lifts so the painted temple artwork shows in full.

![Mekong Naga skins showcase](demos/mekong-skins-showcase.gif)

| Mekong Temple Sunset | Mekong Dawn Fireballs |
| --- | --- |
| ![Mekong Temple Sunset demo](demos/mekong-sunset-demo.gif) | ![Mekong Dawn Fireballs demo](demos/mekong-dawn-demo.gif) |

## Install

Requires Hermes Agent with Hermes Desktop (`requires_hermes: ">=1.0.4"`).

**From GitHub (recommended):**

```bash
hermes plugins install https://github.com/pswong661-eng/mekong.git --enable
```

Restart Hermes Desktop (or reload desktop plugins from the command palette), then switch skins with either command in chat:

```text
/skin mekong-sunset
/skin mekong-dawn
```

You can also switch from **Settings → Appearance** or the Command Palette (`Mekong Naga: Switch to …`).

**Local dev (hot-reload):**

```bash
python3 build.py
mkdir -p ~/.hermes/desktop-plugins/mekong-naga
cp desktop/plugin.js ~/.hermes/desktop-plugins/mekong-naga/plugin.js
```

## Live river lane

Above the message box (inside a reserved lane of `clearance = 100` CSS px, capped at 120), Phaya Naga swims through undulating serpentine humps on the Mekong with concentric ripples, golden water reflections, splashing droplets and drifting lotus **krathongs** (river lanterns).

### What drives it (plugin SDK only)

- **Typing (`onActivity` → `input`):** Naga rears higher, mouth heat builds, scale highlights shimmer, and keystrokes periodically release small fireballs with water ripples.
- **Pointer (`onActivity` → `pointer` / `leave`):** moving the pointer over the river makes water ripples; hovering near the Naga head makes it turn slightly toward the pointer and breathe a fireball with a short cooldown; moving the pointer above the river gently steers fireball drift.
- **Busy (`useChatOverlay().busy`):** Naga rears higher and continuously breathes fireballs while Hermes thinks. Fireballs rise buoyantly with comet trails and ember sparks and dissolve smoothly near the lane ceiling (never drawn over transcript text; lane pauses and hides when `scrolledUp`).
- **Palette commands:**
  - **Breathe fireball volley (`ບັ້ງໄຟພະຍານາກ`):** Naga rears and launches a nine-fireball fan volley with splashes, river light flash, callout and `playTextEffect` ripple.
  - **Release krathong & sky lanterns (`ບຸນອອກພັນສາ`):** releases glowing khom loi sky lanterns and river krathongs for Boun Ok Phansa.
  - Toggles for animation and for the river lane, plus per-look switch commands. Settings persist only via `ctx.storage`.

## What it does not touch

- **No DOM queries or observers:** no `querySelector`, `getElementById`, `MutationObserver`, `ResizeObserver`, `getBoundingClientRect`, or reads of app markup/attributes. All theme styling is static CSS in `THEMES_AREA`; the canvas is one `CHAT_OVERLAY_AREA` contribution.
- **No window/document input listeners:** interaction arrives solely through `onActivity` from the chat overlay. The only document listener is `visibilitychange` (to pause/resume rendering when the window is hidden; cleaned up on unmount).
- **No network, storage or tracking:** 100% offline, embedded base64 WebP backdrops, no `fetch`, WebSockets, cookies or `localStorage`. State storage is limited to `ctx.storage`.
- **Performance & accessibility discipline:** devicePixelRatio capped at 2, 30 fps cap, honors `prefers-reduced-motion` (one still frame, no animation loop), pauses when hidden or scrolled up, enters an idle lull, cancels rAF and unsubscribes on unmount.

## Build & test

The WebP backdrops in `art/` are embedded into `desktop/plugin.js` by `build.py` (committed bundle stays in sync with `src/`):

```bash
python3 build.py
python3 -m pytest tests -q
node qa/smoke.mjs
hermes plugins validate .
```

## License & disclaimer

MIT License — see [LICENSE](LICENSE).

Mekong Naga is an independent fan/community creation designed and built for Hermes Agent. It is not an official Nous Research product, theme, or plugin.
