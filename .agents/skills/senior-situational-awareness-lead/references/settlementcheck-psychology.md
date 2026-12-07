# SettlementCheck Dual-Sided Psychology & Situational Reference

Use this reference alongside `SKILL.md` whenever evaluating conversion flows, copy, lead-triage logic, or solicitor panel strategy for `settlementcheck.co.uk`.

---

## Side A: UK Employee Psychology (B2C Conversion Target)

### 1. Situational Mindset at Arrival
* **Acute emotional state:** Many visitors have just been handed a settlement agreement, placed on a PIP, or told their role is at risk of redundancy today. They are often shocked, anxious about paying bills, and suspicious of both their employer and online legal sites.
* **Discrete mobile consumption:** Users frequently search and read on personal mobile devices during lunch breaks, commutes, or late at night. Long paragraphs, dense legal citations, or wide tables cause immediate drop-off.
* **Fear of tipping off HR:** Employees worry that entering their details will notify their employer, create a paper trail, or breach Section 111A / "without prejudice" confidentiality.

### 2. Core Defensive Reflexes
* **"What is the catch with 'free'?"** Employees assume solicitors cost £250+ per hour. Unqualified "free advice" claims feel too good to be true and trigger scam skepticism.
  * *Fix:* Explain the commercial norm accurately under `.agents/rules/brand-standards.md`: employers standardly provide a capped contribution (typically £350 to £500+ plus VAT) directly to the solicitor upon completion, while noting abortive work or negotiation beyond the cap depends on engagement terms.
* **"Are you going to spam me or sell my data?"** Asking for an email or phone number before showing the statutory calculation feels like a data trap.
  * *Fix:* Zero gating on the calculator and results verdict. Deliver full statutory clarity first, then offer the solicitor match as an optional next step.
* **Deadline panic vs revocation reality:** Employees either panic over a 48-hour HR deadline or wrongly assume they have an absolute legal right to 10 days.
  * *Fix:* Clarify that ACAS Code 4 recommends 10 calendar days as good practice, but under *Routledge v Grant* an employer can withdraw or set binding deadlines prior to acceptance. Urgency should be calm and factual, never alarmist.
* **Privilege & self-sabotage risk:** Stressed employees often want a template to email HR immediately.
  * *Fix:* Frame output as a *Solicitor Discussion Agenda* rather than a script to send HR, protecting legal privilege and staying within SRA Rule 5 boundaries.

### 3. Conversion Goal Alignment
To convert an employee into a verified lead (`Get my free solicitor match →`):
1. **Prove competence before asking for contact details** (accurate statutory baseline, PENP/tax split, and calm verdict).
2. **State explicitly what happens next** (one SRA-regulated solicitor contacts them confidentially, no obligation to instruct, employer never notified).
3. **Keep form friction proportional to intent** (carry calculator parameters forward via URL state so they never re-type salary, notice, or service length).

---

## Side B: Employment Law Solicitor Psychology (B2B Panel & Lead Economics)

### 1. Commercial Reality & Pain Points
* **Fee-cap compression:** Many employers still offer £350 to £500 + VAT as a legal fee contribution, which barely covers 1 to 1.5 hours of a senior employment solicitor's time for reviewing a 15-page agreement, advising on s.203(3) ERA 1996, and signing the Adviser's Certificate.
* **Abortive work risk:** Because the employer contribution is almost always payable *only upon completion* of the agreement, if an employee walks away or the deal collapses, the solicitor risks eating unbilled WIP unless their retainer covers abortive fees.
* **Lead quality & tyre-kickers:** Solicitors hate paying for or chasing leads where the user has no written offer yet, wants free general HR advice, has under 2 years' service with no discrimination angle, or expects a solicitor to double their payout on a £350 + VAT budget.
* **Time-poor decision makers:** Employment partners and fee earners live in 6-minute billing units and tribunal deadlines. Long B2B pitches or vague "AI legal tech" buzzwords get deleted immediately.

### 2. Core Defensive Reflexes
* **SRA regulatory exposure:** Solicitors are hyper-sensitive to the SRA Code of Conduct, referral/fee-sharing rules, and unauthorized practice risks. Any platform that sounds like it gives legal advice or takes an unlawful cut of damages triggers immediate rejection.
* **Territorial SLA & capacity stress:** Under a 15-minute SLA lock model, solicitors need clear, structured lead briefs upfront (offer amount, employer fee contribution, deadline, dismissal/exit context) so they can decide in 15 seconds whether to accept or pass.
* **Where the real margin is:** Routine sign-offs build volume, but solicitors value leads with **negotiation upside or higher fee potential** (e.g., senior executives, discrimination/whistleblowing/maternity indicators, unaddressed PENP errors, or offers well below statutory baseline).

---

## Informed Decision Matrix (Balancing Both Sides)

When making product, copy, or funnel decisions on `settlementcheck.co.uk`, test every change against both columns:

| Decision Area | Employee Needs (Conversion) | Solicitor Needs (Retention & Margin) | Balanced Situational Design |
| :--- | :--- | :--- | :--- |
| **Lead Form Fields** | Fast, low-friction, no re-typing | Offer status, deadline, fee cap, exit context | Pre-fill from calculator state; ask 1 to 2 lightweight triage qualifiers (e.g. written offer in hand? deadline?). |
| **Fee Messaging** | Reassurance they won't face a surprise £2,000 bill | Realistic expectations so clients don't demand free negotiation | State standard £350 to £500+ VAT employer contribution upon completion, plus clear caveat on scope beyond sign-off. |
| **Verdict Framing** | Calm clarity ("below typical range" vs "within range") | Clients who understand baseline vs discretionary uplift | Descriptive statutory baseline + clear "questions to discuss with a solicitor" agenda. |
| **B2B Panel Pitch** | N/A | Proof of pre-qualified, SRA-safe, ready-to-sign or high-upside leads | Lead with unit economics, structured lead brief preview, and zero-commitment pilot / capacity test. |
