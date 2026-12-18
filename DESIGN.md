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

<!-- impeccable:design-map -->
Name: SettlementCheck
Colors: primary: navy-ink #0B1F3A; secondary: amber-caution #B5802A; neutral: paper #F7F4EE; primary: navy-ink-hover #1A2F4E; primary: coral-brand #D9603B; primary: coral-action #C24D29 (+15 more in the sidecar)
Fonts: Source Serif 4 (display, headline, title); Inter (body, prose, label); JetBrains Mono (stat)
Spacing: gutter 32px, section-sm 64px, section 96px, container 1200px
Radius: xs 4px, sm 6px, btn 8px, md 10px, input 12px, lg 14px, pill 999px
North Star: "The Statutory Ledger"
Rules:
- The No-Green Rule. Never introduce green hues anywhere in the palette, including positive verdicts, tax-free badges, verification states, or success banners; positive and neutral statutory confirmations use Deep Navy Ink (`#0B1F3A`) or Steel Briefing Blue (`#2F4F7A`).
- The AA Coral Ramp Rule. Never place raw `#D9603B` behind white button text or as small text on `#F7F4EE`; use `#C24D29` for button backgrounds, `#A64120` for text on light backgrounds, and `#F08A68` for text on `#0B1F3A` dark backgrounds.
- The Paper Ground Rule. Keep `#F7F4EE` as the continuous page ground and use white `#FFFFFF` cards strictly for interactive tools, results ledgers, and lead-matching containers.
- (+4 more)
Elevation:
- Focus Ring Ink: 0 0 0 3px rgba(11, 31, 58, 0.16)
- Focus Ring Subtle: 0 0 0 3px rgba(11, 31, 58, 0.07)
- Active Pill Shadow: 0 1px 3px rgba(11, 31, 58, 0.18)
- Slider Thumb: 0 2px 6px rgba(217, 96, 59, 0.35)
Don't:
- Don't introduce green hues anywhere, or pair `#D9603B` coral with white small text (`<18px` bold / `<24px` normal) where contrast fails WCAG AA.
- Don't place `animate-ping` / `animate-pulse` decorative dots, stacked uppercase kickers above `<h2>` section headings, or italic accent `<span>` display treatments inside hero `<h1>` headlines.
- Don't interrupt user calculator flows with unrequested modals or fake urgency stats, and never gate statutory calculation results behind an email form.
- Don't leave `transition-all` or `outline: none` without a `:focus-visible` alternative on interactive controls.
- Don't use em dashes, UI ellipses, double-plus VAT notation, or unsubstantiated volume claims anywhere in interface copy.
Full: .impeccable/design-full.md (read a section when you need its detail)
