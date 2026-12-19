# SettlementCheck — Brand Voice & Editorial Standards

This rule is strictly binding across all user-facing copy, metadata, copy generators and code comments.

Last reviewed: 2026-12-19. Enforced in part by `npm run audit:copy` (app/ and components/ only). Items marked "manual" are not scanned.

## 1. Voice in Three Words
**Calm. Clear. On your side.**

The reader is an employee who has just received a settlement agreement or redundancy notice today. They are in shock, suspicious of sales pitches, and assume legal help costs thousands of pounds. Your job is to give them clarity and let them decide. Never alarm, never patronise, never oversell.

---

## 2. Strict Linguistic Non-Negotiables

1. **Zero Em Dashes (`—`)**:
   - Banned in all user-facing copy, metadata, copy generators and code comments. Use hyphens with spaces (` - `), commas, or separate sentences.
   - Exempt: internal audit report headings. `audit-naming-standards.md` requires them (e.g. `# Phase 08A — ...`).
2. **Plain UK English**:
   - "Solicitor" (never lawyer, attorney, counsel).
   - "Redundancy" (never layoff).
   - "Employment tribunal" (never labour court, labor court, court).
   - "Settlement agreement" (never severance package).
   - "Your employer" (never "the company" or "your organization").
   - UK spellings: colour, favour, recognise, organise, licence (noun).
   - Natural UK phrases: "find out where you stand", "what you're entitled to", "get advice", "sort this out".
3. **Legal Fee Transparency (CMA / SRA / DMCC Act 2024 Compliant)**:
   - Never state that legal advice is unconditionally "free", or that "your employer covers the legal fees", without qualification. This applies to page copy and meta descriptions alike. Phase 08A recommended some metas with this wording; do not reuse it.
   - Always state that employers standardly provide a **capped contribution (typically £350 to £500 + VAT or higher)** directly to your solicitor **upon completion of the agreement**. Clarify that independent advice is a statutory validity condition under Section 203(3) ERA 1996, not a statutory payment mandate. Advice exceeding the cap, or abortive work, remains subject to the solicitor's engagement terms.
4. **Banned Buzzwords & Corporate Clichés**:
   - Never write: *"don't worry"*, *"reach out"*, *"touch base"*, *"leverage"*, *"essentially"*, *"basically"*, *"navigating the complexities"*, *"tapestry"*, *"delve"*, *"please be advised"*, *"going forward"*, *"we're passionate about"*.
   - Never use *"low-ball"* in user-facing copy (use *"below the typical range"*).
   - Never use *"claim"* for what an employee receives in a settlement (use *"settlement"* or *"amount"*).
   - No ellipsis (`...`) in UI copy.
   - No exclamation marks in body copy (acceptable sparingly in CTAs only).
5. **Zero Prompt / CRO Meta-Jargon**:
   - Never expose developer, CRO or copy-framework terminology in user-facing copy (e.g. *"Attention Economy"*, *"Diagnostic"*, *"Cognitive Relief"*, *"Framework"*, *"Fast-Path"*).
   - The admin terms *"Triage"*, *"Platform"*, *"Intake"*, *"Dossier"*, *"Workflow"* and *"Audit"* are also banned in SERP titles and meta descriptions (see `engineering-standards.md` §7).
   - Use natural, plain English (e.g. "Find your calculator", "Quick check", "Check your offer").
6. **Sentence Economy**:
   - Aim for under 20 words per sentence.
   - Maximum 2 to 3 sentences per paragraph block.
7. **Legal Boundary**:
   - **Never provide legal advice**. Present objective statutory calculations and commercial ranges. Independent advice is reserved for SRA-regulated solicitors.
8. **Prescriptive vs Descriptive Rule & 5 Adversarial Invariants (SRA Rule 5 & Unauthorised Practice Prevention)**:
   - **Never tell the user what to do, demand, sign, reject or say.** SettlementCheck is an informational calculator and introducer platform, not an authorised law firm or legal representative.
   - **Always describe what the statutory baseline calculates to, what public precedents show, and what questions to discuss with an independent solicitor.**
   - **Master Contrast Matrix**:
     - ❌ *"What to say to your employer"* -> ✅ *"Questions to consider with a solicitor"* (or *"Solicitor Discussion Agenda: Key Figures Briefing"*)
     - ❌ *"You should ask for £X"* -> ✅ *"Calculated illustrative negotiation range: £X"*
     - ❌ *"The current offer is £0"* -> ✅ *"No employer offer recorded"* (suppress negotiation templates when the offer is £0)
     - ❌ *"Do not accept this offer"* / *"Do not sign"* -> ✅ *"Offer is below the calculated statutory baseline"*
     - ❌ *"Your employer is required to pay £500"* / *"Employer covers legal fees under s.203"* -> ✅ *"Employers standardly provide a capped contribution (typically £350 to £500 + VAT, or higher) toward legal fees upon completion"*
     - ❌ *"Without Prejudice Proposal"* -> ✅ *"Solicitor Discussion Agenda / Summary of Figures"*
   - **The 5 Adversarial Invariants**:
     1. *Offer Revocation & Deadlines (Routledge v Grant)*: Never state that employees have an unconditional right to 10 days. The Acas Code of Practice on settlement agreements says a minimum of 10 calendar days should be allowed to consider the formal written terms, unless the parties agree otherwise, and that what is reasonable depends on the circumstances. Say employers can set binding deadlines or withdraw offers before acceptance.
     2. *Section 111A Scope Limitation*: Never cite Section 111A without clarifying that confidentiality protects standard unfair dismissal only, excluding discrimination, whistleblowing or breach of contract.
     3. *Legal Privilege Protection*: Never encourage unassisted employees to send written settlement demands directly to HR. Always frame drafted text as an agenda for the instructed solicitor to prevent waiver of privilege.
     4. *Statutory Eligibility (ERA 1996 s.141 & Misconduct)*: Always caveat statutory baselines as subject to qualifying continuous service, absence of gross misconduct, and s.141 suitable alternative employment offers.
     5. *SRA Rule 5 Introducer Neutrality*: Maintain strict separation between deterministic statutory arithmetic and qualitative legal counsel.
   - **4-Part Descriptive Framing Formula**:
     1. *Statute*: "Under Section 86 of the Employment Rights Act 1996..."
     2. *Calculation*: "...statutory notice calculates to £11,923 based on length of continuous service."
     3. *Commercial Norm*: "In standard UK practice, employers routinely offer a capped contribution (typically £350 to £500+ plus VAT) directly to your solicitor upon completion."
     4. *Professional Handoff*: "Questions you may wish to explore with an SRA-regulated solicitor include how notice pay is structured and whether ex-gratia compensation applies."

---

## 3. Cognitive Load & Attention Principles

- **Intent-Matched First Screen**:
  - On calculator and tool routes, place the interactive inputs above the fold.
  - On informational guides, place the Answer-First summary box (40 to 60 words) above the fold, followed immediately by an inline interactive tool.
- **Zero Gating**: Always display the statutory calculation, tax split and fairness verdict freely, without requiring an email address or telephone number.
- **Progressive Disclosure**: Deliver the high-level verdict immediately. Provide granular statutory breakdowns and tax mechanics as the user scrolls or interacts.
- **Active State Persistence**: Never ask a user to re-enter data they have already given in an earlier tool or widget. Carry parameters forward via URL search params.
- **Content Scannability**: Never produce a "wall of text". Break content up with bullet points, structured comparison tables and visual callouts.

---

## 4. Tone by Context

- **Homepage**: Factual and calm. State what the tool does. Zero hype.
- **Calculator Labels**: Minimal. Label only. No explanatory copy inside the form itself.
- **Result (Below Typical Range)**: Honest without alarmism. *"Your offer may be below the typical range"* (not *"Your employer is underpaying you"*). Give the facts; let the solicitor interpret them.
- **Result (Within Typical Range)**: Reassuring but not dismissive. Still recommend independent advice because every case is unique.
- **Result (Above Typical Range)**: Positive and brief. Still recommend a solicitor confirms the structure and tax indemnities before signing.
- **OTP Verification Screen**: Functional and concise. One sentence of context. Zero enthusiasm or filler.
- **Error States**: Never technical, never blame the user. *"We couldn't send that email. Please check the address and try again."* Full stop.
- **For Solicitors Page**: Straightforward B2B. What leads look like, lead qualification rules, pricing and panel commitments.

---

## 5. Punctuation & Typography Rules

- **Full stops after standalone UI labels**: No (button text, field labels).
- **Full stops after body sentences**: Yes, always.
- **Commas before "and" in a list of three or more**: Yes (Oxford comma).
- **Colons to introduce a list**: Yes.
- **Semicolons**: Avoid. Use two separate sentences instead.
- **Quotation marks**: Single quotes in UI, double quotes in body copy.
- **En dashes in ranges**: Yes. "£350 to £750" is preferred over "£350-£750" in body copy.
- **No double-plus VAT typos**: Never write `£500+ + VAT` or `£350 to £750+ + VAT`. Write `£500 + VAT or higher` or `£350 to £750 + VAT`.
- **Em dashes**: Banned (see §2.1 for the audit-heading exemption).

---

## 6. High-Converting CTA Playbook

- **Calculator Submit**: `Calculate my estimate →`
- **Lead Form Submit**: `Get my free solicitor match →`
- **Homepage Banner**: `Check my offer now →`
- **For Solicitors**: `Apply to join our panel →`
- **Forbidden CTAs**: Never use "Submit", "Get started", "Click here" or "Learn more".
- **Enforcement gap**: `npm run audit:copy` flags only "Submit" and "Click Here". Check "Get started" and "Learn more" by hand (manual).

---

## 7. UI Brand Tokens

Verified against `tailwind.config.js` on 2026-12-19.

- **Navy**: `#0B1F3A` (`text-ink`, `bg-ink`)
- **Coral**: `#D9603B` (`bg-coral`, `border-coral`). Darker coral: `#A64120` (`text-coral-ink`).
- **Off-white / Paper**: `#F7F4EE` (`bg-paper`) / `#EFEAE0` (`bg-paper-2`)
- **Card**: `#FFFFFF` (`bg-card`)
- **Strict Brand Colour Rule**: **Never use green**.
