# AMS Gold Loan — Complete Loan Journey & Process Specification

> **Purpose.** This is the canonical, single-source-of-truth spec for the loan lifecycle. It
> exists for two audiences: (1) AMS staff, as the operating procedure; (2) any AI/developer
> building or modifying the system, as the authoritative rule set — to prevent hallucinated or
> inconsistent behaviour. Where this document and code disagree, **this document wins** until it
> is formally amended.
>
> Source: client review meeting (loan process walkthrough) + SOP-RO-006 + Second-hand Dealers
> and Pawnbrokers Act 2003 (Qld).
>
> Status: **DRAFT for client approval.** Do not build status-transition or money-handling code
> against this until the client signs off the numbers in §3, §5, §6 and §8.

---

## 1. Glossary (terms used precisely throughout)

| Term | Definition |
|---|---|
| **Principal** | The amount advanced to the customer at loan creation. Never changes except by a principal repayment. |
| **LVR** | Loan-to-Value Ratio. Principal as a % of the item's assessed gold value. Default 70%, max 80%. Admin-configured. |
| **Spot price** | Live gold price per troy ounce (31.1035 g), from Castro Gold API (pending). Drives per-gram rates. |
| **Rate per gram** | `spot ÷ 31.1035 × purity%`. Per-carat payout rate. Admin-managed; auto-updates once API is live. |
| **Purity factor** | Fraction of fine gold by carat. 18k = 0.75, 22k = 0.9167, 24k = 0.9999, etc. |
| **Interest to date** | Total interest *accrued* on a loan since day 0. |
| **Monthly interest** | Interest *currently generated per month* at the loan's rate. |
| **Interest remaining** | Interest accrued but not yet paid. |
| **Principal remaining** | Principal not yet repaid. |
| **Storage fee** | Accrues on overdue/default loans: **$10/day OR 1% of loan value** (whichever the rate config selects). Auto-*calculated*, manually *applied*. |
| **Acquisition** | When an unredeemed loan's pledged property is taken into AMS stock for sale. |
| **Acquisition sale** | On acquisition the property is sold to a **different entity**. Sale value = principal + accrued interest + storage. **No surplus** — any remainder is booked as a storage fee. AMS shows **no profit**. |
| **Loan age** | Days since loan start date (day 0 = creation). |

---

## 2. Loan Status Model (5 statuses)

> ⚠️ **Change from current build:** the prototype uses `REDEEMED`; the client term is
> **COMPLETED**. Default transitions at **day 29→30**, not day 31. Update enum + cron.

| Status | Meaning | Entry condition |
|---|---|---|
| **ACTIVE** | Current loan, payments up to date | Created; or last payment keeps it current (no payment due within 30 days) |
| **DEFAULT** | Payment 30+ days overdue | Loan age reaches 30 days with required payment unmade (transition fires at day 29→30) |
| **EXPIRED** | Reached validity period without payment/extension | Loan age passes validity period (≥90 days, per Pawnbroking Act minimum) and not extended/paid |
| **ACQUIRED** | Property taken into AMS stock due to non-payment | Staff acquisition action after expiry |
| **COMPLETED** | Fully repaid and closed | Principal remaining = 0 and interest remaining = 0; loan redeemed |

### Visual rules
- **DEFAULT** loans highlighted **yellow** in all lists.
- Status badge colours: ACTIVE = green, DEFAULT = amber, EXPIRED = red, ACQUIRED = grey, COMPLETED = blue.

---

## 3. Loan Aging Timeline

```
Day 0 ───────────── Day 29/30 ───────────── Day 90 ───────────── Beyond 90
  │                     │                       │                      │
CREATE                DEFAULT                MINIMUM                EXPIRES
(ACTIVE)          (if not current)         VALIDITY             (if not extended
                                          (Pawn Act)              or paid)
```

- **Day 0–29:** ACTIVE (while payments current).
- **Day 29→30:** automatic transition to DEFAULT if the due payment is unmade. Storage fees begin accruing.
  - **Implementation note (June 2026):** the cron transitions a loan to DEFAULT when the **first unpaid interest period's due date (`periodEnd`) has passed** (`periodEnd <= now`), not 30 days after it. For the standard 30-day period this is day 30; for shorter selected periods (7/14d) it is correspondingly earlier. This keeps DEFAULT aligned with the same due date used for SMS escalation. (Previously the cron waited an extra 30-day grace beyond `periodEnd`, which delayed default and storage accrual — corrected.)
- **Day 90:** minimum loan validity per Pawnbroking Act. The earliest a loan may EXPIRE.
- **Beyond 90 days:** EXPIRES if not extended or paid. After expiry, **no further interest may be charged** (legal). The loan stays on the books until acquired or settled.
- **Partial payments while overdue:** loan **remains in DEFAULT** until *all* accrued amounts (interest + storage) are cleared. A partial payment does not return it to ACTIVE.

> **Open question for client:** confirm whether "validity period" is fixed at 90 days for all
> loans or selectable per loan (the meeting mentioned extensions to 120 days — handled in §9).

---

## 4. Loan Creation — Step by Step

1. **Select / register customer.** Search by surname, photo-ID number, or phone. KYC: name, address, phone, DOB, ID type, ID number, ID expiry. Age gate ≥17.
2. **Enter spot price.** Manual entry now (API pending). Once entered, **lock the price** for the duration of item entry. "Reload from API" button refetches; prices may be reloaded after 20 minutes of inactivity.
3. **Enter item(s).** For each item: type (e.g. gold ring), weight (g), carat/purity. For **non-metal items** (e.g. diamond ring): item type, weight, gold content, value, identification marks. Items must be tagged by type (yellow carat, diamond, etc.) before proceeding.
4. **Payout calculation** (see §5) — displayed as an explicit breakdown.
5. **Set loan terms.** LVR (default 70%, editable up to max 80%), repayment period, payment method (Cash <$10k, EFT default ≥$10k).
6. **Confirm interest** (auto from tier table, see §6) — staff confirms.
7. **Generate loan ticket** (pawn ticket PDF) + property register entry.

---

## 5. Payout Calculation (the verified method)

The payout is driven by **spot → per-gram rate → fine-gold weight → LVR**. Worked example from the
meeting (verified live, multiple times):

```
Item:        18 karat, 50 grams
Spot price:  $7,000 / troy oz (example figure)

Step 1  Purity factor (18k):        18 ÷ 24            = 0.75
Step 2  Fine gold weight:           50 g × 0.75        = 37.5 g
Step 3  Rate per gram (fine):       7000 ÷ 31.1035     ≈ $225.06 /g fine
        (per-gram on item weight:   168.81 /g          ← rate shown per gross gram)
Step 4  Gross gold value:           50 g × 168.81      ≈ $8,440   (= 37.5 g × 225.06)
Step 5  Loan payout @ 70% LVR:      8,440 × 0.70       ≈ $5,908
```

> **Two equivalent ways to express the per-gram rate — pick ONE and be consistent in the UI:**
> - **Per gross gram** (`spot ÷ 31.1035 × purity%`): the example's **$168.81/g** for 18k. Multiply by *total item weight*.
> - **Per fine gram** (`spot ÷ 31.1035`): multiply by *fine-gold weight* (weight × purity factor).
>
> Both give the same gold value. The current build stores the **per-gross-gram** rate per carat in
> `PayoutRate.ratePerGram` and multiplies by item weight. **Keep per-gross-gram** to match the
> meeting display.

**Formula (canonical):**
```
loanValue = Σ over items [ ratePerGram(carat) × weightGrams ] × (LVR ÷ 100)
```
where `ratePerGram(carat) = spot ÷ 31.1035 × (carat ÷ 24)`.

- **Rate per carat is admin-managed now**, auto-updated by the Castro Gold API later. Spot drives all per-carat rates.
- LVR is editable by staff up to the admin-set maximum, validated server-side.

---

## 6. Interest Rate Structure (tiered, the "10% / month" model)

Interest is **tiered by loan-amount range** and **by redemption period**. Each amount range has
multiple redemption-period columns. The headline monthly rate (e.g. 10%) is **built from
weekly sub-rates**, and the system display must make this unambiguous.

### 6.1 The cumulative-rate clarification (critical — caused confusion in the meeting)

For a 10%/month tier on a **$750** principal:

| Window | Sub-rate | Amount | Note |
|---|---|---|---|
| Days 1–7 (week 1) | 4% | $30 | Early-redemption discount window |
| Days 8–14 (week 2) | 6% **cumulative** | $45 total ( +$15 ) | **6% is the running total at day 14, NOT a second 4%+6%.** |
| Days 15–30 (rest of month) | → 10% | $75 total | Full month = 10% of $750 |

**Rule:** the percentages shown for each window are **cumulative-to-that-point**, not additive
weekly rates. By the end of the month the customer has accrued the full tier rate (10%). A
customer who **redeems early** pays only the cumulative rate for the window they redeem in
(e.g. redeem within 7 days → pay 4%; within 14 days → pay 6%).

> **UI requirement:** label these columns "rate if redeemed by day 7 / 14 / 30 / 90" — NOT
> "week 1 rate / week 2 rate". This is the source of the display confusion.

### 6.2 Tier table shape

- **Amount ranges:** e.g. $100–$300, $300–$1,000, … (admin-configurable; current seed uses
  minAmount thresholds).
- **Redemption periods per range:** the meeting mentioned **30 / 60 / 90 days / 1 year** AND the
  early windows **7 / 14**. Current build has 7 / 14 / 30 / 90.
  > **Open question for client:** confirm the exact set of period columns. Likely target:
  > early-redemption 7d & 14d + standard 30 / 60 / 90 / 365. **Schema change needed** if 60 &
  > 365 are added.

### 6.3 Interest accrual formula — CONFIRMED: pro-rata daily

> ✅ **Client confirmed (June 2026): interest accrues PRO-RATA DAILY**, not stepped.

```
dailyRate          = tierRate(amount, period) ÷ period      (period = the tier's day count)
accruedInterest    = principal × dailyRate × daysElapsed
                   = principal × tierRate(amount, period) × (daysElapsed ÷ period)
```
- `daysElapsed` runs from `startDate` to `min(today, expiryDate)`.
- **After EXPIRY: no further interest accrues** (legal cap) — `daysElapsed` is capped at the
  loan term.
- The chosen `period` (one of the redemption columns) sets the contracted rate; daily accrual
  is that rate scaled linearly by elapsed days.

**Redemption period columns — CONFIRMED: 7 / 14 / 30 / 60 / 90 / 365 days.**
(Prototype shipped with 7/14/30/90; **60 and 365 to be added** to the tier table, seed, admin
rate manager, loan form, and reports.)

---

## 7. Payment Processing & Allocation

A single payment can cover interest and/or principal. The receipt offers **two allocation
buckets**: **interest payment** and **principal reduction**.

### 7.1 Allocation rules
- **Interest first.** A payment pays down `interestRemaining` first.
- **Overflow to principal.** Any amount beyond interest due reduces `principalRemaining`.
  - Example: interest due $30, customer pays $50 → $30 to interest, $20 to principal.
  - Example: interest due $295, customer pays $500 → $295 to interest, $205 to principal.
- **Interest-only payment** is allowed (keeps loan current / extends).
- **Principal-only** allowed if interest already $0.

### 7.2 Discount (optional, on settlement/negotiation)
- A **discount field** is **optional** on the payment/settlement screen.
- Used when negotiating a payoff. Example: loan $4,220, interest due $295; customer negotiates
  $2,400 total; staff applies a **$100 discount** to reconcile the settlement.
- Discount is recorded, attributed to staff, and audit-logged.

### 7.3 Repayment mechanics
- **Methods:** Cash or bank transfer (EFT).
- **Reference numbers:** a ticket number is auto-generated for every transaction.
- **Receipt** shows: customer address + ID, property description (e.g. "yellow gold chain with
  flower pendant, 23 carat, 7.5 g"), contract terms, and the full repayment schedule with
  interest accrual over time.
- **COMPLETED** when both `interestRemaining = 0` and `principalRemaining = 0`.

---

## 8. Storage Fees — CONFIRMED: calculated, not applied by default

> ✅ **Client confirmed (June 2026):** storage fee = **whichever is HIGHER** of `1%` or `$10/day`.
> It is **always calculated and shown, but NOT applied** unless staff/admin explicitly choose to
> apply it. **Exception:** when a loan is **acquired and sold to another entity, storage IS
> applied automatically** (see §10).

```
storageFee = max( onePercentComponent , tenPerDayComponent )
```
- **Display everywhere, apply on demand:** the figure is visible on the loan, but `storageApplied`
  defaults to `false`. Staff/admin toggle **"Apply storage fee"** when needed (e.g. negotiated
  settlement); on acquisition it is forced `true`.
- **Acquisition makes it mandatory & exact** — there it equals the balancing figure
  `saleValue − (principal + accruedInterest)` (see §10.1).

> 🔶 **Two sub-details still to confirm with client (do not block build — using stated defaults):**
> 1. Is the comparison **per-day** (`max(1%·principal, $10)` charged each day) or **total**
>    (`max(1%·principal one-off, $10 × days)`)? **Assumed: total** — `max(0.01 × principal, 10 × days)`.
> 2. From which day does `$10/day` count — **day 0** or **default (day 30)**? **Assumed: from day 0.**

---

## 9. Loan Extensions & Modifications

All modifications are timestamped and attributed to staff (audit log).

- **Validity extension:** extend expiry beyond initial 90 days (e.g. 90 → 120 days).
- **Fixed interest rate:** apply a negotiated rate that overrides the standard tier for this loan.
- **Interest rate adjustment:** change the rate (e.g. 6% → 8%) via manual application.
- **Expiry rollback:** roll back an expiry date if set in error.
- **Extension requires interest paid:** to extend beyond the initial term, the customer must pay
  the interest due for the contracted period.

---

## 10. Acquisition Process (the "no surplus" rule)

When a loan is **EXPIRED and unredeemed**, staff acquire the property into stock and sell it
(to a **different entity** — e.g. GK Gold / scrap buyer).

### 10.1 The balancing rule
```
sale value  =  principal + accrued interest + storage fee
```
- The property is sold to a different entity at the scrap/retail rate.
- **There is NO surplus.** Any amount of the sale proceeds above (principal + accrued interest)
  is **booked as a storage fee** so that the equation balances exactly.
- AMS therefore shows **no profit** on an acquisition — the "extra" is absorbed as storage,
  not as gain and not held in a customer trust account.

> ⚠️ **Change from earlier draft:** previous wording said surplus goes to a customer **trust**
> account. The client has confirmed the model is **no surplus** — the remainder is recorded as a
> **storage fee**, and the sale is to a **different entity**. This supersedes the trust wording.

### 10.2 Worked example (from meeting — to be re-confirmed under the new rule)
```
Principal:              $4,000   (70% LVR on jewellery valued at $7,200)
Unpaid 3 months @ 7%/mo: $840    accrued interest
Property sold:          $6,480   (90% of value, to different entity)
                        ───────
Storage fee (balancing): $1,640  (= 6,480 − 4,000 − 840)
```
So: principal $4,000 + interest $840 + storage $1,640 = sale $6,480. No surplus remains.
> **Note:** confirm with the client whether storage is the **pure balancing figure** (as above)
> or computed independently ($10/day or 1% — see §8) with any difference reconciled. The
> *principle* is fixed (no surplus; remainder = storage; sold to different entity); the exact
> storage derivation must be confirmed before coding.

### 10.3 Acquisition jobs & melt/transit lifecycle — **CONFIRMED**
- Acquisition module identifies each acquired loan by a **Job ID** (the consignment note,
  falling back to `LOAN-<pledge#>` when no note is set).
- **Melt = the item is being sold** to a different entity at live scrap rate. Acquired loans
  move through a one-way transit pipeline:
  - **PENDING** → awaiting consignment (set automatically on acquisition).
  - **SENT** → sent for processing; an optional consignment note may be recorded here.
  - **SOLD** → completed sale.
- Managers/admins advance the status from the **Loan Acquisitions** section of the Loan
  Management dashboard (`PATCH /api/loans/[id]/transit`, MANAGER/ADMIN only, forward-only,
  audit-logged as `TRANSIT_CHANGE`). The acquire flow records `saleValue` and the auto-applied
  storage fee, both shown per row.
- **Job report:** Job ID, customer, acquired date, loaned amount, storage fee, sale value, melt status.
- **Non-metal items** (diamonds etc.) tracked in a separate inventory (deferred).

---

## 11. SMS Notifications

Automated, escalating, sent at configurable intervals based on loan age. Customers **cannot
reply**; they call, and staff log all communications as notes.

**5-stage escalation**, all keyed off the loan's **repay-or-extend due date** (the chosen
redemption-period end — the day after which the loan tips into DEFAULT). This mirrors the
legacy AGC cadence in the SMS history screen. Messages are personalised with the **branch
name + branch phone**; customers cannot reply — they call, and staff log communications as notes.

| Stage | Enum (`SmsType`) | When | Tone | Template |
|---|---|---|---|---|
| 1 | `SEVEN_DAYS_BEFORE` | **7 days before** due | Heads-up | `Heads up: Gold Loan #{n} from {branch} is due to be repaid or extended on {date} (7 days away). For queries call {phone}` |
| 2 | `THREE_DAYS_BEFORE` | **3 days before** due | Friendly | `Friendly reminder regarding Gold Loan #{n} from {branch} is due to be repaid or extended on {date}, for queries call {phone}` |
| 3 | `TWO_DAYS_AFTER` | **2 days after** due | Overdue | `Reminder {branch} Gold Loan #{n} is overdue and was to be repaid or extended on {date}, please call us on {phone} to discuss` |
| 4 | `FIVE_DAYS_AFTER` | **5 days after** due | DEFAULT | `{branch} Gold Loan #{n} is in DEFAULT and due for full repayment or extension 5 days ago on {date}, please call {phone} ASAP` |
| 5 | `TEN_DAYS_AFTER` | **10 days after** due | Warning | `WARNING {branch} Gold Loan #{n} in DEFAULT full repayment or extension due 10 days ago on {date}, call {phone} urgently` |

- `{n}` = pledge number, `{date}` = due date as "8th March", `{branch}`/`{phone}` from the loan's branch.
- Each stage fires **once** per loan (guarded against duplicate sends via `SmsLog`).
- The daily cron (`/api/cron/daily`) evaluates `daysUntilDue` / `daysOverdue` against the first
  unpaid interest charge's `periodEnd`. If the customer pays/extends, the due date moves and the
  remaining stages no longer trigger.
- Delivery tracking: `sent` / `delivered` status per message (Twilio status callback).
- **Open item:** intervals (7/3/-2/-5/-10) are currently constants in code; client may want them
  admin-configurable per branch — see §15 gap list.

---

## 12. Business Model Rules (constraints the system must enforce)

- Interest is earned **only during the contracted period** (typically 3 months).
- To extend beyond the term, the customer **must pay interest**.
- If the customer does nothing after expiry, the loan **stays on the books but accrues no further
  interest**.
- **No surplus on acquisition.** Property is sold to a different entity; any amount above
  (principal + accrued interest) is booked as a **storage fee** — never AMS profit, never trust.
- Branches (Melbourne, Brisbane) run the **same rate structure**.

---

## 13. Reporting Requirements (deferred build, spec only)

- **Active Loan Data Report:** live data, loans grouped by interest-rate tier (e.g. 2%, 2.2%, 4%,
  6%, 7%) with principal totals per tier.
  - Shows: total interest to date vs monthly interest; principal by tier; totals (e.g. 233
    active + 33 default); interest averages — **loan average** vs **dollar average**.
  - **Dollar average** = monthly interest ÷ total principal (e.g. $50,144 ÷ $1.111M = 4.51%/mo).
  - **Loan average** = simple mean of loan rates. *(Methodology to be confirmed with client.)*
- **Expired Loan Report:** capital tied up in non-acquired expired loans.
- **All reports export to Excel.**

---

## 14. State-Transition Diagram (Mermaid)

```mermaid
stateDiagram-v2
    [*] --> ACTIVE: Loan created (day 0)

    ACTIVE --> ACTIVE: Interest paid / stays current
    ACTIVE --> COMPLETED: Principal + interest fully repaid
    ACTIVE --> DEFAULT: Day 30, payment unmade\n(storage fees begin)

    DEFAULT --> DEFAULT: Partial payment\n(not fully cleared)
    DEFAULT --> ACTIVE: All accrued amounts cleared
    DEFAULT --> COMPLETED: Fully repaid
    DEFAULT --> EXPIRED: Reaches validity period (>=90d)\nnot extended/paid

    ACTIVE --> EXPIRED: Validity period passed\n(no payment/extension)

    EXPIRED --> COMPLETED: Customer settles (incl. storage)
    EXPIRED --> ACQUIRED: Property taken into stock\n(no further interest)

    ACQUIRED --> [*]: Sold to different entity

    COMPLETED --> [*]

    note right of EXPIRED
        After expiry: NO further
        interest may accrue (legal)
    end note
    note right of ACQUIRED
        Sale value = principal +
        accrued interest.
        No surplus: remainder
        booked as storage fee
    end note
```

---

## 15. Gap List vs Current Prototype (for the build backlog, after approval)

| Area | Current | Required | Type |
|---|---|---|---|
| Status enum | REDEEMED | COMPLETED; default at day 30 (not 31) | Schema + cron |
| Storage fees | none | $10/day or 1% of value, manual apply | New model + UI |
| Payment allocation | single repayment amount | interest/principal split + optional discount | Logic + UI |
| Interest periods | 7/14/30/90 | confirm + likely add 60d, 1yr | Schema (confirm) |
| Interest display | tier rates | label as cumulative "redeem-by-day-N" | UI |
| Acquisition reconciliation | basic surplus | no-surplus rule: sale = principal + interest + storage; remainder → storage fee; sold to different entity | Logic |
| Acquisition jobs | none | Job IDs grouping acquired loans + report | New model |
| Loan extensions | none | validity extend, fixed rate, expiry rollback | New fields + UI |
| SMS escalation | 4 fixed triggers | friendly/reminder/default/warning + notes | Re-map + notes |
| Reporting | basic ROI | tier-grouped active report, averages, Excel export | New |
| Non-metal items | gold only | type/weight/gold-content/value/marks | Schema |
| Spot API | manual | Castro Gold live feed, 20-min reload, lock | Integration |
| **Deferred:** e-commerce/online orders, scrap-purchase rates, CashNet data migration | — | separate phase | — |

---

## 16. Open Questions — RESOLVED (client sign-off June 2026)

1. ✅ **Interest accrual basis:** **pro-rata daily** — `principal × tierRate × (days ÷ period)`. (§6.3)
2. ✅ **Redemption period columns:** **7 / 14 / 30 / 60 / 90 / 365** days. (§6.2)
3. ✅ **Storage fee:** **higher of 1% or $10/day**, **calculated but not applied** unless staff/admin
   apply it; **auto-applied on acquisition**. (§8)
4. ✅ **Acquisition storage figure:** **pure balancing figure** — `saleValue − (principal + interest)`.
   No surplus; remainder booked as storage. (§10.1)
5. ✅ **Validity period:** **90 days, extendable**. (§3, §9)
6. ✅ **Melt / transit workflow:** applies at **ACQUIRED** stage; **"melt" = the item is being sold**
   to another entity. (§10.3)

🔶 **Minor sub-details still to confirm** (non-blocking, building on stated assumptions):
   - Storage comparison **per-day vs total** → assuming total `max(0.01·principal, 10·days)`.
   - `$10/day` counts from **day 0** (assumed) or default (day 30).
   - Reporting **per-loan average** exact definition (§13).

---

*Specification approved. Lifecycle/money code now follows the §16 resolutions.*
