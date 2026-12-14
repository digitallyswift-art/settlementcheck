# Graph 2 Editorial Playbook (`editorial-playbook.md`)

> **Memory Type**: Procedural Memory (How to write high-converting, E-E-A-T UK guides).
> **Governance**: Updated via Auto-Digest PR from Loop 2 (Human PR Diff Learner) and Loop 3 (Day 28/60 Winners).
> **Token Budget**: <= 1,500 tokens. Compact when > 1,400 tokens.

## Core Structural Rules
1. **Answer-First Opening**: The first 2 sentences under the H1 must directly answer the employee's core question in plain UK English, citing the governing UK statute where applicable.
2. **Calm, Empathetic, Non-Alarmist Tone**: Readers are often stressed, under a 10-day ACAS consideration window, or facing redundancy/PIP. Write like a senior UK employment specialist speaking clearly — never salesy, never dramatic.
3. **Formatting & Punctuation**:
   - UK English spelling throughout (`solicitor`, `redundancy`, `tribunal`, `organisation`, `recognise`, `analyse`).
   - Zero em dashes (`—`). Use commas, colons, parentheses, or short sentences instead.
   - Short paragraphs (2–4 sentences max) with scannable H2/H3 hierarchy and bulleted checklists.
4. **High-Value Content Blocks (Required)**:
   - At least one **worked numeric example** or **3-column comparison table** grounded in April 2026 statutory rates (`lib/statutory-rates.ts`).
   - One `<EmbeddedCalculatorCard />` matched to the topic's primary calculator (`/calculator/`, `/redundancy-calculator/`, `/settlement-agreement-tax-calculator/`, `/penp-calculator/`, etc.).
   - Exactly **6 Answer-First FAQs** structured for `FAQPage` JSON-LD (40–75 words per answer, starting with a direct "Yes.", "No.", or concrete rule).
5. **Internal Linking**:
   - All internal links MUST use trailing slashes (e.g., `/calculator/`, `/guides/tax-free-settlement-30000/`).
   - Always format inline links as natural Markdown anchors (e.g., `[settlement agreement calculator](/calculator/)`, `[discrimination settlement agreements guide](/guides/discrimination-settlement-agreements/)`). NEVER write bare raw URL paths like `our /calculator/ section` in prose.
   - Link naturally to 2–3 sibling guides and 1 relevant calculator page.

## Learned Candidate Rules (From Human PR Diffs)
- **[2026-12-13 · Founder Preview Audit]**: Always render inline internal links as Markdown `[anchor text](/path/)` (never bare `/guides/.../` strings), enforce strict British `-ise/-ising/-ised` spellings (`formalising`, `categorised`, `recognised`), avoid banned buzzwords (`leverage`, `reach out`), and keep raw `title` to 32–38 chars so `title | SettlementCheck` renders under the 580px SERP guard.

- [2026-12-14 · Founder Preference (work-out-my-redundancy-pay)]: Avoid thin guides; include substantive worked UK examples and relevant inline internal links for the user's exact intent. Align embedded calculator headlines and CTAs to redundancy pay on redundancy guides, and never add filler "Refer to Act X, Section Y" callouts without substance.
