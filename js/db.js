/* =====================================================================
   db.js - THE ONLY FILE THAT TALKS TO THE DATABASE
   =====================================================================
   Every screen calls simple functions like:
       await db.list("tenants")
       await db.insert("payments", { amount: 2500, ... })
   This file decides WHERE that goes:
     - DEMO MODE (config.js empty): fake data kept in localStorage
     - LIVE MODE (config.js filled): your Supabase database

   Because both modes have the same functions, the screens don't care
   which one is running. That's how we "start with fake data, then
   connect to Supabase" without rewriting any screen.

   Every function is "async": it returns a Promise, so you must use
   `await` in front of it. (Forgetting `await` is the #1 beginner bug:
   you get a Promise object instead of your data.)
   ===================================================================== */

const DEMO_MODE =
  !SUPABASE_URL || !SUPABASE_ANON_KEY || SUPABASE_URL.includes("YOUR-PROJECT");

// Makes a random unique id (like the database's gen_random_uuid()).
function newId() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
}

// An error that carries a code, like real database errors do.
function dbError(message, code) {
  const e = new Error(message);
  e.code = code;
  return e;
}

/* ---------------------------------------------------------------------
   DEMO BACKEND (localStorage)
   --------------------------------------------------------------------- */
const DEMO_KEY = "rentapp_demo_v1";
const DEMO_LANDLORD_ID = "demo-landlord";

function demoLoad() {
  const saved = localStorage.getItem(DEMO_KEY);
  if (saved) return JSON.parse(saved);
  const fresh = makeDemoData();
  demoSave(fresh);
  return fresh;
}

function demoSave(data) {
  try {
    localStorage.setItem(DEMO_KEY, JSON.stringify(data));
  } catch (e) {
    throw dbError("This phone's storage is full. Delete some demo photos or reset the demo.", "storage_full");
  }
}

// Fake data, with dates calculated from TODAY so the demo always shows
// a mix of paid, due, overdue and expiring leases.
function makeDemoData() {
  const t = todayISO();
  const now = new Date().toISOString();
  const L = DEMO_LANDLORD_ID;
  const row = (extra) => ({ id: newId(), landlord_id: L, created_at: now, ...extra });

  const p1 = row({ name: "Kansenshi Flats", address: "Plot 12, Kanyanta Road", town: "Ndola" });
  const p2 = row({ name: "Northrise House", address: "45 Mutentemuko Road", town: "Ndola" });

  const u = [
    row({ property_id: p1.id, name: "Flat 1", monthly_rent: 2500 }),
    row({ property_id: p1.id, name: "Flat 2", monthly_rent: 2500 }),
    row({ property_id: p1.id, name: "Flat 3", monthly_rent: 3000 }),
    row({ property_id: p2.id, name: "Main House", monthly_rent: 4500 }),
    row({ property_id: p2.id, name: "Cottage", monthly_rent: 1800 }),
  ];

  const tn = [
    row({ full_name: "Mwila Banda", phone: "+260977123456", nrc_number: "123456/10/1", notes: "" }),
    row({ full_name: "Chanda Mulenga", phone: "+260966234567", nrc_number: "", notes: "" }),
    row({ full_name: "Thandiwe Phiri", phone: "+260955345678", nrc_number: "", notes: "Works night shift" }),
    row({ full_name: "Bwalya Tembo", phone: "+260761456789", nrc_number: "", notes: "" }),
  ];

  // start = months ago; endIn = days until lease end (null = no end)
  const lease = (tenant, unit, monthsAgo, endInDays) =>
    row({
      tenant_id: tenant.id,
      unit_id: unit.id,
      start_date: addMonths(t, -monthsAgo),
      end_date: endInDays === null ? null : addDays(t, endInDays),
      monthly_rent: unit.monthly_rent,
      deposit: unit.monthly_rent,
      status: "active",
    });

  const ls = [
    lease(tn[0], u[0], 5, 200),  // fully paid
    lease(tn[1], u[1], 4, 25),   // paid, lease ending soon
    lease(tn[2], u[2], 3, 300),  // overdue (missed last month)
    lease(tn[3], u[3], 6, null), // no end date, partly paid this month
  ];

  let receipt = 1000;
  const pay = (ls, paid_on, amount, method, reference) =>
    row({ lease_id: ls.id, tenant_id: ls.tenant_id, amount, paid_on, method, reference: reference || "", note: "", receipt_no: ++receipt });

  const pays = [];
  // Pay every month that has been charged so far
  const payAll = (l, method) => {
    for (const d of chargeDates(l, t)) pays.push(pay(l, d, l.monthly_rent, method, method === "cash" ? "" : "TXN" + Math.floor(Math.random() * 900000 + 100000)));
  };
  payAll(ls[0], "airtel_money");
  payAll(ls[1], "cash");
  // Thandiwe: paid all except the last 2 months
  chargeDates(ls[2], t).slice(0, -2).forEach((d) => pays.push(pay(ls[2], d, 3000, "mtn_momo", "MP" + d.replace(/-/g, ""))));
  // Bwalya: all but the latest month paid, then half of it
  const bd = chargeDates(ls[3], t);
  bd.slice(0, -1).forEach((d) => pays.push(pay(ls[3], d, 4500, "bank", "")));
  pays.push(pay(ls[3], t, 2250, "cash", ""));

  const repairs = [
    row({ unit_id: u[2].id, tenant_id: tn[2].id, title: "Leaking kitchen tap", description: "Water drips all night.", priority: "normal", status: "open", photo_path: null, resolved_at: null }),
    row({ unit_id: u[3].id, tenant_id: tn[3].id, title: "Broken window latch", description: "", priority: "urgent", status: "in_progress", photo_path: null, resolved_at: null }),
  ];

  const announcements = [
    row({ property_id: p1.id, title: "Water off on Saturday", message: "Dear tenants, NWASCO works will stop water supply on Saturday from 08:00 to 14:00. Please store water.", created_at: new Date(Date.now() - 3 * 86400000).toISOString() }),
  ];

  return {
    counters: { receipt },
    landlords: [{ id: L, full_name: "Demo Landlord", phone: "+260970000000", business_name: "Demo Properties", created_at: now }],
    properties: [p1, p2],
    units: u,
    tenants: tn,
    leases: ls,
    payments: pays,
    repair_requests: repairs,
    announcements,
  };
}

// Defaults the real database would fill in for us.
function demoDefaults(table, row, data) {
  const base = { id: newId(), landlord_id: DEMO_LANDLORD_ID, created_at: new Date().toISOString() };
  if (table === "payments") base.receipt_no = ++data.counters.receipt;
  if (table === "leases") base.status = "active";
  if (table === "repair_requests") Object.assign(base, { status: "open", priority: "normal", resolved_at: null });
  return { ...base, ...row };
}

// Copy objects so screens can't accidentally change stored data.
const clone = (x) => JSON.parse(JSON.stringify(x));

// Copies the rule "one active lease per unit" from schema.sql.
function demoCheckLease(data, lease) {
  if (lease.status !== "active") return;
  const clash = data.leases.find((l) => l.status === "active" && l.unit_id === lease.unit_id && l.id !== lease.id);
  if (clash) throw dbError("This unit already has an active lease.", "23505");
}

const demoBackend = {
  async list(table, filters = {}) {
    const data = demoLoad();
    return clone(data[table].filter((r) => Object.entries(filters).every(([k, v]) => r[k] === v)));
  },
  async get(table, id) {
    const found = demoLoad()[table].find((r) => r.id === id);
    if (!found) throw dbError("Record not found. It may have been deleted.", "not_found");
    return clone(found);
  },
  async insert(table, row) {
    const data = demoLoad();
    const full = demoDefaults(table, row, data);
    if (table === "leases") demoCheckLease(data, full);
    data[table].push(full);
    demoSave(data);
    return clone(full);
  },
  async update(table, id, patch) {
    const data = demoLoad();
    const r = data[table].find((x) => x.id === id);
    if (!r) throw dbError("Record not found. It may have been deleted.", "not_found");
    const merged = { ...r, ...patch };
    if (table === "leases") demoCheckLease(data, merged);
    Object.assign(r, patch);
    demoSave(data);
    return clone(r);
  },
  async remove(table, id) {
    const data = demoLoad();
    // Copy the database's "on delete restrict" rules
    const usedBy = {
      properties: [["units", "property_id"]],
      units: [["leases", "unit_id"], ["repair_requests", "unit_id"]],
      tenants: [["leases", "tenant_id"], ["payments", "tenant_id"]],
      leases: [["payments", "lease_id"]],
    }[table] || [];
    for (const [child, col] of usedBy) {
      if (data[child].some((c) => c[col] === id)) throw dbError("Still linked to other records.", "23503");
    }
    data[table] = data[table].filter((r) => r.id !== id);
    demoSave(data);
  },

  // ----- login (demo: always logged in as the demo landlord) -----
  async getUser() { return { id: DEMO_LANDLORD_ID, email: "demo@example.com" }; },
  async signIn() { return this.getUser(); },
  async signUp() { return { needsConfirmation: false }; },
  async signOut() {},
  async getProfile() { return this.get("landlords", DEMO_LANDLORD_ID); },

  // ----- photos (demo: stored inside localStorage as text) -----
  async uploadPhoto(blob) {
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);   // a "data:image/jpeg;base64,..." string
      reader.onerror = () => reject(dbError("Could not read the photo.", "photo"));
      reader.readAsDataURL(blob);
    });
  },
  async photoUrl(path) { return path; },
  async deletePhoto() {},

  resetDemo() { localStorage.removeItem(DEMO_KEY); },
};

/* ---------------------------------------------------------------------
   SUPABASE BACKEND (live)
   --------------------------------------------------------------------- */
let sb = null;   // the Supabase client (created only in live mode)
if (!DEMO_MODE) {
  // `supabase` is the global object from the <script> tag in each page.
  sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}

// Supabase returns { data, error }. This turns an error into a thrown
// exception, so screens can use normal try/catch.
function check({ data, error }) {
  if (error) throw error;
  return data;
}

const supabaseBackend = {
  async list(table, filters = {}) {
    let q = sb.from(table).select("*");
    for (const [k, v] of Object.entries(filters)) q = q.eq(k, v);
    // NOTE: Supabase returns max 1000 rows per request by default.
    // Plenty for 1-10 units (that's 8+ years of monthly payments).
    return check(await q.order("created_at", { ascending: true }));
  },
  async get(table, id) {
    // RLS means you only get the row if YOU own it.
    return check(await sb.from(table).select("*").eq("id", id).single());
  },
  async insert(table, row) {
    // We never send landlord_id: the database fills it from your login.
    return check(await sb.from(table).insert(row).select().single());
  },
  async update(table, id, patch) {
    return check(await sb.from(table).update(patch).eq("id", id).select().single());
  },
  async remove(table, id) {
    check(await sb.from(table).delete().eq("id", id));
  },

  // ----- login -----
  async getUser() {
    const { data } = await sb.auth.getSession();
    return data.session ? data.session.user : null;
  },
  async signIn(email, password) {
    return check(await sb.auth.signInWithPassword({ email, password })).user;
  },
  async signUp(email, password, fullName, phone) {
    // The password goes straight to Supabase over HTTPS. Supabase stores
    // only a HASH of it - nobody (not even you) can read the real password.
    const data = check(
      await sb.auth.signUp({ email, password, options: { data: { full_name: fullName, phone } } })
    );
    // If "Confirm email" is ON in Supabase, there's no session until the
    // landlord clicks the link in their email.
    return { needsConfirmation: !data.session };
  },
  async signOut() { await sb.auth.signOut(); },
  async getProfile() {
    const user = await this.getUser();
    return this.get("landlords", user.id);
  },

  // ----- photos (Supabase Storage, private bucket) -----
  async uploadPhoto(blob) {
    const user = await this.getUser();
    const path = `${user.id}/${newId()}.jpg`;   // the folder = your user id (see storage policies)
    check(await sb.storage.from("repair-photos").upload(path, blob, { contentType: "image/jpeg" }));
    return path;
  },
  async photoUrl(path) {
    // The bucket is private, so we ask for a temporary link (valid 1 hour).
    const data = check(await sb.storage.from("repair-photos").createSignedUrl(path, 3600));
    return data.signedUrl;
  },
  async deletePhoto(path) {
    await sb.storage.from("repair-photos").remove([path]);
  },

  resetDemo() {},
};

// The rest of the app only ever uses `db`.
const db = DEMO_MODE ? demoBackend : supabaseBackend;
db.isDemo = DEMO_MODE;
