---
name: Devias
description: Business first, code second. A frank diagnostic of the client's operation, set in navy and signal green.
colors:
  navy: "#00006c"
  signal-green: "#00c800"
  favicon-green: "#00d000"
  pale-green: "#cafcca"
  white: "#ffffff"
  black: "#000000"
  gray-50: "#fafafa"
  lavender-paper: "#faf9fe"
  lavender-hairline: "#e5e5f2"
  grid-line: "#e2e2ec"
  lavender-200: "#c6c6d9"
  lavender-ink: "#68688a"
  gray-500: "#8b8b98"
  nav-gray: "#606060"
  muted-gray: "#666666"
  gray-700: "#444444"
  body-graphite: "#333333"
  alarm-red: "#dd3636"
  warning-amber: "#edc14f"
  spreadsheet-yellow: "#f6e0a7"
  error-on-dark: "#ff8a8a"
  fluid-abyss: "#00010a"
  fluid-electric: "#1a35ff"
typography:
  display-xl:
    fontFamily: "Univia Pro, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "64px"
    fontWeight: 900
    lineHeight: 1
    letterSpacing: "0"
  display-lg:
    fontFamily: "Univia Pro, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "40px"
    fontWeight: 900
    lineHeight: 1
    letterSpacing: "0"
  headline-md:
    fontFamily: "Roboto, -apple-system, BlinkMacSystemFont, Segoe UI, Helvetica Neue, Arial, sans-serif"
    fontSize: "32px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0"
  headline-sm:
    fontFamily: "Roboto, -apple-system, BlinkMacSystemFont, Segoe UI, Helvetica Neue, Arial, sans-serif"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0"
  body-lg:
    fontFamily: "Roboto, -apple-system, BlinkMacSystemFont, Segoe UI, Helvetica Neue, Arial, sans-serif"
    fontSize: "24px"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "0"
  body-md:
    fontFamily: "Roboto, -apple-system, BlinkMacSystemFont, Segoe UI, Helvetica Neue, Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0"
  body-sm:
    fontFamily: "Roboto, -apple-system, BlinkMacSystemFont, Segoe UI, Helvetica Neue, Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "0"
  label-mono:
    fontFamily: "Roboto Mono, ui-monospace, SF Mono, Menlo, Consolas, monospace"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0"
  eyebrow:
    fontFamily: "Roboto Mono, ui-monospace, SF Mono, Menlo, Consolas, monospace"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "1px"
rounded:
  sm: "4px"
  md: "8px"
  pill: "66px"
  circle: "50%"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "10px"
  "4": "16px"
  "5": "24px"
  "6": "32px"
  "7": "48px"
  "8": "96px"
components:
  button-primary-pill:
    backgroundColor: "{colors.signal-green}"
    textColor: "{colors.navy}"
    rounded: "{rounded.pill}"
    padding: "16px 24px"
  button-primary-pill-hover:
    backgroundColor: "{colors.white}"
    textColor: "{colors.navy}"
  button-primary-block:
    backgroundColor: "{colors.signal-green}"
    textColor: "{colors.navy}"
    rounded: "{rounded.md}"
    padding: "24px"
  cta-tile-green:
    backgroundColor: "{colors.signal-green}"
    textColor: "{colors.navy}"
    rounded: "{rounded.md}"
    padding: "24px"
    height: "154px"
  cta-tile-navy:
    backgroundColor: "{colors.navy}"
    textColor: "{colors.white}"
    rounded: "{rounded.md}"
    padding: "24px"
    height: "154px"
  chip-on-dark:
    backgroundColor: "transparent"
    textColor: "{colors.white}"
    typography: "{typography.label-mono}"
    rounded: "{rounded.sm}"
    padding: "12px 10px"
  decision-go:
    backgroundColor: "{colors.signal-green}"
    textColor: "{colors.navy}"
    typography: "{typography.label-mono}"
    rounded: "{rounded.sm}"
    padding: "12px"
  decision-no-go:
    backgroundColor: "transparent"
    textColor: "{colors.white}"
    typography: "{typography.label-mono}"
    rounded: "{rounded.sm}"
    padding: "12px"
  input-on-dark:
    backgroundColor: "rgba(250,249,254,0.15)"
    textColor: "{colors.white}"
    typography: "{typography.body-md}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "44px"
  card-light:
    backgroundColor: "{colors.white}"
    textColor: "{colors.navy}"
    rounded: "{rounded.md}"
    padding: "24px"
  card-dark:
    backgroundColor: "{colors.navy}"
    textColor: "{colors.white}"
    rounded: "{rounded.md}"
    padding: "24px"
  lang-switch-active:
    backgroundColor: "{colors.navy}"
    textColor: "{colors.white}"
    typography: "{typography.label-mono}"
    rounded: "{rounded.sm}"
    padding: "4px 12px"
---

# Design System: Devias

## Overview

**Creative North Star: "El Diagnóstico Franco"**

Devias looks like a frank technical report delivered by people who have already seen your operation. Headlines name the problem in uppercase Univia, set as a two-line hit: the first line in heavy white or navy, the second in light signal green. Mono labels mark state the way a checklist does: `[x] GO`, `[ ] NO-GO`, `[ Entregables ]`. Content comes before ornament. Every decorative layer (dithered photographs, the error windows, the Excel that turns into a system) works as evidence of the diagnosis, not as atmosphere.

The palette is two flat brand colors on white: navy for depth and authority, signal green for the decision. Pages alternate between full-bleed navy bands and white bands. Density is moderate, with generous vertical rhythm (64–96px between sections) and compact, solid blocks inside each section. The system is flat. Depth comes from color planes, 1px inset hairlines and dithered imagery, never from drop shadows.

The system has two implementations of equal standing. The home and the case-study pages use Tailwind 4 (`src/styles/global.css` and utilities in `src/components`). The Go/No-Go landing uses plain CSS on tokens (`src/styles/go-no-go/tokens.css` and `styles.css`). They share palette, type families and form language. Where they differ, this document names both.

**Key Characteristics:**
- Two flat brand colors: navy `#00006c` and signal green `#00c800`, on white.
- Uppercase Univia display headlines split into a heavy line and a light green line.
- Roboto Mono labels and brackets as state markers (`[x]`, `[ ]`, `[ Section ]`).
- Dithered photography and canvases as the signature texture.
- Flat surfaces; hairlines are inset `box-shadow`, never elevation.
- Solid CTA blocks with an arrow in the corner, read as a decision already made.

## Colors

The palette is two saturated brand colors over a quiet white and lavender-gray neutral ground, plus a small diagnostic set (red, amber, spreadsheet yellow) that appears only inside case-study visuals.

### Primary
- **Logo Navy** (`navy`): the brand's anchor. It fills hero and footer bands, dark cards, the secondary CTA tile and the active language toggle. It also colors headings on white (17.3:1) and text on green CTAs (7.6:1). Tailwind exposes it as `--color-primary`; tokens.css as `--navy`, `--surface-inverse`, `--text-heading` and `--cta-text`.

### Secondary
- **Signal Green** (`signal-green`): the decision color. It fills the primary CTA (with navy text), the soft second line of display titles on navy, stats, the `[x] GO` tag, nav underline bars, the hand-drawn underline and the global focus ring. Tailwind: `--color-secondary`; tokens.css: `--green`, `--accent`, `--cta-bg`.
- **Favicon Green** (`favicon-green`): only the square in the iso mark and the favicon. Use Signal Green everywhere else.
- **Pale Green** (`pale-green`): part of the brand palette but unused so far.

### Tertiary (diagnostic set, case-study visuals only)
- **Alarm Red** (`alarm-red`): `#REF!` / `#N/A` cells, error badges and the red traffic-light dot in the Excel-to-system, Bucked Up and Reef Check visuals.
- **Warning Amber** (`warning-amber`): the middle traffic-light dot.
- **Spreadsheet Yellow** (`spreadsheet-yellow`): highlighted "messy" cells in the fake Excel.
- **Error on Dark** (`error-on-dark`): form validation borders and messages on navy (Go/No-Go).
- **Fluid Abyss / Fluid Electric** (`fluid-abyss`, `fluid-electric`): the dark and bright ends of the FluidCanvas WebGL effect. They are a canvas gradient, not UI colors.

### Neutral
- **White** (`white`): page and light-card surface; text on navy.
- **Lavender Paper** (`lavender-paper`): table header cells. At 15% opacity it becomes the dark input fill.
- **Lavender Hairline** (`lavender-hairline`): 1–2px borders on light surfaces (Tailwind `--color-outline`). At 25% opacity it is the hairline on navy.
- **Grid Line** (`grid-line`): the lines of GridBackground.
- **Lavender Ink** (`lavender-ink`): quiet icons and the muted eyebrow (5.3:1 on white).
- **Body Graphite** (`body-graphite`): body copy on white (12.6:1).
- **Muted Gray** (`muted-gray`) / **Nav Gray** (`nav-gray`): secondary text and the inactive language toggle (5.7:1); the home uses `#606060` for nav links.
- **Black**, `gray-50`, `lavender-200`, `gray-500`, `gray-700`: in the palette, rarely or never used. `gray-500` is 3.4:1 on white, so use it only for large text or non-text marks.

### Named Rules
**The Green-on-Navy Rule.** Signal green as text lives on navy, never on white (2.3:1 fails). On white, green appears only as a fill (CTA, underline bar, dot) with navy text on it.

**The Two-Ink Rule.** Each screen is built from navy and green on white. Red, amber and yellow belong to the diagnosis visuals that depict chaos; they never become UI chrome.

## Typography

**Display Font:** Univia Pro (Ultra 900 and Regular 400), with a system sans fallback
**Body Font:** Roboto (variable, 400–700), with a system sans fallback
**Label/Mono Font:** Roboto Mono (variable), with ui-monospace fallback

**Character:** Univia's wide, geometric uppercase gives the headlines a confident slogan voice. Roboto keeps the argument legible. Roboto Mono turns labels, chips and step numbers into instrument readings.

All fonts are self-hosted. The home loads them through Astro's font API (`--univia-pro-regular`, `--univia-pro-ultra`, `--roboto`, `--roboto-mono` → Tailwind `font-univia-*`, `font-roboto*`). Go/No-Go loads woff2 subsets as "GNG Univia Pro", "GNG Roboto" and "GNG Roboto Mono".

### Hierarchy
- **Display XL** (900, 64px, line-height 1, uppercase): hero and closing slogans on desktop. On mobile it drops to 40px (home) or a fluid `min(44px, (100vw − 48px) / 7.4)` (Go/No-Go hero).
- **Display LG** (900, 40px, 1, uppercase): section slogans on mobile, project names, case titles.
- **Headline MD** (700, 32px, 1): Roboto section headings. Go/No-Go uses 30px / 1.1 in its split titles.
- **Headline SM** (700, 24px, 1): sub-headings and card titles.
- **Body LG** (400, 24px, 1.4): hero leads and large statements; CTA tile labels at 20–24px.
- **Body MD** (400, 16px, 1.5): running copy and input text.
- **Body SM** (400, 14px, 1.4): helper text, panel lists and pill buttons (600).
- **Label Mono** (600, 12px, 1.4) / **Eyebrow** (600, 13px, 1px tracking, uppercase): bracketed eyebrows, chips, language toggle, decision tags, step numbers.

### Named Rules
**The Split Headline Rule.** Major headlines are two voices. The first line carries the weight (Univia 900 or Roboto 700, white on navy or navy on white). The second line answers it lighter (Univia 400 or Roboto 400, in signal green on navy). Examples: "BUSINESS FIRST / CODE SECOND" and "Antes de invertir en desarrollo, / decidí con claridad."

**The Bracket Rule.** Mono labels speak in brackets and checkboxes: `[ Cómo funciona ]`, `[x] GO`, `[ ] NO-GO`, `S1 · Inmersión`. They are state markers, not decoration. Don't use them for running prose.

## Layout

The page is a sequence of full-bleed bands that alternate between white and navy. On the home and case-study pages, the white `main` has rounded bottom corners (8px) and sits on top of the dithered footer, so the footer appears to come out from under the content.

- **Containers:** home content uses `max-w-6xl` (1152px), with the header at 1060px. Go/No-Go uses a 1200px container with 24px side padding. Mobile gutters are tight (10–20px on the home, 24px on Go/No-Go).
- **Spacing scale:** 4, 8, 10, 16, 24, 32, 48, 96px. Sections breathe at 64px (Go/No-Go) and up to 96px; blocks inside a section are packed at 8–24px.
- **Breakpoints:** 768px (tablet/desktop switch: nav appears, grids go multi-column) and 1024px (Go/No-Go's expanding week panels, only with `hover: hover` and a fine pointer).
- **Hero grid:** a large dithered image tile next to two stacked CTA tiles (`1fr 205px` on desktop); on mobile the image tile is square and the two CTAs sit side by side below it.
- **Motion:** state transitions run at 150ms ease; menus and panels at 300ms ease-out; expanding panels at 600–700ms `cubic-bezier(.16, 1, .3, 1)`. Cross-page View Transitions morph project cards into their case-study headers. Every animation is gated by `prefers-reduced-motion`.

## Elevation & Depth

Devias is flat. No surface casts a drop shadow. Depth comes from three sources: solid color planes (navy bands and cards over white), 1px inset hairlines drawn with `box-shadow: inset 0 0 0 1px` (lavender on white, 25% lavender on navy), and dithered imagery (hero, team photos, footer) or the FluidCanvas, which give texture without lift. The only overlay is the mobile menu backdrop: navy at 25% opacity.

### Named Rules
**The No-Lift Rule.** Nothing floats. When something must stand out, change its plane color (white → navy → green) or its hairline (lavender → navy or green on hover/focus). Never add a drop shadow.

## Shapes

The form language is soft rectangles. Gently rounded corners (8px) frame every tile, card, input and section block; 4px goes on small chips and tags. Two exceptions are fully round: pill buttons (66px) and icon buttons and status dots (50%). Borders are hairlines, never heavy strokes. The one exception is the 2px lavender border on project logo cards, which turns navy on hover. Hand-drawn elements (the wavy green underline under key phrases) are the only organic shapes, and they always sit under text.

## Components

### Buttons
Direct and solid: flat blocks of color with an arrow, no shadows, no gradients.
- **Shape:** pill (66px) for inline CTAs; gently rounded block (8px) for full-width and tile CTAs.
- **Primary:** signal green fill, navy text. Pill: 16px × 24px padding, Roboto 600 at 14px. Block: 24px padding, Roboto 400 at 22px, label and arrow spread apart.
- **Hover / Focus:** the green fill turns white (150ms). Focus shows a 2px signal green outline with a 3px offset, site-wide.
- **CTA tiles (home):** 154px-tall blocks (or full hero height on desktop) with an arrow at the top right and a two-line label at the bottom left. Green with navy text for the main action ("Quiero escalar sin fricción"); navy with white text for the secondary action ("Ver cómo trabajamos").
- **Secondary (home ScaleChart):** navy pill, white Roboto 600 at 14px, full-width on mobile.

### Chips
- **Style:** transparent on navy with a 25% lavender inset hairline, 4px radius. Roboto Mono 600 at 11px, uppercase, 0.5px tracking; the number is in green.
- **Decision tags:** `[x] GO` is solid green with navy text; `[ ] NO-GO` is outlined with white text. They are always shown as a pair.

### Cards / Containers
- **Corner Style:** gently rounded (8px).
- **Background:** white with a lavender hairline (step cards, project logo cards), or solid navy (dark cards, final week, case-study header).
- **Shadow Strategy:** none (see Elevation & Depth).
- **Border:** 1px lavender inset hairline; project cards use a 2px lavender border that turns navy on hover.
- **Internal Padding:** 24px standard; 32–48px for feature cards on desktop.

### Inputs / Fields
- **Style (on navy):** 44px tall, 8px radius, lavender-paper fill at 15%, 25% lavender inset hairline, white Roboto 16px text.
- **Focus:** the hairline turns signal green (150ms); no glow.
- **Error:** the hairline turns `error-on-dark`; the message appears below in Roboto Mono 14px.
- **Home contact form (ContactFields):** it has its own variant with a 10px radius, a real 1px border and 12px × 14px padding. On navy: 7% white fill, 14% white border, white Roboto Mono text. On white: `#f4f4fb` fill, lavender hairline border, `#12122e` Roboto text, navy labels. Its submit button is a full pill (999px) in green with navy text. These values differ from Go/No-Go's (8px, inset hairline); they are candidates to converge.

### Navigation
- **Desktop:** Roboto 16px links in nav gray. On hover or focus they turn navy (home: bold), and an 8px-tall green bar slides in underneath from the left.
- **Language toggle:** an outlined 8px-radius container with two mono 12px options. The active option is a navy fill with white text; each option has a 44px touch target.
- **Mobile:** a 32px circular menu button opens a white sheet that slides in from the left (300ms) over a 25% navy backdrop. Links are 36px Roboto, the active one navy with its green bar, and the sheet ends with the green CTA tile.

### Signature: Diagnostic Visuals
The case-study visuals (Excel to system, Bucked Up, Reef Check) and the ErrorWindows act out the diagnosis. A noisy spreadsheet with `#REF!` cells, red/amber/green traffic-light dots and mono file names (`processes_v7_FINAL(2).xlsx`) resolves into clean navy and white system modules. Chaos may use the diagnostic set. The resolution always lands in the two brand inks.

### Signature: Dither Texture
Hero, team and footer images are dithered: 1-bit-looking navy and blue photography, delivered as responsive WebP sets at 640, 960, 1280 and 1600px. Dither is how Devias brings in photography. Avoid clean stock photos.

## Do's and Don'ts

### Do:
- **Do** build each screen from navy `#00006c` and signal green `#00c800` on white, alternating navy and white bands.
- **Do** set major headlines as a split: a heavy first line, then a light green second line on navy.
- **Do** put signal green text only on navy grounds; on white, use green as a fill with navy text.
- **Do** draw hairlines as `box-shadow: inset 0 0 0 1px` in lavender `#e5e5f2` (25% on navy), and use 8px radius for cards, inputs and tiles.
- **Do** mark state with Roboto Mono brackets (`[x]`, `[ ]`, `[ Label ]`) and keep the 2px green focus ring with a 3px offset.
- **Do** gate every animation behind `prefers-reduced-motion`, and keep 44px touch targets.
- **Do** keep tokens in sync: a new color or size goes into both `global.css` `@theme` and `tokens.css`, or neither.

### Don't:
- **Don't** add drop shadows, gradients on UI chrome, or glassmorphism; the system is flat.
- **Don't** set signal green text on white (2.3:1).
- **Don't** use alarm red, warning amber or spreadsheet yellow outside the diagnostic visuals.
- **Don't** use 20% white (`text-on-dark-faint`) for text anyone must read; it is decorative only (1.6:1).
- **Don't** replace dithered imagery with clean stock photography.
- **Don't** hard-code new grays: reuse `#666666` / `#333333` / `#e5e5f2` and their tokens instead of one-off hexes.
