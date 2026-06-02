# AMS Gold Loan System — Questions to Confirm Before Build

**Date:** ___________  **Attendees:** ___________________________

These six points must be confirmed before we write the lifecycle and money-handling logic.
Each changes the numbers the system produces, so we need decisions, not approximations.
Reference: `LOAN_FLOW.md` (sections in brackets).

---

**1. Interest accrual basis** *(§6.3)*
Does interest accrue **stepped** (charged at each window's cumulative rate — e.g. 4% by day 7,
6% by day 14, 10% by day 30) or **pro-rata daily** (amount × rate × days/period)?
> ☐ Stepped (cumulative window)   ☐ Pro-rata daily   ☐ Other: ________________

**2. Redemption period columns** *(§6.2)*
Exactly which periods does each amount tier need? Current build has 7 / 14 / 30 / 90 days.
The meeting also mentioned 60 days and 1 year.
> Confirm set: ☐ 7 ☐ 14 ☐ 30 ☐ 60 ☐ 90 ☐ 365 days   Other: ________________

**3. Storage fees** *(§8)*
(a) Rate: **$10/day** or **1% of loan value**? Which applies, and is it per-branch?
(b) Start accruing from **day 0** or **from default (day 30)**?
> (a) ☐ $10/day   ☐ 1% of value   ☐ Per-branch: ____________
> (b) ☐ Day 0   ☐ Day 30

**4. Acquisition storage figure** *(§10.2)*
Confirmed: on acquisition the property is sold to a **different entity**; **no surplus** — the
remainder is booked as a **storage fee** (sale = principal + accrued interest + storage). One
decision remains: is storage the **pure balancing figure** (sale − principal − interest) or
computed **independently** ($10/day or 1%) with any difference reconciled?
> ☐ Balancing figure   ☐ Independent ($10/day or 1%) reconciled   ☐ Other: ________________

**5. Validity period** *(§3)*
Is the loan validity fixed at **90 days** for all loans, or **selectable per loan**? (Extensions
to 120 days were mentioned.)
> ☐ Fixed 90 days   ☐ Selectable per loan   ☐ Default 90, extendable

**6. Reporting averages** *(§13)*
Confirm the exact definitions:
- **Dollar average** = monthly interest ÷ total principal (e.g. $50,144 ÷ $1.111M = 4.51%/mo). ☐ Correct
- **Loan average** = ________________________________________________ (please define)

---

**Also confirmed at meeting (no action needed, listed for the record):**
- 5 statuses: Active / Default / Expired / Acquired / Completed
- Default transitions at day 29→30 (not day 31)
- Default loans highlighted yellow
- Payment allocation: interest first, overflow to principal; optional discount field
- After expiry: no further interest may be charged
- Deferred to a later phase: e-commerce / online orders, scrap-purchase rates, CashNet data migration

---
*Once 1–6 are answered, we begin the schema and lifecycle build per the gap list in §15.*
