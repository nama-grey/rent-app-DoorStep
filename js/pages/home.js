/* home.js - Home screen ("Rent book"): this month's collection, who has
   paid, alert banners, quick actions and the list of who still owes. */

(async function () {
  // No top bar here: the green header takes its place.
  await startPage({ title: "Rent to Zambia", tab: "home", topbar: false });
  $("#bell").innerHTML = icon("bell");

  // ---- Quick action tiles (drawn straight away, no data needed) ----
  const actions = [
    ["Record payment", "record-payment.html", "receipt"],
    ["Add tenant", "add-tenant.html", "addTenant"],
    ["Add property", "add-property.html", "property"],
    ["Send notice", "announcement.html", "megaphone"],
    ["Units", "units.html", "units"],
    ["Leases", "leases.html", "lease"],
    ["Reports", "reports.html", "reports"],
    ["New repair", "add-repair.html", "repairs"],
  ];
  $("#quick-grid").innerHTML = actions
    .map(([label, href, ic]) => `<a href="${href}"><span class="q-icon">${icon(ic)}</span>${label}</a>`)
    .join("");

  try {
    // Load everything at the same time (faster than one after another)
    const [data, repairs, profile] = await Promise.all([
      loadAll(),
      db.list("repair_requests"),
      db.getProfile(),
    ]);

    // "Muli shani" = "How are you?" in Bemba
    const firstName = profile.full_name.split(" ")[0];
    $("#greeting").innerHTML = `Muli shani, <strong>${esc(firstName)}</strong>`;

    const today = todayISO();
    const month = today.slice(0, 7);          // "2026-12"
    $("#month-label").textContent = `COLLECTED · ${formatMonth(month).toUpperCase()}`;

    // ---- Money this month ----
    const collected = data.payments
      .filter((p) => p.paid_on.startsWith(month))
      .reduce((sum, p) => sum + Number(p.amount), 0);
    const expected = data.leases.reduce((sum, l) => sum + chargedInMonth(l, month), 0);
    const pct = expected ? Math.min(100, Math.round((collected / expected) * 100)) : 0;

    $("#collected").textContent = formatKShort(collected);
    $("#expected").textContent = `of ${formatKShort(expected)} expected`;
    $("#percent").textContent = pct + "%";

    // 10 little blocks: full green = 10% each, copper = a part-filled block
    const full = Math.floor(pct / 10);
    const part = pct % 10 >= 5 && full < 10 ? 1 : 0;
    $("#segments").innerHTML = Array.from({ length: 10 }, (_, i) =>
      `<span class="${i < full ? "on" : i < full + part ? "part" : ""}"></span>`).join("");

    // ---- Every current tenant's balance ----
    const rows = data.activeLeases.map((lease) => ({
      lease,
      tenant: data.tenantById[lease.tenant_id],
      ledger: tenantLedger(data, lease.tenant_id, today),
    }));
    const count = (s) => rows.filter((r) => r.ledger.status === s).length;
    $("#count-paid").textContent = count("paid");
    $("#count-due").textContent = count("due");
    $("#count-overdue").textContent = count("overdue");

    // ---- Still to collect: who owes, most overdue first ----
    const owing = rows.filter((r) => r.ledger.balance > 0)
      .sort((a, b) => b.ledger.daysLate - a.ledger.daysLate || b.ledger.balance - a.ledger.balance);
    $("#owing").innerHTML = owing.length ? owing.slice(0, 5).map(({ tenant, lease, ledger }) => {
      const late = ledger.status === "overdue";
      return `
        <li><a class="row" href="tenant.html?id=${tenant.id}">
          <span class="avatar ${late ? "late" : ""}">${esc(initials(tenant.full_name))}</span>
          <span class="grow"><strong>${esc(tenant.full_name)}</strong><br>
            <span class="card-sub">${esc(unitLabel(data, lease.unit_id))}</span></span>
          <span class="right"><span class="amount">${esc(formatKShort(ledger.balance))}</span><br>
            <span style="font-size:12px;font-weight:700;color:${late ? "var(--late)" : "var(--due)"}">
              ${late ? `Overdue ${ledger.daysLate} day${ledger.daysLate === 1 ? "" : "s"}` : "Due"}</span></span>
        </a></li>`;
    }).join("") : `<li class="muted">${rows.length ? "Everyone has paid. 🎉" : "No tenants yet."}</li>`;

    // ---- Alert banners ----
    const alerts = [];
    const overdueCount = count("overdue");
    if (overdueCount) {
      alerts.push(`<a class="alert red" href="tenants.html?filter=overdue">${icon("alert")}
        <p><strong>${overdueCount} tenant${overdueCount > 1 ? "s" : ""} overdue</strong>Tap to see who owes and send a reminder.</p></a>`);
    }
    const expiring = data.activeLeases.filter((l) => ["soon", "expired"].includes(leaseExpiry(l, today).state));
    if (expiring.length) {
      alerts.push(`<a class="alert" href="leases.html">${icon("lease")}
        <p><strong>${expiring.length} lease${expiring.length > 1 ? "s" : ""} ending soon or expired</strong>Renew or end them in Lease reminders.</p></a>`);
    }
    const urgent = repairs.filter((r) => r.priority === "urgent" && r.status !== "done");
    if (urgent.length) {
      alerts.push(`<a class="alert red" href="repairs.html">${icon("repairs")}
        <p><strong>${urgent.length} urgent repair${urgent.length > 1 ? "s" : ""}</strong>Waiting for action.</p></a>`);
    }
    if (!data.properties.length) {
      alerts.push(`<a class="alert" href="add-property.html">${icon("property")}
        <p><strong>Welcome! Start by adding a property</strong>Then add units and tenants.</p></a>`);
    }
    $("#alerts").innerHTML = alerts.join("");
    $("#bell").setAttribute("aria-label", `Alerts, ${alerts.length}`);
  } catch (err) {
    showMessage(friendlyError(err));
  }
})();
