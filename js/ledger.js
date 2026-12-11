/* =====================================================================
   ledger.js - DATES AND RENT CALCULATIONS (no database code here)
   =====================================================================
   Keeping the maths in one file means every screen calculates balances
   the SAME way. If a balance looks wrong, this is the only place to look.

   DATES: we store dates as text "YYYY-MM-DD" (e.g. "2026-03-05").
   A nice trick: in this format, normal text comparison also compares
   dates correctly:  "2026-03-05" < "2026-11-01"  is true.

   HOW RENT IS CHARGED:
   A lease starting on 5 March with rent K 2,500 charges K 2,500 on
   5 Mar, 5 Apr, 5 May ... (every month on the same day).
   balance = everything charged so far - everything paid so far.
   ===================================================================== */

// Days a tenant can be late before we call them "Overdue" (not just "Due").
const GRACE_DAYS = 5;
// Leases ending within this many days show up as "expiring soon".
const EXPIRY_WARNING_DAYS = 60;

// ---------- Date helpers ----------

// "2026-03-05" -> Date object at LOCAL midnight.
// (Common mistake: new Date("2026-03-05") treats the text as UTC, which
//  can show the wrong day in some time zones. We avoid that here.)
function parseDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

// Date object -> "2026-03-05"
function toISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// Today's date as "YYYY-MM-DD" on the phone's clock.
function todayISO() {
  return toISO(new Date());
}

// Add (or subtract, with a negative n) days to a date string.
function addDays(iso, n) {
  const d = parseDate(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

// Add months, keeping the same day where possible.
// 31 Jan + 1 month -> 28/29 Feb (the last day), not 3 March.
function addMonths(iso, n) {
  const start = parseDate(iso);
  const day = start.getDate();
  const target = new Date(start.getFullYear(), start.getMonth() + n, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, lastDay));
  return toISO(target);
}

// Whole days from date a to date b (b - a). Negative if b is earlier.
function daysBetween(aIso, bIso) {
  const [ay, am, ad] = aIso.split("-").map(Number);
  const [by, bm, bd] = bIso.split("-").map(Number);
  // Date.UTC avoids daylight-saving surprises when counting days.
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
}

// Round money to 2 decimals (avoids 0.1 + 0.2 = 0.30000000000000004).
function round2(n) {
  return Math.round(Number(n) * 100) / 100;
}

// ---------- Rent calculations ----------

// Every date rent was charged for this lease, up to and including asOf.
// Charging stops at end_date only when the lease has been ENDED.
// (If a lease date passes but the tenant is still living there, rent continues.)
function chargeDates(lease, asOf) {
  const dates = [];
  for (let n = 0; n < 1200; n++) {          // 1200 months = safety limit
    const d = addMonths(lease.start_date, n);
    if (d > asOf) break;
    if (lease.status === "ended" && lease.end_date && d >= lease.end_date) break;
    dates.push(d);
  }
  return dates;
}

// The full rent picture for a tenant.
// leases   = one lease, or ALL of a tenant's leases (e.g. an old lease
//            plus a renewal at a new rent). Old debts or credit carry over.
// payments = all payments (we pick out the ones for these leases).
function leaseLedger(leases, payments, asOf = todayISO()) {
  if (!Array.isArray(leases)) leases = [leases];
  const leaseIds = new Set(leases.map((l) => l.id));
  const active = leases.find((l) => l.status === "active");
  const rent = Number((active || leases[leases.length - 1] || {}).monthly_rent || 0);

  const myPayments = payments
    .filter((p) => leaseIds.has(p.lease_id) && p.paid_on <= asOf)
    .sort((a, b) => (a.paid_on < b.paid_on ? -1 : 1));
  const paid = round2(myPayments.reduce((sum, p) => sum + Number(p.amount), 0));

  // Every rent charge from every lease: [{ date, amount }], oldest first
  const charges = leases
    .flatMap((l) => chargeDates(l, asOf).map((date) => ({ date, amount: Number(l.monthly_rent) })))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  const total = (list) => round2(list.reduce((sum, c) => sum + c.amount, 0));

  const charged = total(charges);
  // What should have been paid by GRACE_DAYS ago:
  const graceDate = addDays(asOf, -GRACE_DAYS);
  const chargedPastGrace = total(charges.filter((c) => c.date <= graceDate));
  const balance = round2(charged - paid);   // positive = tenant owes, negative = credit

  // Status the landlord sees
  let status = "paid";
  if (paid < chargedPastGrace) status = "overdue";
  else if (paid < charged) status = "due";

  // Oldest charge that is not fully paid (to show "X days late")
  let oldestUnpaid = null;
  let running = 0;
  for (const c of charges) {
    running += c.amount;
    if (running > paid + 0.001) { oldestUnpaid = c.date; break; }
  }

  // Next date rent will be charged (only if there's an active lease)
  const nextDue = active ? addMonths(active.start_date, chargeDates(active, asOf).length) : null;

  return {
    rent,
    paid,
    charged,
    balance,
    status,                                   // "paid" | "due" | "overdue"
    oldestUnpaid,
    daysLate: oldestUnpaid ? daysBetween(oldestUnpaid, asOf) : 0,
    nextDue,
    payments: myPayments,
  };
}

// Is this lease ending soon? Returns { state, daysLeft }.
// state: "none" (no end date), "ok", "soon", "expired"
function leaseExpiry(lease, asOf = todayISO()) {
  if (!lease.end_date || lease.status !== "active") return { state: "none", daysLeft: null };
  const daysLeft = daysBetween(asOf, lease.end_date);
  if (daysLeft < 0) return { state: "expired", daysLeft };
  if (daysLeft <= EXPIRY_WARNING_DAYS) return { state: "soon", daysLeft };
  return { state: "ok", daysLeft };
}

// Rent charged INSIDE one month ("2026-03") for a lease - used by reports.
function chargedInMonth(lease, month) {
  const monthEnd = addDays(addMonths(month + "-01", 1), -1);
  return round2(
    chargeDates(lease, monthEnd).filter((d) => d.startsWith(month)).length * Number(lease.monthly_rent)
  );
}
