# Branded calculator for law firms: setup guide

**Written:** 2026-12-25

A firm adds the settlement calculator to its own website. There are two versions:

| Version | What visitors see | How to choose it |
|---|---|---|
| **Statutory only (default)** | Notice pay and statutory redundancy pay. No offer, range, verdict, or enquiry form | Leave `figures` out |
| **Full** | The above, plus how an offer compares with an illustrative range, and an optional enquiry form | Add `figures="full"` |

Use the statutory version for trials until the FCA question about the range is settled.

**Demos for sales calls:** `https://settlementcheck.co.uk/test-widget-statutory.html` (statutory only) and `https://settlementcheck.co.uk/test-widget.html` (full). Nothing entered there is sent.

---

## Before the first paying firm

- [ ] Regulatory solicitor's written view covers this licence as well as paid introductions (RAO art. 89G).
- [ ] Data processing agreement signed. The firm decides how enquiries are used, and Digitally Swift Ltd handles them on its behalf.
- [ ] Licence terms agreed: price, notice period, and what happens at the end.
- [ ] Privacy page updated to cover widget visitors.

## Set up a firm

1. Check the firm on the SRA register.
2. Add it to `solicitor_panel` with the email address that should receive enquiries.
   - Set `status` to `paused` if it is only buying the calculator. It will not be offered SettlementCheck enquiries.
   - Leave it `active` only if it has also joined the panel.
3. Copy the row's `id`. This is the firm's `partner-id`.

## Code for the firm's website

```html
<script src="https://settlementcheck.co.uk/widget.js" defer></script>

<settlement-check-calculator
  partner-id="PASTE-THE-FIRM-ID"
  primary-color="#1F4E79"
  logo-url="https://www.example-firm.co.uk/logo.png">
</settlement-check-calculator>
```

| Setting | What it does |
|---|---|
| `figures` | Leave out for statutory figures only. Set to `full` for the range, offer comparison, and enquiry form. |
| `partner-id` | Required for branding and enquiries. The firm's name is looked up from this. |
| `primary-color` | Button and accent colour. Pick one dark enough for white text. |
| `logo-url` | Optional. Must start with `https://`. Without it, the firm's name is shown. |
| `privacy-url` | The firm's privacy notice, linked beside the consent box. Must start with `https://`. The enquiry form stays hidden without it. Full version only. |
| `theme` | `light` (default) or `dark`. |
| `capture-leads` | Set to `false` to hide the enquiry form. Full version only: the statutory version never has one. |

If the firm's website uses a Content Security Policy, it must allow `https://settlementcheck.co.uk` for scripts, styles, and connections.

## Test before handover

1. Open the firm's page on a phone and complete the calculator.
2. Check the firm's name or logo appears at the top.
3. Full version with the form on: send a test enquiry and confirm that it reaches the firm's inbox, not junk.
4. Statutory version: check that no offer question, range, or form appears.

## What happens to the data

- Calculator answers stay in the visitor's browser unless they send an enquiry.
- An enquiry is emailed to the firm through Resend. It is not saved in the SettlementCheck database or offered to any other firm.
- The visitor's email address is not verified, and the email says so.
- Vercel hosts the service and Resend sends the email. Resend may keep a copy of sent emails for a limited period, so check your plan. List both as sub-processors in the data processing agreement, with any transfers outside the UK.
- If the email cannot be sent, the visitor is told to contact the firm directly. If it is accepted but later bounces, the visitor is not told. Check the firm's address before handover.

## Switch a firm off

Set its `status` to `suspended`. The calculator keeps working without the firm's name or an enquiry form. The firm should then remove the code.

## Limits

- Rates cover England, Scotland, and Wales. Northern Ireland is not supported.
- Changes to `widget.js` can take up to 8 days to reach every visitor, because browsers keep a copy. Release new statutory rates with this in mind.
