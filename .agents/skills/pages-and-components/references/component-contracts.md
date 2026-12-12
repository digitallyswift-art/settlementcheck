# Component Map, Tokens & Shared Input Contracts

## 1. Component Map

| File | What it renders |
| :--- | :--- |
| `app/HomeClient.tsx` | Hero (pill + H1 + stats), How It Works, Trust, FAQ, CTA banner |
| `components/Calculator.tsx` | 6-field calculator card (salary, years, age, offer, reason, discrimination) |
| `components/LeadForm.tsx` | Lead capture form (first name, email, phone, contact time, consent) |
| `app/results/ResultsClient.tsx` | Verdict card, breakdown, discrimination flag, testimonial, lead form |
| `components/Nav.tsx` | Sticky nav, desktop links, mobile hamburger |
| `components/Footer.tsx` | Footer with statutory legal disclaimer |
| `components/FaqAccordion.tsx` | Accessible FAQ accordion (homepage and how-it-works page) |
| `components/PostcodeInput.tsx` | UK postcode lookup (`postcodes.io`); supports `id`, `variant` (`typeform` \| `boxed`), `initialValidLabel` |
| `app/for-solicitors/ForSolicitorsClient.tsx` | B2B solicitor panel sales page, sample statutory dossiers, and 2-step SRA registration wizard |
| `lib/calculations.ts` | `getVerdict()` - all calculator logic (do not duplicate) |

## 2. Alternating Background Tokens

```text
bg-paper      #F7F4EE  — Hero, about, how-it-works sections
bg-paper-2    #EFEAE0  — Stats bar, trust section, FAQ (with border-y border-rule)
bg-card       #FFFFFF  — Card interiors
#0B1F3A                — CTA banner (Navy)
```

## 3. Verdict Badge Theme

| Verdict | Background | Border | Badge Text |
| :--- | :--- | :--- | :--- |
| `BELOW_MINIMUM` | `crimson-tint` | `crimson` | Action recommended |
| `BELOW_TYPICAL` | `amber-tint` | `amber` | Worth reviewing |
| `WITHIN_RANGE` | `sage-tint` | `sage` | Looks reasonable |
| `ABOVE_TYPICAL` | `sage-tint` | `sage` | Strong offer |

## 4. Shared Input & Form Contracts

- **`PostcodeInput`**:
  - Use `variant="boxed"` inside standard card forms (`/for-solicitors/`) and `variant="typeform"` (default) inside Typeform slides (`/get-matched/`, `EmployeeLeadTypeform`).
  - Always pass `id` paired with `<label htmlFor="...">`, and pass `initialValidLabel` when mounting with a pre-validated postcode.
  - Keep `placeholder` concise (`e.g. M2 5PF`); never duplicate the example in helper text below the input.
  - Callback props (`onValidated`) are stored in refs internally to avoid infinite `postcodes.io` lookup loops.
- **Multi-Step Forms**: Wrap each step in `<form onSubmit>` with a `type="submit"` primary button, use `<fieldset>`/`<legend>` + `aria-pressed` for button option groups, and compute progress bar percentages from actual completed required fields.
