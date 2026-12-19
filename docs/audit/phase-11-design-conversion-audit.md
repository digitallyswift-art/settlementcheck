# Phase 11 — Design & Conversion Journey Audit Report

**Project:** SettlementCheck (settlementcheck.co.uk)  
**Audit Phase:** Phase 11 (Design & Conversion Journey Audit)  
**Specialist Auditor:** frontend-design, with cro-architect and journey-architect lenses  
**Date of Audit:** 2026-12-19  
**Auditor Protocol:** Zero-Assumption Protocol & Mandatory Evidence Standard  
**Builds on:** [phase-08b-conversion-commercial-audit.md](phase-08b-conversion-commercial-audit.md)

---

## Read this first

**What counts as a conversion here:** a *verified lead*. That means someone finished the calculator, gave their details and confirmed the emailed code.

**Where the evidence comes from:**

| Source | What it covered | How far to trust it |
|---|---|---|
| GA4 Data API (property 536793583) | Last 90 days to 18 Dec 2026 | Undercounts. 190 of 510 consent records (37%) rejected analytics in the same 90 days, so GA4 sees roughly two in three visitors. |
| Supabase (read-only, counts only) | `leads`, `otp_codes`, `experiment_events`, `cookie_consent_logs`, `solicitor_panel` | Complete for what it stores. No personal data was read. |
| Source code | Homepage, `/calculator/`, `/results/`, the solicitor card, the lead pipeline | Exact. |
| Live site in Chrome | **Not done.** Your browser's site permissions block settlementcheck.co.uk for Claude. | Every layout finding below comes from code, not screenshots. |

**What I could not confirm:**
- I can't tell whether any of the 4 leads or the GA4 events are your own test runs. The `/cockpit/` and `/portal/` pages show up in GA4, so some of that traffic is clearly you.
- The numbers are small. Treat them as direction, not proof.

---

## The short version

1. **People like the calculator.** Almost everyone who starts it finishes it.
2. **They stop at the solicitor card.** About 88 people saw it in 90 days. 8 started it, 4 sent it and 2 verified their email.
3. **Mobile brings most of the traffic and none of the conversions.** GA4 recorded 0 key events from mobile on `/calculator/` and `/results/`, against 10 from desktop.
4. **The card promises something we can't deliver yet.** It says your details go to "1 SRA-regulated solicitor", but the solicitor panel table is empty and leads go to your own inbox. Fix this before any design work. It is a compliance risk, and when the words don't match reality people sense it, which also hurts trust.
5. **The design has drifted from your brand system.** Three different corals and three different greys are in use, and about 450 one-off style values sit in two files. A redesign is a good moment to fix this.

---

## Step 1: Fix what the page promises (do this before anything else)

### 1.1 The "1 SRA-regulated solicitor" promise

**What the page says** (from [components/InlineSolicitorIntakeCard.tsx](../../components/InlineSolicitorIntakeCard.tsx)):
- "Connect privately with 1 SRA-regulated employment solicitor."
- "SettlementCheck is an independent introducer (not a law firm) paid by panel firms."
- The button: "Check solicitor availability".
- After the code is confirmed: "Your summary has been passed to **one** SRA-regulated employment solicitor. Expect a confidential call…"
- On a return visit ([app/results/ResultsClient.tsx:1222](../../app/results/ResultsClient.tsx#L1222)): "Your details are already with an independent SRA-regulated employment solicitor."

**What actually happens:**
- `solicitor_panel` has 0 rows.
- [lib/leads/lead-ingestion-service.ts](../../lib/leads/lead-ingestion-service.ts) looks for a panel firm, finds none, and sends the lead to `NOTIFICATION_EMAIL` (your inbox).
- `solicitor_applications` has 1 row. I did not check whether that firm has agreed to take leads.

**Why it matters:**
- Saying a regulated solicitor has someone's details when they don't is the kind of claim the DMCC Act 2024 and the SRA introducer rules care about.
- It also breaks trust at the worst moment, when a stressed person is waiting for a call.

**What to do:** pick one of these, and I'll write the copy for whichever you choose.
- **(a) Honest waitlist.** Example wording: "Ask for a solicitor review. We're adding SRA-regulated employment solicitors now. We'll email you when one covering your area can review your figures, and we'll never share your details with your employer." The `employee_waitlist` table already exists and is empty.
- **(b) Manual introduction.** If you personally pass leads to a named firm that has agreed to take them, say that plainly and only promise what that firm has agreed to, for example how quickly they respond.

**Psychology note:** being clear about the limits builds trust. "We'll tell you either way" calms people more than an over-promise.

### 1.2 Other wording to send to the legal-reviewer agent

| Where | Current text | Concern |
|---|---|---|
| [ResultsClient.tsx:487](../../app/results/ResultsClient.tsx#L487) | "ACAS guidance recommends 10 calendar days…" | Attributes a recommendation to ACAS as a body, which your engineering standards §5 forbid. Your brand standards suggest wording that cites the Acas Code of Practice instead. |
| [ResultsClient.tsx:1358](../../app/results/ResultsClient.tsx#L1358) | Mobile button "Check & sign off" | Suggests signing is the next step. That edges towards telling the user what to do (brand standards §2.8). |
| Intake card, verdict for an offer above the typical range | "Arrange my s.203 solicitor sign-off" | Promises an arrangement we can't make yet (see 1.1). |
| Verdict hero | Label "Legal minimum" | Ask the reviewer whether "Statutory baseline" is more accurate. A settlement has no legal minimum as such. |

---

## Step 2: Understand where people leave

### 2.1 The funnel (GA4, unique users, 90 days)

```
Calculator steps viewed .......... 88
Calculator completed ............. 86   ← people finish it
Results page viewed .............. 96
Solicitor card seen .............. 88
Solicitor card started ............ 8   ← the big drop (about 1 in 11)
Lead submitted .................... 4
Email code confirmed .............. 1 in GA4, 2 in Supabase
```

- GA4 also reports `form_start` for 50 users. That is GA4's automatic form tracking, and it probably fires on the calculator inputs too. I've left it out so it doesn't hide the real drop.
- Supabase agrees: 4 leads, all in December 2026, 2 with `email_verified = true`.

### 2.2 Desktop compared with mobile (GA4 sessions, 90 days)

| Page | Mobile sessions | Desktop sessions | Mobile key events | Desktop key events |
|---|---|---|---|---|
| `/calculator/` | 391 | 193 | 0 | 8 |
| `/results/` | 277 | 183 | 0 | 2 |

Mobile brings about 60% of journey traffic and, as far as GA4 can see, no conversions. That makes mobile the biggest single opportunity.

### 2.3 Guides hardly feed the calculator

Across the 10 guides with any calculator starts, GA4 saw only **13 calculator starts in 90 days**. Your best-performing guide, `/guides/employment-tribunal-average-awards-uk/`, had 70 desktop sessions and 61% engagement. Very few of those readers moved on to the calculator.

### 2.4 Measurement gaps to fix so we can see improvements

- **The calculator experiment can't be read.** `calc_ux_v2` ran from 2 to 7 December with both versions. "Thematic" logged 217 enrolled and 107 completed (49%). "Sequential" logged 228 enrolled and 252 completed. More completions than enrolments means completions are being counted twice.
- **Enrolment stopped being logged after 7 Dec**, but completions are still logged.
- **`lead_submitted` shows 7 events but the `leads` table has 4 rows.**
- **GA4 misses about a third of visitors** because of cookie choices (correctly).
  - Fix: log the four steps that matter in `experiment_events`, which already exists and stores no personal data: results seen, card seen, card started, code confirmed.

---

## Step 3: Why people stop at the card (design findings)

These come from reading the code. I'll confirm them with screenshots once browser access is sorted (see Step 6).

### 3.1 The card asks before it explains (mobile)

On mobile, the solicitor card sits **directly under the big numbers, before the explanation of what they mean** ([ResultsClient.tsx:1317](../../app/results/ResultsClient.tsx#L1317)). The code comment says this was done so the first field is reached sooner.

- **Why it may backfire:** someone who has just seen "£X below the typical range" has a question in their head: *what does this mean for me?* Asking for an email before answering it feels like a sales move. People give more readily once they feel they've been given something first. Here that means understanding, not just a number.
- **Try:** verdict → a two-line "what this means" → the card. Test it against the current order.

### 3.2 The first ask is an email, with a button that implies a check we can't do

Step 1 asks only for an email. Small first steps are good. But the button says "Check solicitor availability", and right now there is no availability to check.

- People are asking themselves "what happens after I type this?" and the page doesn't say.
- **Try:** one plain line above the field saying exactly what happens next and what doesn't. For example: "We'll email you a copy of these figures. Nothing goes to your employer." Then offer the solicitor review as a choice.

### 3.3 Desktop card sits in a scrolling box (not confirmed)

The code allows the card to scroll inside its own box. **The screenshots show this doesn't happen:** at 1280×720 the whole card, including its button, is visible on the first screen with no inner scroll. No action needed.

### 3.4 Too many voices compete with the main action

The results page has: the verdict pill, three big numbers, the ACAS note, the tax, discrimination and collective-redundancy flags, the card, the breakdown, the "what happens next" strip, the compliance note and a sticky mobile bar. Each is reasonable on its own. Together they make a stressed reader work hard. Calm comes from fewer, clearer things.

### 3.5 Tone markers that feel like software, not someone on your side

- Uppercase, monospaced, letter-spaced labels on every figure: "YOUR OFFER", "LEGAL MINIMUM".
- Pills such as "Enquiry Active • Private".
- An arrow (→) on every button.
- Many white rounded cards with the same shadow.

These are common "template" signals. Your voice is *calm, clear, on your side*, and the page currently reads more like a dashboard than a letter from someone who understands.

### 3.6 Screenshot evidence (local dev, 19 Dec 2026)

Captured with the `webapp-testing` skill at 360, 390, 1280×720 and 1440 widths, using made-up figures. The files are in `test-results/webapp-testing/` and are not committed.

| What the screenshots show | Where | Why it matters |
|---|---|---|
| The card's headline is "Strong numbers. Could the fine print still cost you?", with "tax traps" in the first bullet | `/results/`, offer within the typical range | It answers good news with a worry. A calm, honest version ("Your figures look in range. A solicitor can confirm the terms before you sign") suits your voice better and still gives a reason to act. |
| On a 390px phone, the email field and button sit **below the first screen**, and the cookie banner covers the bottom of the card | `/results/` mobile | The first thing a mobile visitor sees is the verdict, a question and the cookie banner, but no field. This fits the 0 mobile conversions. |
| The "What happens next" strip says "Your figures go to one SRA-regulated employment solicitor" and "Most reviews finish in 24 to 48 hours" | `/results/`, all sizes | The 24 to 48 hours figure isn't backed by any data we hold (EBIAP rule). It is also a promise that depends on a firm accepting the lead by hand. |
| The homepage line above the H1 says "Independent, SRA-regulated solicitor panel", and the footer says "Panel solicitors are independently SRA-regulated" | `/` all sizes, footer | Accurate only for the firms you pass leads to by hand. `solicitor_panel` is empty. Keep the wording in line with Step 1.1. |
| "ACAS guidance recommends 10 calendar days" | `/results/` all sizes | Confirmed on the rendered page (see 1.2). |
| The guide quick-estimate inputs are 38px tall and the "Calculate my redundancy" link is 26px tall | Both guides, mobile | Below a comfortable thumb size. Easy fix. |
| The calculator is clean: one question per screen, an honest "Question 1 of 7" and a large thumb-reachable button | `/calculator/` mobile | Matches the data: people who start it finish it. Keep it. |
| Cookie banner: "Reject non-essential" and "Accept all" are the same size | All pages | Meets the ICO's "as easy to reject as accept" standard. The "Cookie settings" footer button is 22px tall on mobile, which is minor. |
| Lead card appears after the verdict and asks for 1 field at step 1 | `/results/` all sizes | Meets the hard stops (no form before the result, no more than 5 fields). |

**Not yet resolved:** on the first run, at 360px on `/calculator/`, the page text contained "employer covers the legal fees". It didn't appear on the second run, and the phrase isn't in `app/`, `components/` or `lib/`. So it comes from something that changes between visits. Trace it before the redesign.

---

## Step 4: Design system drift

| File | One-off style values (`-[...]`) | Distinct hex colours |
|---|---|---|
| `app/results/ResultsClient.tsx` | 264 | 20 |
| `components/InlineSolicitorIntakeCard.tsx` | 194 | 16 |
| `app/HomeClient.tsx` | 67 | 2 |
| `components/SteppedCalculator.tsx` | 14 | 12 |

- **Corals in use:** `#D9603B` (brand), `#C24D29`, `#A83E1E`, `#B14A28`, `#A64120` (brand dark). The main buttons use `#C24D29`, which is not a token.
  - It may have been chosen because white text on `#D9603B` has weaker contrast. If so, make it a named token rather than a loose hex value.
- **Greys in use:** `#525D70`, `#5B6577`, `#5E6A7D`, `#243247`.
- Your project rules forbid one-off Tailwind values. A redesign should move everything onto named tokens first, so changes to the look become one-line edits.

---

## Step 5: Proposed redesign direction (for your approval)

### 5.1 The idea: "Your figures, explained like a letter"

People arrive in shock with a document in their hand. The results page should feel like a clear, private letter that explains their position. It should not look like a dashboard.

**One memorable element:** a single sentence with the key figure set large in the serif. For example: *"Your offer is £4,200 below the typical range for someone with 8 years' service."* Everything else stays quiet.

### 5.2 Tokens (kept within your brand rules)

| Role | Value | Note |
|---|---|---|
| Ink (text, headings) | `#0B1F3A` | Brand navy |
| Paper (page) | `#F7F4EE` | Brand off-white |
| Paper 2 (quiet panels) | `#EFEAE0` | Existing token |
| Coral (one action per screen) | `#D9603B` for accents. Buttons use a named darker coral, after a contrast check. | Replaces the loose `#C24D29` |
| Muted text | one grey, made a token | Replaces three near-identical greys |
| Rule lines | navy at 10% | Already used, made consistent |

**Typography:**
- Keep Source Serif 4 for headings and the key sentence, and Inter for everything else.
- Drop the monospaced uppercase labels and use sentence-case Inter labels instead.

A cream page with a terracotta accent is now a very common "AI-made" look. Your colours are fixed by the brand, so the difference has to come from layout and type: the letter idea, one big sentence, and far fewer boxes.

### 5.3 Mobile results layout (sketch)

```
┌──────────────────────────────┐
│ Your offer is £4,200 below   │  ← one serif sentence, the number large
│ the typical range.           │
│                              │
│ Offer        £18,000         │  ← simple two-column lines, no boxes
│ Baseline     £12,400         │
│ Typical      £20,000–£26,000 │
│ ──────────────────────────── │
│ What this means              │  ← two short lines, plain English
│ …                            │
│ ┌──────────────────────────┐ │
│ │ Email me these figures   │ │  ← low-commitment first ask
│ │ [ your@email ]           │ │
│ │ Nothing goes to your     │ │
│ │ employer.                │ │
│ │ [ Email my figures ]     │ │
│ └──────────────────────────┘ │
│ Want a solicitor to look?    │  ← second, optional step (honest wording)
│ Full breakdown ▾             │  ← detail tucked away until opened
└──────────────────────────────┘
```

**Desktop:** the same letter on the left. The card sits on the right as a normal sticky column with no inner scroll, and the button is always visible.

### 5.4 Guides

- Put a three-field quick estimate straight after the short answer box on the top 5 guides by traffic. Your brand rules already ask for this.
- The result links into the full calculator with the answers already filled in, so nobody types anything twice.

---

## Step 6: Skills to use

### Already installed (no download needed)

| Skill | Use it for |
|---|---|
| `impeccable` | Design critique, polish, design system (DESIGN.md) |
| `design:design-critique`, `design:accessibility-review`, `design:ux-copy` | Reviewing each screen, WCAG checks, button and error wording |
| `cro-architect`, `journey-architect` | Funnel analysis, carrying answers across the journey |
| `conversion-copywriter`, `legal-compliance-auditor`, `claims-privacy-auditor` | Copy that follows your brand rules, and checking the panel promise |

### Outside skills found (not installed, waiting for your OK)

| Skill | Source | Why | Caution |
|---|---|---|---|
| `webapp-testing` | Anthropic's own `anthropics/skills` repo | Takes desktop and mobile screenshots of your **local** site with Playwright. This gets around the Chrome block and gives us before-and-after evidence. | Low risk, but I'll read it in full first. |
| `form-cro` / `page-cro` | `coreyhaines31/marketingskills` (community, widely starred) | A form and landing-page checklist | Written for US SaaS. It may suggest tactics your UK compliance rules forbid, such as urgency, fake social proof or "free" claims. Useful as a checklist only. |

Sources: [anthropics/skills webapp-testing](https://www.skills.sh/anthropics/skills/webapp-testing), [coreyhaines31 cro](https://claude-plugins.dev/skills/@coreyhaines31/marketingskills/cro), [alirezarezvani form-cro](https://www.skills.sh/alirezarezvani/claude-skills/form-cro).

---

## Step 7: Suggested order of work

| # | What | Why first | Effort |
|---|---|---|---|
| 1 | Decide how to word the solicitor offer honestly (Step 1.1) and fix the wording in Step 1.2 | Compliance and trust | Small |
| 2 | Fix the measurement gaps (Step 2.4) | So we can prove the redesign works | Small |
| 3 | Install `webapp-testing` and take baseline screenshots on mobile and desktop | Confirms Step 3 with real evidence | Small |
| 4 | Move journey files onto named tokens (Step 4) | Makes the redesign safe and quick | Medium |
| 5 | Redesign `/results/` as the "letter", mobile first (Step 5) | The biggest drop happens here | Medium |
| 6 | Add quick estimates to the top 5 guides (Step 5.4) | More people entering the journey | Medium |
| 7 | Run the new results page against the current one as an A/B test | Prove it, rather than assume it | Small |

Every step will run the checks your project rules require: `tsc`, `audit:copy`, `check:links`, `lint:audit`, and `test:evals` where figures change.
