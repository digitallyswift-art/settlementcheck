---
name: SettlementCheck
description: Quiet British editorial design system for SettlementCheck, pairing tabular statutory clarity on warm paper with high-contrast navy ink and WCAG AA terracotta coral action accents.
colors:
  navy-ink: "#0B1F3A"
  navy-ink-hover: "#1A2F4E"
  coral-brand: "#D9603B"
  coral-action: "#C24D29"
  coral-action-hover: "#A83E1E"
  coral-text: "#A64120"
  coral-on-dark: "#F08A68"
  paper: "#F7F4EE"
  paper-recessed: "#EFEAE0"
  card-surface: "#FFFFFF"
  hairline-rule: "#E2DCCE"
  rule-strong: "#C9C0AC"
  muted-slate: "#525D70"
  placeholder-slate: "#5E6A7D"
  body-ink: "#243247"
  amber-caution: "#B5802A"
  amber-tint: "#F4ECD7"
  crimson-alert: "#A8341F"
  crimson-tint: "#F4E1DC"
  info-steel: "#2F4F7A"
  info-tint: "#E2EAF3"
typography:
  display:
    fontFamily: "Source Serif 4, Georgia, serif"
    fontSize: "clamp(32px, 3.6vw, 48px)"
    fontWeight: 600
    lineHeight: 1.08
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Source Serif 4, Georgia, serif"
    fontSize: "clamp(26px, 2.8vw, 36px)"
    fontWeight: 600
    lineHeight: 1.14
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Source Serif 4, Georgia, serif"
    fontSize: "20px"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.012em"
  body:
    fontFamily: "Inter, -apple-system, Helvetica Neue, Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.58
  prose:
    fontFamily: "Inter, -apple-system, Helvetica Neue, Arial, sans-serif"
    fontSize: "17.5px"
    fontWeight: 400
    lineHeight: 1.68
  label:
    fontFamily: "Inter, -apple-system, Helvetica Neue, Arial, sans-serif"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0.08em"
  stat:
    fontFamily: "JetBrains Mono, ui-monospace, SF Mono, Menlo, monospace"
    fontSize: "34px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.02em"
rounded:
  xs: "4px"
  sm: "6px"
  btn: "8px"
  md: "10px"
  input: "12px"
  lg: "14px"
  pill: "999px"
spacing:
  gutter: "32px"
  section-sm: "64px"
  section: "96px"
  container: "1200px"
components:
  button-primary:
    backgroundColor: "{colors.navy-ink}"
    textColor: "{colors.card-surface}"
    typography: "{typography.body}"
    rounded: "{rounded.btn}"
    padding: "13px 20px"
  button-primary-hover:
    backgroundColor: "{colors.navy-ink-hover}"
    textColor: "{colors.card-surface}"
  button-accent:
    backgroundColor: "{colors.coral-action}"
    textColor: "{colors.card-surface}"
    typography: "{typography.body}"
    rounded: "{rounded.btn}"
    padding: "13px 20px"
  button-accent-hover:
    backgroundColor: "{colors.coral-action-hover}"
    textColor: "{colors.card-surface}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.navy-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.btn}"
    padding: "13px 20px"
  button-ghost-hover:
    backgroundColor: "{colors.paper-recessed}"
    textColor: "{colors.navy-ink}"
  input-field:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.navy-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "13px 14px"
  card-surface:
    backgroundColor: "{colors.card-surface}"
    textColor: "{colors.navy-ink}"
    rounded: "{rounded.input}"
    padding: "24px"
  pill-radio-active:
    backgroundColor: "{colors.navy-ink}"
    textColor: "{colors.card-surface}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "8px 16px"
---

# Design System: SettlementCheck

## Overview

**Creative North Star: "The Statutory Ledger"**

SettlementCheck adopts the restraint, legibility, and calm institutional confidence of British financial and consumer journalism. Employees arrive during stressful exits looking for clear arithmetic rather than sales noise, so every surface behaves like a well-typeset statutory ledger: warm off-white paper, deep navy ink, crisp hairline dividers, and tabular figures that align down every column.

Decorative visual chatter is deliberately stripped away. Static status rows replace pulsing telemetry dots, headings open sections directly without stacked uppercase eyebrows, and terracotta coral is stepped cleanly for WCAG AA contrast so primary calls to action stand out immediately without visual alarm.

**Key Characteristics:**
- Warm editorial paper ground (`#F7F4EE`) paired with crisp white working surfaces (`#FFFFFF`) and structural hairline borders (`#E2DCCE`).
- Tabular-numeral serif and monospace figures (`tabular-nums`) for salary, redundancy pay, notice pay, and tax splits.
- Semantic WCAG AA coral ramp separating the brand mark from high-contrast button fills, inline links, and dark-surface text.
- Flat hairline card hierarchy with purposeful physical feedback (`cubic-bezier(0.23, 1, 0.32, 1)` easing and subtle press scale) and full `prefers-reduced-motion` support.

## Colors

SettlementCheck pairs warm neutral paper and deep maritime ink with a single disciplined coral action family and muted statutory status tones.

### Primary
- **Deep Navy Ink** (`#0B1F3A`): Primary typography, authority headings, dark editorial headers/footers, active pill states, and primary calculation buttons (`navy-ink`, hovering to `#1A2F4E`).
- **Editorial Terracotta Action** (`#C24D29`): Primary conversion buttons (landing quick-starts, calculator submission, solicitor match actions) providing >4.5:1 contrast with white text (`coral-action`, hovering to `#A83E1E`).
- **Editorial Terracotta Text** (`#A64120`): Inline text links, subtle brand emphasis in headings/logo wordmarks, and status labels on light backgrounds (`coral-text`).
- **Warm Coral on Dark** (`#F08A68`): Accessible coral highlight colour reserved strictly for links and eyebrow details sitting on `#0B1F3A` navy surfaces (`coral-on-dark`).
- **Terracotta Brand Mark** (`#D9603B`): Brand SVG logo stroke, progress bar fill, and range slider thumb fill where large-element graphical contrast applies (`coral-brand`).

### Secondary
- **Steel Briefing Blue** (`#2F4F7A`) / **Steel Tint** (`#E2EAF3`): Neutral legal callout accents for protected disclosures, maternity, and discrimination statutory notes (`info-steel`, `info-tint`). Replaced legacy sage tokens across all guides and verdicts.
- **Warm Statutory Amber** (`#B5802A`) / **Amber Tint** (`#F4ECD7`): Caution verdict banners (offer below typical range or partial tax warnings) (`amber-caution`, `amber-tint`).
- **Alert Crimson** (`#A8341F`) / **Crimson Tint** (`#F4E1DC`): Urgent statutory shortfall states (offer below statutory minimum, taxable notice pay warnings, and form validation errors) (`crimson-alert`, `crimson-tint`).

### Neutral
- **Warm Editorial Paper** (`#F7F4EE`): Global page canvas (`paper`).
- **Recessed Paper** (`#EFEAE0`): Alternating ledger bands, ghost-button hover surfaces, and table row dividers (`paper-recessed`).
- **Crisp Card White** (`#FFFFFF`): Calculator panels, verdict breakdown cards, and intake containers (`card-surface`).
- **Warm Hairline Rule** (`#E2DCCE`) & **Strong Rule** (`#C9C0AC`): Structural borders separating ledger sections, inputs, and ghost button outlines (`hairline-rule`, `rule-strong`).
- **Slate Muted Text** (`#525D70`), **Placeholder Slate** (`#5E6A7D`), and **Body Ink** (`#243247`): Secondary UI captions, WCAG AA input placeholders, and comfortable long-form body prose (`muted-slate`, `placeholder-slate`, `body-ink`).

### Named Rules
**The No-Green Rule.** Never introduce green hues anywhere in the palette, including positive verdicts, tax-free badges, verification states, or success banners; positive and neutral statutory confirmations use Deep Navy Ink (`#0B1F3A`) or Steel Briefing Blue (`#2F4F7A`).
**The AA Coral Ramp Rule.** Never place raw `#D9603B` behind white button text or as small text on `#F7F4EE`; use `#C24D29` for button backgrounds, `#A64120` for text on light backgrounds, and `#F08A68` for text on `#0B1F3A` dark backgrounds.
**The Paper Ground Rule.** Keep `#F7F4EE` as the continuous page ground and use white `#FFFFFF` cards strictly for interactive tools, results ledgers, and lead-matching containers.

## Typography

**Display Font:** Source Serif 4 (with Georgia, serif fallback)
**Body Font:** Inter (with -apple-system, Helvetica Neue, Arial, sans-serif fallback)
**Label/Mono Font:** JetBrains Mono (with ui-monospace, SF Mono, Menlo, monospace fallback)

**Character:** Editorial authority meets crisp arithmetic. Source Serif 4 provides British broadsheet weight for headlines and verdict figures, while Inter keeps step labels, form controls, and legal disclaimers effortless to scan at speed.

### Hierarchy
- **Display** (`600`, `clamp(32px, 3.6vw, 48px)`, `1.08` line height, `-0.025em` tracking): Page hero `<h1>` headlines across landing calculators.
- **Headline** (`600`, `clamp(26px, 2.8vw, 36px)`, `1.14` line height, `-0.02em` tracking): Major page sections and guide headers.
- **Title** (`600`, `20px`, `1.25` line height, `-0.012em` tracking): Card titles, quick-start headers, and breakdown sub-headers.
- **Body** (`400`, `16.5px` mobile / `16px` `>=640px` via `--text-body`, `1.58` line height): Standard UI copy, summaries, and calculator explanations.
- **Prose** (`400`, `17.5px` via `--text-prose`, `1.68` line height): Long-form statutory guide paragraphs capped around `54ch` to `65ch` depending on font size so rendered lines stay comfortably below 80 characters.
- **Label** (`600`, `12px`, `1.4` line height, `0.08em` tracking, uppercase): Monospaced/tabular metric labels and form step indicators.
- **Stat** (`600`, `34px`, `1` line height, `-0.02em` tracking): Statutory caps and verdict summary currency figures.

### Named Rules
**The Tabular Figures Rule.** Apply `font-variant-numeric: tabular-nums` globally on `body` and monetary strips so GBP figures align vertically during calculation edits and tax comparisons.
**The Measured Line Rule.** Constrain heading wrapping with `text-wrap: balance`, body paragraphs with `text-wrap: pretty`, and small-print compliance disclosures (`13px`) to `max-w-[54ch]` so rendered lines never run long on wide desktop viewports.

## Layout

Content sits inside `.sc-container` (`1200px` max width) with responsive horizontal gutters (`32px` desktop, `20px` below `900px`, `16px` below `768px`) and generous vertical rhythm (`96px` section padding on desktop scaling to `56px` on mobile).

Conversion pages use purposeful asymmetry matched to visitor intent: `/` pairs the core editorial proposition on the left with the interactive 3-field `HeroQuickStart` card on the right; `/results/` anchors the statutory verdict breakdown in a 7-column left ledger (`lg:col-span-7`) beside a sticky scrollable 5-column solicitor intake column (`lg:col-span-5`, `lg:top-[96px] lg:max-h-[calc(100vh-112px)]`). On mobile (`<768px`), every dismiss control, navigation link, back link, and sticky bar action enforces a minimum `44×44px` tap target, and sticky mobile CTAs remain hidden until cookie consent resolves.

## Elevation & Depth

Surfaces communicate hierarchy through tone and crisp `1px` borders rather than heavy drop shadows. At rest, calculators, breakdowns, and intake panels sit cleanly on `#FFFFFF` framed by `#E2DCCE` or `#C9C0AC` hairline rules against the `#F7F4EE` ground. Ambient shadow appears selectively for keyboard focus rings, sticky headers (`backdrop-filter: blur(12px)` over `rgba(247,244,238,0.92)`), active segmented pills, and range slider thumbs.

### Shadow Vocabulary
- **Focus Ring Ink** (`box-shadow: 0 0 0 3px rgba(11, 31, 58, 0.16)`): Applied on `.step-input-wrap:focus-within` for large stepped-calculator fields, suppressing redundant inner input outlines.
- **Focus Ring Subtle** (`box-shadow: 0 0 0 3px rgba(11, 31, 58, 0.07)`): Applied on `.calc-input-wrap:focus-within` for dense multi-field forms.
- **Active Pill Shadow** (`box-shadow: 0 1px 3px rgba(11, 31, 58, 0.18)`): Lifts the active choice inside `.calc-pill-btn[aria-pressed='true']`.
- **Slider Thumb** (`box-shadow: 0 2px 6px rgba(217, 96, 59, 0.35)`): Anchors the `28px` mobile-friendly range handle, expanding to a `4px` halo ring on `:focus-visible`.

### Named Rules
**The Flat-By-Default Rule.** Surfaces rest on hairline borders (`1px solid #E2DCCE`) without decorative shadows; reserve elevation exclusively for focus rings, overlays, and sticky chrome.
**The No Nested Cards Rule.** Never place a rounded, bordered box inside another card surface; divide internal metadata (such as attached calculator summaries inside intake forms) with crisp horizontal hairlines (`border-y border-[#EFEAE0]`).

## Shapes

The geometric vocabulary balances architectural authority with approachability: rounded rectangles with subtle corner softening (`6px` for inline inputs, `8px` for primary/ghost buttons, `12px` to `14px` for cards and stepped input wrappers) paired with `999px` pill geometry reserved exclusively for segmented toggles, status badges, tooltips, and range slider tracks. Every `<input type="number">` hides browser spin arrows globally for uniform layout alignment.

## Components

### Buttons
All buttons share clean single-line alignment, `8px` corners, crisp active press feedback (`scale(0.97)` at `120ms`), and `@media (hover: hover) and (pointer: fine)` hover transitions (`160ms var(--ease-out)`).
- **Shape:** Subtle architectural rounding (`8px` radius).
- **Primary:** Deep Navy Ink (`#0B1F3A`) fill with `#FFFFFF` text and `13px 20px` padding; hovers to `#1A2F4E`.
- **Accent Action:** Editorial Terracotta (`#C24D29`) fill with `#FFFFFF` text and `13px 20px` padding; hovers to `#A83E1E`.
- **Hover / Focus:** Explicit `2px solid #0B1F3A` `:focus-visible` outline (`#F7F4EE` inside dark containers); skip-to-main sits fixed offscreen until keyboard focus.
- **Ghost:** Transparent background with `1px solid #C9C0AC` border and `#0B1F3A` text; hovers to `#EFEAE0`.

### Inputs / Fields
- **Style:** `#F7F4EE` or `#FFFFFF` background, `1px` to `1.5px` warm border (`#E2DCCE` / `#C9C0AC`), `6px` (`input-wrap`) or `12px` (`step-input-wrap`) radius, `#5E6A7D` placeholder ink, and `#C24D29` caret colour.
- **Focus:** Shifts surface to `#FFFFFF` and frame to `#0B1F3A` with an outer ink focus shadow (`rgba(11, 31, 58, 0.16)` on stepped inputs).
- **Error / Disabled:** Inline `.sc-shake` horizontal feedback (`0.5s`) and clear crimson `#A8341F` error messages below the field without browser alert chrome.

### Cards / Containers
- **Corner Style:** `10px` to `14px` (`rounded-xl` / `rounded-[14px]`).
- **Background:** Crisp `#FFFFFF` (`bg-card`) on `#F7F4EE` ground, or subtle `#FAF8F5` recessed rows.
- **Shadow Strategy:** Flat by default; hairline borders only except sticky panels or modal dialogs.
- **Border:** `1px solid #E2DCCE` (or `#C9C0AC` on hero interactive entry panels).
- **Internal Padding:** `20px` (`p-5`) mobile, `24px` to `28px` (`sm:p-6` / `sm:p-7`) desktop, separating internal rows with `divide-y`.

### Navigation
Sticky translucent warm-paper bar (`rgba(247,244,238,0.92)` with `12px` backdrop blur, `56px` mobile / `68px` desktop height) pairing the `22×22px` coral-ink brand emblem with structured calculator categories (`Core Checks`, `Dispute & Exit`, `Specialist Tools`). Active links show `aria-current="page"`, dropdowns animate from `origin-top` (`scale-[0.97]` with `--ease-out`), mobile header CTA hides on guide routes and whenever `#hero-primary-cta` is visible, and mobile drawers trap/close cleanly on `Escape` or backdrop click.

### FAQ Accordion & Tooltips
- **FAQ Accordion:** Full-width `<button aria-expanded>` triggers paired with CSS Grid `grid-rows-[0fr]` / `grid-rows-[1fr]` smooth disclosure (`var(--ease-out)`) and rotating `28px` `#0B1F3A` circular icon indicator.
- **Tooltips (`.sc-tip`):** Minimum `24×24px` circular affordance triggering an `origin-bottom` dark `#0B1F3A` wrapped tooltip (`max-width: 240px`) on hover and `:focus-visible`.

### Signature Component: Stepped Statutory Calculator & Results Ledger
7-step full-viewport calculator (`SteppedCalculator`) using a GPU-accelerated `scaleX(step / 7)` progress bar, `transitionRef` step locking, `Annual` / `Monthly` / `Weekly` salary frequency switcher with live annualised readout, collapsed optional jurisdiction toggle, and direct handoff into `/results/` where inline edits update calculation query parameters in place (`router.replace(..., { scroll: false })`) and preserve intake drafts in `sessionStorage`.

## Do's and Don'ts

### Do:
- **Do** reserve `#C24D29` (`coral-action`) and `#A64120` (`coral-text`) exclusively for primary CTAs, brand anchors, and interactive links so action hierarchy stays unmistakable.
- **Do** flatten multi-item breakdowns into single bordered cards divided by `1px solid #EFEAE0` hairlines rather than stacking separate bordered sub-cards.
- **Do** guard hover micro-interactions inside `@media (hover: hover) and (pointer: fine)` and disable transform/scroll animations under `@media (prefers-reduced-motion: reduce)`.
- **Do** enforce `44×44px` minimum interactive hit areas on mobile navigation buttons, close icons, and secondary controls, and wait for resolved cookie consent before revealing bottom sticky bars.
- **Do** use `font-variant-numeric: tabular-nums` and plain UK English statutory terms across every figure, label, and error message.

### Don't:
- **Don't** introduce green hues anywhere, or pair `#D9603B` coral with white small text (`<18px` bold / `<24px` normal) where contrast fails WCAG AA.
- **Don't** place `animate-ping` / `animate-pulse` decorative dots, stacked uppercase kickers above `<h2>` section headings, or italic accent `<span>` display treatments inside hero `<h1>` headlines.
- **Don't** interrupt user calculator flows with unrequested modals or fake urgency stats, and never gate statutory calculation results behind an email form.
- **Don't** leave `transition-all` or `outline: none` without a `:focus-visible` alternative on interactive controls.
- **Don't** use em dashes, UI ellipses, double-plus VAT notation, or unsubstantiated volume claims anywhere in interface copy.
