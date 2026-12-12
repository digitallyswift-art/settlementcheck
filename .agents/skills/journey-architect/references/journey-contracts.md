# JourneyContext & Personalised Form Framing Contracts

## 1. Canonical `JourneyContext` Contract

Every transition (`Guide → Calculator → Results → Form` or `Guide → Review → Form`) must preserve user-supplied data and guide intent so a stressed employee **never has to re-enter information**:

- **URL Query Parameters (Canonical)**:
  - `salary` (number)
  - `years` / `yearsNum` (number — also accept legacy `tenure` on ingress)
  - `months` / `monthsNum` (number)
  - `age` (number)
  - `offer` (number)
  - `reason` (canonical dispute reason — also accept legacy `dispute` on ingress)
  - `discrimination` (`yes` | `no`)
  - `jurisdiction` (`GB` | `NI`)
  - `sourceGuide` (guide slug, e.g. `pip-settlement`, `tax-free-settlement-30000`)
- **Rule**: Any embedded guide widget (`EmbeddedCalculatorCard`, `StickyMobileCta`, `ReviewCallout`, `InteractiveToolHook`) must pass `reason` and `sourceGuide` when linking into `/calculator/`, `/get-matched/`, or `/settlement-agreement-review/`.

## 2. Personalised Framing Layer (`guideTopic × verdict × hasOffer`)

Keep the form structure identical across routes, while adapting the **headline, reassurance bullet, pre-filled context pill, and CTA** to match what the user just read and calculated:

- **`BELOW_MINIMUM`**: Highlight exact £ shortfall vs calculated statutory baseline → *"Review this £X gap with a solicitor →"*
- **`BELOW_TYPICAL`**: Highlight illustrative range gap & tax-free split → *"Explore your options with a solicitor →"*
- **`WITHIN_RANGE` / `ABOVE_TYPICAL`**: Highlight 24–48h s.203(3) statutory sign-off, £30k tax split, and restrictive covenants → *"Arrange your s.203(3) solicitor review →"*
- **`offer === 0` (Pre-Offer)**: Highlight preparation before formal terms arrive → *"Save baseline & request solicitor review →"*

### Topic Overlays (when arriving from a guide)
- `pip` → Notice pay, PILON, and performance-exit terms
- `discrimination` / `maternity` / `whistleblowing` → Potential uncapped Equality Act / statutory claims & UK GDPR Art. 9 protection
- `tax` / `pilon` → £30,000 ITEPA 2003 s.403 exemption & PENP s.402D split
- `draft_review` → s.203(3) ERA 1996 independent advice & fee contribution check
