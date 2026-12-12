---
name: calculator-and-data
description: >-
  Statutory calculation formulas, April 2026 caps, Supabase table schemas, and
  OTP verification pipeline for SettlementCheck. Do NOT use for running BVA
  boundary tests (use calculator-auditor) or HMRC PENP tax audits (use
  tax-compliance-auditor).
---

# SettlementCheck — Calculator & Data Layer Skill

Mathematical formulas, April 2026 statutory rates, and data-layer architecture.

For Supabase table definitions, RLS policies, and the 3-step OTP pipeline, read [Supabase Schema & OTP Verification Pipeline](./references/supabase-and-otp.md).

## 1. Statutory Rates (April 2026, SI 2026/310)

- **Weekly Pay Cap**: **£751** (GB, ERA 1996 s.227) / **£783** (NI, ER(NI)O 1996)
- **Age Multipliers**: `<22` = 0.5× | `22–40` = 1.0× | `41+` = 1.5× (20-year max service cap, ERA 1996 s.162)
- **Max Statutory Redundancy (GB)**: **£22,530** (20 × 1.5 × £751)
- **Unfair Dismissal Compensatory Cap**: **£123,543** (ERA 1996 s.124)
- **Tax Exemption Threshold**: **£30,000** (ITEPA 2003 s.403)
- **Statutory Notice**: `<1 mo` = 0 wks | `1 mo–2 yrs` = 1 wk | `2–12 yrs` = 1 wk/yr | `12+ yrs` = 12 wks
- **Worked Examples Rule**: Never hand-estimate statutory redundancy or tax splits in UI examples. Calculate exact age-band years at £751/week and treat contractual PILON as 100% taxable earnings under ITEPA 2003 s.402D.

## 2. Verdict Mathematical Engine (`lib/calculations.ts`)

```typescript
redundancyPay = weeklyPay × cappedYears × multiplier   // 0 if reason != redundancy
noticePay     = weeklyPay × noticeWeeks
minimum       = redundancyPay + noticePay
typicalLow    = Math.max(minimum × 1.5, monthSalary × 2)
typicalHigh   = Math.max(minimum × 4,   monthSalary × 6)

if (reason === 'redundancy' && offer < minimum) -> BELOW_MINIMUM
else if (offer < typicalLow)                    -> BELOW_TYPICAL
else if (offer >= typicalLow && offer <= typicalHigh) -> WITHIN_RANGE
else                                            -> ABOVE_TYPICAL

discriminationFlag = (discrimination === 'yes' || discrimination === 'not_sure')
```
