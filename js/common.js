/* =====================================================================
   common.js - SHARED HELPERS USED BY EVERY SCREEN
   =====================================================================
   - icons (small SVG drawings, no image downloads = fast on slow data)
   - top bar, bottom tab bar
   - login check
   - formatting money (Kwacha) and dates
   - form validation and error messages
   - loading all data and joining it together
   ===================================================================== */

// ---------- Icons ----------
// Each icon is SVG "path" code. SVG is tiny text, so it loads instantly.
const ICON_PATHS = {
  back: '<path d="M15 18l-6-6 6-6"/>',
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10h13V10"/><path d="M10 20v-5h4v5"/>',
  payments: '<rect x="2.5" y="6" width="19" height="12.5" rx="2.5"/><circle cx="12" cy="12.25" r="2.6"/><path d="M6 9.5h.01M18 15h.01"/>',
  tenants: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.7a3.4 3.4 0 0 1 0 6.6"/><path d="M18 14.4c2 .8 3.5 2.6 3.5 5.6"/>',
  repairs: '<path d="M14.5 5.5a4.5 4.5 0 0 0 5.6 5.9L12 19.5a2.1 2.1 0 0 1-3-3l8.1-8.1"/><path d="M14.5 5.5 17 8"/><path d="M4 4l5 5"/><path d="M3 7l4-4"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  property: '<path d="M4 21V6l8-3 8 3v15"/><path d="M2 21h20"/><path d="M9 9h1M14 9h1M9 13h1M14 13h1M10 21v-4h4v4"/>',
  units: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
  addTenant: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M19 8v6M16 11h6"/>',
  lease: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M12 13.5v3l2 1"/>',
  megaphone: '<path d="M3.5 10v4a1 1 0 0 0 1 1H7l7 4V5L7 9H4.5a1 1 0 0 0-1 1z"/><path d="M17.5 9a4 4 0 0 1 0 6"/><path d="M7 15l1.5 5"/>',
  reports: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  alert: '<path d="M12 3 2 20.5h20z"/><path d="M12 10v4.5M12 17.5h.01"/>',
  share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.5M8.2 13.2l7.6 4.5"/>',
  print: '<path d="M7 8V3h10v5"/><rect x="3" y="8" width="18" height="9" rx="2"/><path d="M7 14h10v7H7z"/>',
  camera: '<path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h2L9 3.5h6L16.5 6h2A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/><circle cx="12" cy="13" r="3.5"/>',
  logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l-5-5 5-5M5 12h11"/>',
  chevron: '<path d="M9 6l6 6-6 6"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  book: '<path d="M4 4h12a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4z"/><path d="M8 9h8M8 13h6"/>',
  bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  phone: '<path d="M5 3.5h3.5l1.5 4.5-2.2 1.4a11 11 0 0 0 4.8 4.8l1.4-2.2 4.5 1.5V17a2 2 0 0 1-2 2A15.5 15.5 0 0 1 3 5.5a2 2 0 0 1 2-2z"/>',
};

// Returns the <svg> HTML for an icon name.
function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ""}</svg>`;
}

// ---------- Safety: escaping text ----------
// ALWAYS pass user-typed text through esc() before putting it into
// innerHTML. If a tenant's name were  <img src=x onerror=alert(1)>
// it would run as code otherwise. This attack is called XSS.
function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// Shortcut for document.querySelector
const $ = (selector, parent = document) => parent.querySelector(selector);

// ---------- Formatting ----------

// 2500 -> "K 2,500.00"
function formatK(amount) {
  const n = Number(amount) || 0;
  const sign = n < 0 ? "-" : "";
  return sign + "K " + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// "2026-03-05" -> "5 Mar 2026"
function formatDate(iso) {
  if (!iso) return "—";
  // A full timestamp like "2026-03-05T21:30:00Z" is in UTC: convert it to
  // the phone's own date first (Zambia is 2 hours ahead of UTC).
  if (iso.length > 10) iso = toISO(new Date(iso));
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

// "2026-03" -> "March 2026"
function formatMonth(ym) {
  const [y, m] = ym.split("-").map(Number);
  return `${MONTHS_LONG[m - 1]} ${y}`;
}

const METHOD_LABELS = {
  cash: "Cash",
  airtel_money: "Airtel Money",
  mtn_momo: "MTN MoMo",
  zamtel_kwacha: "Zamtel Kwacha",
  bank: "Bank transfer",
};

const STATUS_LABELS = { paid: "Paid up", due: "Due", overdue: "Overdue" };
const REPAIR_STATUS_LABELS = { open: "Open", in_progress: "In progress", done: "Done" };
const PRIORITY_LABELS = { low: "Low", normal: "Normal", urgent: "Urgent" };

// "RCP-001001"
function receiptNumber(n) {
  return "RCP-" + String(n).padStart(6, "0");
}

// ---------- Zambian phone numbers ----------
// Accepts 0977 123 456, 977123456, +260 977 123 456, 260977123456.
// Returns "+260977123456", or null if it isn't a valid Zambian mobile.
function normalisePhone(text) {
  const digits = String(text).replace(/[\s\-()]/g, "");
  const match = digits.match(/^(?:\+?260|0)?([79]\d{8})$/);
  return match ? "+260" + match[1] : null;
}

// "+260977123456" -> "0977 123 456" (easier to read)
function formatPhone(p) {
  if (!p) return "";
  const m = String(p).match(/^\+260(\d{3})(\d{3})(\d{3})$/);
  return m ? `0${m[1]} ${m[2]} ${m[3]}` : p;
}

// ---------- Layout: top bar and tab bar ----------

// Draws the top bar: [back]  Title  [home]
// dark = true gives the green version (used on Record payment)
function renderTopBar(title, backUrl, dark = false) {
  const bar = document.createElement("header");
  bar.className = "topbar" + (dark ? " dark" : "");
  bar.innerHTML = `
    ${backUrl ? `<a class="icon-btn" href="${backUrl}" aria-label="Back">${icon("back")}</a>` : `<span class="icon-btn-space"></span>`}
    <h1>${esc(title)}</h1>
    <a class="icon-btn" href="index.html" aria-label="Home">${icon("home")}</a>`;
  document.body.prepend(bar);
}

// Draws the bottom tab bar and highlights the current tab.
function renderTabBar(active) {
  const tabs = [
    ["home", "Rent book", "index.html", "book"],
    ["payments", "Payments", "payments.html", "payments"],
    ["tenants", "Tenants", "tenants.html", "tenants"],
    ["repairs", "Repairs", "repairs.html", "repairs"],
    ["more", "More", "more.html", "more"],
  ];
  const nav = document.createElement("nav");
  nav.className = "tabbar";
  nav.innerHTML = tabs
    .map(([key, label, href, ic]) =>
      `<a href="${href}" class="${key === active ? "active" : ""}" ${key === active ? 'aria-current="page"' : ""}>${icon(ic)}<span>${label}</span></a>`)
    .join("");
  document.body.append(nav);
  document.body.classList.add("has-tabbar");
}

// Every screen calls this first.
//   title:  text in the top bar
//   back:   where the back arrow goes (leave out for none)
//   tab:    which bottom tab to highlight (leave out = no tab bar)
// It also checks the user is logged in; if not, sends them to login.
async function startPage({ title, back, tab, topbar = true, dark = false }) {
  if (topbar) renderTopBar(title, back, dark);
  if (tab) renderTabBar(tab);
  if (db.isDemo) {
    const banner = document.createElement("div");
    banner.className = "demo-banner";
    banner.textContent = "Demo mode · fake data saved on this device only";
    // A page can choose where the banner goes with <div id="demo-slot">
    const slot = $("#demo-slot");
    slot ? slot.append(banner) : $("main").prepend(banner);
  }
  const user = await db.getUser();
  if (!user) {
    location.replace("login.html");
    // Stop the rest of the page script from running.
    throw new Error("Not logged in");
  }
  return user;
}

// ---------- Messages ----------

// Turns technical errors into messages a landlord understands.
function friendlyError(err) {
  console.error(err);   // the full technical error is still in the Console (F12)
  if (!navigator.onLine || /fetch|network/i.test(err?.message || "")) {
    return "No internet connection. Check your data or Wi-Fi and try again.";
  }
  if (err?.code === "23505") return "This unit already has an active lease. End the old lease first.";
  if (err?.code === "23503") return "This can't be deleted because other records still use it.";
  if (err?.code === "PGRST116") return "Record not found. It may have been deleted.";
  return err?.message || "Something went wrong. Please try again.";
}

// Shows a red (or green) message box at the top of the page content.
function showMessage(text, type = "error") {
  let box = $("#page-message");
  if (!box) {
    box = document.createElement("div");
    box.id = "page-message";
    box.setAttribute("role", "alert");
    $("main").prepend(box);
  }
  box.className = "message " + type;
  box.textContent = text;
  box.hidden = false;
  box.scrollIntoView({ behavior: "smooth", block: "center" });
}

// Small pop-up at the bottom that disappears after 3 seconds.
function toast(text) {
  const t = document.createElement("div");
  t.className = "toast";
  t.textContent = text;
  document.body.append(t);
  setTimeout(() => t.remove(), 3000);
}

// Shows a toast on the NEXT page (e.g. "Payment saved" after redirect).
function toastAfterRedirect(text) {
  sessionStorage.setItem("pending_toast", text);
}
window.addEventListener("DOMContentLoaded", () => {
  const pending = sessionStorage.getItem("pending_toast");
  if (pending) {
    sessionStorage.removeItem("pending_toast");
    toast(pending);
  }
});

// ---------- Form validation ----------
// Each input sits in <div class="field"> with a <p class="error"> under it.

function setFieldError(input, message) {
  const field = input.closest(".field");
  input.classList.add("invalid");
  input.setAttribute("aria-invalid", "true");
  const p = field.querySelector(".error");
  if (p) p.textContent = message;
}

function clearFieldErrors(form) {
  form.querySelectorAll(".invalid").forEach((el) => {
    el.classList.remove("invalid");
    el.removeAttribute("aria-invalid");
  });
  form.querySelectorAll(".error").forEach((p) => (p.textContent = ""));
  const box = $("#page-message");
  if (box) box.hidden = true;
}

// Moves the cursor to the first wrong field so the user sees it.
function focusFirstError(form) {
  const first = form.querySelector(".invalid");
  if (first) {
    first.focus();
    first.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

// Checks a money amount. Returns an error message, or "" if fine.
function moneyError(value, { allowZero = false } = {}) {
  if (value === "" || value === null) return "Enter an amount.";
  const n = Number(value);
  if (Number.isNaN(n)) return "Enter numbers only, e.g. 2500.";
  if (n < 0 || (!allowZero && n === 0)) return allowZero ? "Amount can't be negative." : "Amount must be more than K 0.";
  if (n > 10000000) return "That amount is too large. Check for extra zeros.";
  // A regular expression: digits, then optionally a dot and 1-2 digits.
  if (!/^\d+(\.\d{1,2})?$/.test(String(value).trim())) return "Use at most 2 decimal places (ngwee).";
  return "";
}

// Disables the submit button while saving, so a double-tap can't save
// the same payment twice (a very common real-world bug!).
function setSaving(button, saving, label = "Saving...") {
  if (saving) {
    button.dataset.label = button.textContent;
    button.textContent = label;
    button.disabled = true;
  } else {
    button.textContent = button.dataset.label || button.textContent;
    button.disabled = false;
  }
}

// ---------- Sharing (receipts, reminders, announcements) ----------
// Uses the phone's share menu (WhatsApp, SMS, etc.) when available,
// otherwise copies the text so the landlord can paste it.
async function shareText(title, text) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text });
      return;
    } catch (e) {
      if (e.name === "AbortError") return;   // user closed the share menu
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    toast("Copied. Paste it into WhatsApp or SMS.");
  } catch {
    window.prompt("Copy this text:", text);
  }
}

// ---------- Loading data ----------
// Small landlords have little data, so we load everything at once and
// join it in JavaScript. One trip to the internet instead of many.
async function loadAll() {
  const [properties, units, tenants, leases, payments] = await Promise.all([
    db.list("properties"),
    db.list("units"),
    db.list("tenants"),
    db.list("leases"),
    db.list("payments"),
  ]);
  // "byId" maps let us find things instantly: propertyById[id]
  const byId = (rows) => Object.fromEntries(rows.map((r) => [r.id, r]));
  const activeLeases = leases.filter((l) => l.status === "active");
  return {
    properties, units, tenants, leases, payments, activeLeases,
    propertyById: byId(properties),
    unitById: byId(units),
    tenantById: byId(tenants),
    leaseById: byId(leases),
    activeLeaseByUnit: Object.fromEntries(activeLeases.map((l) => [l.unit_id, l])),
    activeLeaseByTenant: Object.fromEntries(activeLeases.map((l) => [l.tenant_id, l])),
  };
}

// All leases of one tenant (old ones and the current one)
function tenantLeases(data, tenantId) {
  return data.leases.filter((l) => l.tenant_id === tenantId);
}

// A tenant's balance/status across all their leases (see ledger.js)
function tenantLedger(data, tenantId, asOf = todayISO()) {
  return leaseLedger(tenantLeases(data, tenantId), data.payments, asOf);
}

// "Flat 1 · Kansenshi Flats"
function unitLabel(data, unitId) {
  const unit = data.unitById[unitId];
  if (!unit) return "Unknown unit";
  const prop = data.propertyById[unit.property_id];
  return `${unit.name} · ${prop ? prop.name : ""}`;
}

// Reads ?id=... from the page address.
function getParam(name) {
  return new URLSearchParams(location.search).get(name);
}

// A coloured status label, e.g. <span class="badge overdue">Overdue</span>
function badge(text, kind) {
  return `<span class="badge ${kind}">${esc(text)}</span>`;
}

// ---------- Drawings from the design (plain SVG, no image downloads) ----------

// "Mwila Banda" -> "MB" (for the round name badges)
function initials(name) {
  return String(name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
}

// The round red "PAID" rubber stamp. ringText goes around the edge.
// The id must be unique on the page, so each stamp gets a random one.
function stampSVG(ringText, className = "stamp-svg") {
  const id = "ring" + Math.random().toString(36).slice(2, 8);
  return `<svg class="${className}" role="img" aria-label="Paid stamp" viewBox="0 0 200 200">
    <defs><path id="${id}" d="M100 100 m-74 0 a74 74 0 1 1 148 0 a74 74 0 1 1 -148 0"/></defs>
    <circle cx="100" cy="100" r="94" fill="none" stroke="#C8462E" stroke-width="5"/>
    <circle cx="100" cy="100" r="56" fill="none" stroke="#C8462E" stroke-width="3"/>
    <text font-family="IBM Plex Mono, monospace" font-size="15" font-weight="600" letter-spacing="3" fill="#C8462E"><textPath href="#${id}">${esc(ringText)}</textPath></text>
    <text x="100" y="112" text-anchor="middle" font-family="DM Serif Display, serif" font-size="38" fill="#C8462E">PAID</text>
  </svg>`;
}

// The little house with the copper tin roof and water tank
function houseSVG(className = "house") {
  return `<svg class="${className}" role="img" aria-label="Illustration of a house" viewBox="0 0 560 470">
    <circle cx="410" cy="130" r="92" fill="#EBC9A0"/>
    <rect x="470" y="150" width="58" height="62" rx="6" fill="#F7F1E3" stroke="#1F3D2B" stroke-width="7"/>
    <path d="M474 212 L474 440 M524 212 L524 440" stroke="#1F3D2B" stroke-width="7"/>
    <rect x="60" y="210" width="390" height="230" fill="#F7F1E3" stroke="#1F3D2B" stroke-width="8"/>
    <path d="M30 220 L255 70 L480 220 Z" fill="#B8692E" stroke="#1F3D2B" stroke-width="8" stroke-linejoin="round"/>
    <rect x="215" y="300" width="80" height="140" fill="#C8462E" stroke="#1F3D2B" stroke-width="8"/>
    <rect x="95" y="270" width="88" height="78" fill="#1F3D2B"/>
    <path d="M124 270 L124 348 M154 270 L154 348 M95 309 L183 309" stroke="#EBC9A0" stroke-width="5"/>
    <rect x="330" y="270" width="88" height="78" fill="#1F3D2B"/>
    <path d="M359 270 L359 348 M389 270 L389 348 M330 309 L418 309" stroke="#EBC9A0" stroke-width="5"/>
    <path d="M0 440 L560 440" stroke="#1F3D2B" stroke-width="8"/>
  </svg>`;
}

// "K2,500" short money for big headings (no decimals when whole kwacha)
function formatKShort(amount) {
  const n = Number(amount) || 0;
  const whole = Math.round(n * 100) % 100 === 0;
  return (n < 0 ? "-" : "") + "K" + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 });
}

// Shown while data loads on slow connections.
function loadingHTML(text = "Loading...") {
  return `<div class="loading"><span class="spinner"></span>${esc(text)}</div>`;
}

function emptyHTML(text, linkHref, linkText) {
  return `<div class="empty card"><p>${esc(text)}</p>${linkHref ? `<a class="btn btn-secondary" href="${linkHref}">${esc(linkText)}</a>` : ""}</div>`;
}

// ---------- Offline support (PWA) ----------
// Registers the service worker (sw.js), which saves app files on the
// phone so screens open fast and even without data.
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch((e) => console.warn("Service worker not registered", e));
  });
}
