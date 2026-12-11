/* tenant.js - One tenant: balance, lease, payment history, reminder.
   Opened as tenant.html?id=<tenant id> */

(async function () {
  await startPage({ title: "Tenant", back: "tenants.html" });

  const id = getParam("id");
  let data, profile;
  try {
    [data, profile] = await Promise.all([loadAll(), db.getProfile()]);
  } catch (err) {
    $("#content").innerHTML = "";
    return showMessage(friendlyError(err));
  }
  const tenant = data.tenantById[id];
  if (!tenant) {
    $("#content").innerHTML = emptyHTML("Tenant not found.", "tenants.html", "Back to tenants");
    return;
  }
  document.querySelector(".topbar h1").textContent = tenant.full_name;

  const active = data.activeLeaseByTenant[id];
  const leases = data.leases.filter((l) => l.tenant_id === id);
  const lease = active || leases.sort((a, b) => (a.start_date < b.start_date ? 1 : -1))[0];
  const ledger = lease ? tenantLedger(data, tenant.id) : null;
  const payments = data.payments
    .filter((p) => p.tenant_id === id)
    .sort((a, b) => (a.paid_on === b.paid_on ? b.receipt_no - a.receipt_no : a.paid_on < b.paid_on ? 1 : -1));

  // ---- Headline: where this tenant stands, in big serif words ----
  let balanceHTML = "";
  if (ledger) {
    const bal = ledger.balance;
    const statusBadge = active ? badge(STATUS_LABELS[ledger.status], ledger.status) : badge("Moved out", "ended");
    const monthName = new Date().toLocaleDateString("en-GB", { month: "long" });
    const last = payments[0];
    let headline, sub;
    if (!active) {
      headline = bal > 0 ? `Moved out,<br><em>${esc(formatKShort(bal))} owed.</em>` : "Moved out.";
      sub = `Lease ended ${esc(formatDate(lease.end_date))}.`;
    } else if (bal <= 0) {
      headline = `${monthName}<br>is paid.`;
      sub = last ? `Last receipt ${esc(receiptNumber(last.receipt_no))} · ${esc(formatKShort(last.amount))} on ${esc(formatDate(last.paid_on))} with ${esc(METHOD_LABELS[last.method])}.` : "";
      if (bal < 0) sub += ` ${esc(formatKShort(-bal))} credit.`;
    } else {
      headline = `<em>${esc(formatKShort(bal))}</em><br>${ledger.status === "overdue" ? "overdue." : "due."}`;
      sub = ledger.status === "overdue"
        ? `${ledger.daysLate} day${ledger.daysLate === 1 ? "" : "s"} late.` : "Within the grace period.";
    }
    const showStamp = active && bal <= 0;
    const stampText = `RECEIVED · ${last ? formatDate(last.paid_on).toUpperCase() : ""} · RENT TO ZAMBIA · `;

    balanceHTML = `
      <div class="hero-art">
        ${showStamp ? stampSVG(stampText, "stamp-lg") : ""}
        <div class="card-row" style="align-items:flex-start">
          <p class="small muted" style="margin:0">${lease ? esc(unitLabel(data, lease.unit_id)) : ""}</p>
          ${statusBadge}
        </div>
        <h1 class="headline" style="margin-top:22px">${headline}</h1>
        <p class="muted small" style="width:62%;margin:12px 0 18px">${sub}</p>
      </div>
      <p class="small muted" style="margin:0 0 12px">Total charged <span class="amount">${esc(formatK(ledger.charged))}</span>
        · paid <span class="amount">${esc(formatK(ledger.paid))}</span></p>
      ${active ? `
      <section class="panel" aria-label="Next rent">
        <div class="card-row" style="align-items:flex-end">
          <div><p class="label-mono">Next rent</p>
            <p class="serif" style="margin:4px 0 0;font-size:40px;line-height:1">${esc(formatKShort(ledger.rent))}</p></div>
          <p class="right small" style="margin:0">Due ${esc(formatDate(ledger.nextDue))}<br>
            <span style="color:var(--sand)">${(() => { const d = daysBetween(todayISO(), ledger.nextDue); return d > 0 ? `in ${d} day${d === 1 ? "" : "s"}` : d === 0 ? "today" : ""; })()}</span></p>
        </div>
        <div class="btn-row no-print" style="margin-top:16px">
          <a class="btn btn-primary" href="record-payment.html?tenant=${tenant.id}">${icon("payments")}Record payment</a>
          <button class="btn btn-ghost" id="remind-btn" type="button" style="flex:0 0 auto;width:auto">${icon("share")}Remind</button>
        </div>
      </section>` : ""}`;
  }

  // ---- Lease details ----
  const exp = lease ? leaseExpiry(lease) : null;
  const expBadge = !exp || exp.state === "none" ? "" :
    exp.state === "expired" ? badge("Expired", "expired") : exp.state === "soon" ? badge(`Ends in ${exp.daysLeft} days`, "soon") : "";

  $("#content").innerHTML = `
    ${balanceHTML}

    <div class="card-row" style="align-items:baseline">
      <h2>Receipts</h2>
      ${lease && lease.end_date ? `<span class="mono small muted">Lease to ${esc(formatMonth(lease.end_date.slice(0, 7)))}</span>` : ""}
    </div>
    ${payments.length ? `<ul class="ledger">${payments.map((p) => `
      <li><a class="row" href="receipt.html?id=${p.id}">
        <span class="grow">${esc(formatDate(p.paid_on))}<br><span class="card-sub">${esc(METHOD_LABELS[p.method])}</span></span>
        <span class="amount">${esc(formatKShort(p.amount))}</span>
        <span style="font-size:13px;font-weight:700;width:76px;text-align:right">No. ${esc(String(p.receipt_no).padStart(4, "0"))}</span>
      </a></li>`).join("")}</ul>` : `<p class="muted">No payments yet.</p>`}

    <h2>Details</h2>
    <section class="card">
      <table class="kv">
        <tr><td>Phone</td><td><a href="tel:${esc(tenant.phone)}">${esc(formatPhone(tenant.phone))}</a></td></tr>
        ${tenant.nrc_number ? `<tr><td>NRC</td><td>${esc(tenant.nrc_number)}</td></tr>` : ""}
        ${lease ? `
        <tr><td>Unit</td><td>${esc(unitLabel(data, lease.unit_id))}</td></tr>
        <tr><td>Monthly rent</td><td>${esc(formatK(lease.monthly_rent))}</td></tr>
        <tr><td>Lease start</td><td>${esc(formatDate(lease.start_date))}</td></tr>
        <tr><td>Lease end</td><td>${esc(lease.end_date ? formatDate(lease.end_date) : "No end date")} ${expBadge}</td></tr>
        <tr><td>Deposit</td><td>${esc(formatK(lease.deposit))}</td></tr>` : ""}
        ${tenant.notes ? `<tr><td>Notes</td><td>${esc(tenant.notes)}</td></tr>` : ""}
      </table>
    </section>

    ${active ? `<button class="btn btn-danger no-print" id="end-btn" type="button" style="margin-top:12px">Tenant moved out (end lease)</button>` : ""}`;

  if (!active) return;

  // ---- In-app reminder: ready-made message to share by WhatsApp/SMS ----
  $("#remind-btn").addEventListener("click", () => {
    const unit = unitLabel(data, active.unit_id);
    const from = profile.business_name || profile.full_name;
    const text = ledger.balance > 0
      ? `Dear ${tenant.full_name}, this is a friendly reminder that your rent balance for ${unit} is ${formatK(ledger.balance)}. Please pay as soon as you can. Thank you. - ${from}`
      : `Dear ${tenant.full_name}, a reminder that your next rent of ${formatK(ledger.rent)} for ${unit} is due on ${formatDate(ledger.nextDue)}. Thank you. - ${from}`;
    shareText("Rent reminder", text);
  });

  // ---- End lease (tenant moved out) ----
  $("#end-btn").addEventListener("click", async () => {
    const owed = ledger.balance > 0 ? `\n\nThey still owe ${formatK(ledger.balance)}. This will stay on their record.` : "";
    if (!confirm(`End ${tenant.full_name}'s lease today? No more rent will be charged and the unit becomes empty.${owed}`)) return;
    // Rent stops being charged from the end date (see chargeDates in ledger.js)
    let end = todayISO();
    if (end <= active.start_date) end = addDays(active.start_date, 1);
    try {
      await db.update("leases", active.id, { status: "ended", end_date: end });
      toastAfterRedirect("Lease ended");
      location.reload();
    } catch (err) {
      showMessage(friendlyError(err));
    }
  });
})();
