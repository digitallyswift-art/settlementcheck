# CRO Architect Playbook & Reference

## 1. Target Audience Psychology & Copywriting Rules

SettlementCheck's core user is a **UK employee under acute workplace exit pressure** (redundancy, PIP, constructive dismissal, discrimination, or "without prejudice" exit offer), predominantly browsing on **mobile (~60–65% of calculator traffic)**.

### The 4 Psychological Triggers Causing Abandonment on `/results/`
1. **Executive-Function Depletion (Analysis Paralysis)**: A stressed employee cannot parse 2,500+ words of dense statutory prose (`ERA 1996 s.141`, `ITEPA 2003 s.402D`). When overwhelmed, the brain defaults to *"I'll read this later"* and bounces.
2. **Fee & Liability Panic**: Defensive legal caveats (*"commercial convention rather than a statutory obligation"*, *"abortive fees if you choose not to complete"*) placed next to CTAs trigger financial fear right at the moment of commitment.
3. **Paralysis by Case-Law Jargon**: Citing `Hyde v Wrench`, `Routledge v Grant`, or `"extinguish your existing settlement offer"` in warning banners makes users feel unsafe taking *any* action.
4. **Cold, Bureaucratic Framing**: Phrases like *"your recorded offer"*, *"mutually compromise claims"*, and *"Request Independent Solicitor Match"* sound like an HR memo, not an empathetic ally.

### Plain-English Conversion Copy Rules (Legally Compliant)
- **Lead with clear, empathetic, descriptive clarity**: Say *"Your offer sits below your calculated statutory baseline"* or *"Have an SRA-regulated solicitor review your tax and contract terms before signing"*. Never use prescriptive or FCA-regulated verdict words (*"fair"*, *"unfair"*, *"challenge"*, *"demand"*, *"recover what you are owed"*).
- **Manoeuvre Compliance Without Killing Conversion (SRA Rule 5.1 & DMCC Act 2024)**:
  - **Never** claim advice is *"100% free"*, *"£0 out-of-pocket guaranteed"*, or that *"under s.203 your employer must pay"*.
  - Lead with the calm, accurate **commercial norm**: *"Employers standardly provide a capped fee contribution (typically £350–£500+ +VAT) paid directly to your solicitor upon completion."*
  - Keep the mandatory **DMCC Act 2024 abortive-fee / cap-excess disclosure** visible, concise, and cleanly styled in plain text directly alongside the intake disclosure—never hidden, and never styled as an alarming warning banner.
  - Keep the **Privilege Warning** concise without burying the primary CTA: *"Important: Do not send unreviewed counter-offers to HR—unreviewed emails can put your existing offer at risk."*
- **Brand & UK English Hard Stops**: Navy `#0B1F3A`, Coral `#D9603B`, Off-white `#F7F4EE` (never green). Use *solicitor*, *redundancy*, *tribunal*. Zero em dashes in user-facing copy where plain punctuation works.

---

## 2. Verdict-Segmented Conversion Matrix (SRA & FCA Safe)

| Verdict State | User Motivation | Primary Conversion Hook (Descriptive) | Compliant High-Converting CTA |
| :--- | :--- | :--- | :--- |
| **`BELOW_MINIMUM`** | Loss aversion (*"Offer is below statutory baseline"*) | Highlight exact £ difference vs calculated baseline (subject to eligibility) | *"Review this shortfall with a solicitor →"* |
| **`BELOW_TYPICAL`** | Uplift curiosity (*"Below illustrative range"*) | Highlight gap vs illustrative UK settlement range | *"Explore your options with a solicitor →"* |
| **`WITHIN_RANGE` / `ABOVE_TYPICAL`** | Speed & hidden traps (*"Protect my payout"*) | 24–48h s.203(3) statutory certification + £30k tax & restrictive covenant review | *"Arrange your s.203(3) solicitor review →"* |
| **`offer === 0` (Pre-Offer)** | Preparation / anxiety | Understand calculated baseline before formal terms are tabled | *"Save baseline & request solicitor review →"* |

---

## 3. Target Conversion Architecture (`/results/` & Lead Capture)

1. **3-Step Low-Friction Intake with OTP last (`InlineSolicitorIntakeCard`)**:
   - **Step 1 (Micro-commitment)**: `Personal Email` only → `"Check Solicitor Availability →"` (with 1-line confidentiality & standard employer fee contribution note within 20px). The OTP code is emailed in the background as soon as this step completes, so it is already in the inbox by Step 3.
   - **Step 2 (Callback details)**: `First Name` + optional `Mobile Phone` + `Preferred Time` + explicit SRA Rule 5.1 & UK GDPR Art. 9 consent + concise DMCC Act 2024 cap/abortive-fee disclosure → verdict-framed CTA.
   - **Step 3 (Verification)**: 6-digit emailed code (`autocomplete="one-time-code"`, auto-submits at 6 digits). Hard stop: the lead is only written to Supabase after `/api/otp/verify` issues a signed token and `/api/lead` verifies it.
   - **Mobile layout**: Verdict headline + 3-number strip stay above the card (value before commitment); the verdict summary, ACAS note and contextual flags render below the card on mobile only.
   - **Funnel events**: `intake_step1_started` / `intake_step1_completed` / `intake_step2_completed` / `intake_otp_sent` / `intake_otp_verified` / `intake_otp_failed` / `lead_submitted`. The GTM Custom Event trigger must forward the `intake_` prefix. Synthetic canary sessions (`?canary=1` / `sc_canary_mode`) are excluded from all GA4 events in code.
2. **Progressive Disclosure of Secondary Tools**:
   - Keep the 3-number strip + concise breakdown visible.
   - Collapse `NegotiationDraftsman`, `CaseBriefSection`, `OfficialBenchmarkCard`, `TribunalLimitationClock`, and `StatutoryProtectionsCard` into clean tabs/accordions so the page stays focused (`~2,200px` instead of `~9,700px`).
   - Move `SaveCard` (PDF/email) and `AgreementReviewCrossSellCard` to post-conversion or secondary slots so they do not siphon pre-lead traffic.

---

## 4. Required Non-PII GA4 Tracking Contract

| Stage | Route / Component | Required GA4 Events |
| :--- | :--- | :--- |
| **Entry** | `/`, `/guides/*`, `/calculator/` | `page_view`, calculator step progression |
| **Results** | `app/results/ResultsClient.tsx` | `results_viewed` (`verdict`, `has_offer`, `device`), `intake_card_in_view` |
| **Intent** | `InlineSolicitorIntakeCard.tsx` / `LeadForm.tsx` | `primary_match_cta_click`, `intake_step1_started`, `intake_step1_completed` |
| **Friction** | Validation / Secondary tools | `intake_validation_error` (`field`), `results_secondary_tab_click` (`tab`) |
| **Conversion** | `POST /api/lead/` | `generate_lead`, `lead_submitted` (reconciled with Supabase `leads`) |
| **B2B Panel** | `/for-solicitors/` | `solicitor_postcode_checked`, `solicitor_demo_to_apply`, `solicitor_form_step`, `solicitor_application_submitted` |

> **GTM & GA4 Architecture (`GTM-PC9K5T4B` → `G-V5D87PYF67`):**
> - `ga4 tag` initializes `G-V5D87PYF67` on all pages; `GA4 - Event - Funnel & Calculator` forwards funnel/step events via a single regex Custom Event trigger. Do not add a second config tag.
> - `generate_lead` is configured as a GA4 **Key Event** (*Create with code*, *Once per session*).
> - `app/layout.tsx`'s `window.gtag` shim already pushes `{ event, ...params }` to `window.dataLayer` — always dispatch via `Ga4TelemetryClient` or `trackClientEvent`.
