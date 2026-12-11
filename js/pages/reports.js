/* reports.js - Screen 8: Monthly Reports
   For the chosen month: rent expected vs collected, per property,
   per payment method, who still owes, occupancy and repairs. */

(async function () {
  await startPage({ title: "Reports", back: "more.html" });

  let data, repairs;
  try {
    [data, repairs] = await Promise.all([loadAll(), db.list("repair_requests")]);
  } catch (err) {
    $("#report").innerHTML = "";
    return showMessage(friendlyError(err));
  }

  // ---- Month dropdown: the last 12 months ----
  const thisMonth = todayISO().slice(0, 7);
  const months = [];
  for (let i = 0; i < 12; i++) months.push(addMonths(thisMonth + "-01", -i).slice(0, 7));
  $("#month").innerHTML = months.map((m) => `<option value="${m}">${formatMonth(m)}</option>`).join("");
  $("#month").addEventListener("change", render);

  $("#print-btn").hidden = false;
  $("#print-btn").innerHTML = icon("print") + "Print / save as PDF";
  $("#print-btn").addEventListener("click", () => window.print());

  // A row with a label, amounts and a bar (width = percent)
  const barRow = (label, right, percent) => `
    <div class="bar-row">
      <div class="card-row"><span>${esc(label)}</span><strong>${right}</strong></div>
      <div class="bar"><div style="width:${Math.min(100, Math.max(0, percent))}%"></div></div>
    </div>`;

  function render() {
    const month = $("#month").value;
    const monthEnd = addDays(addMonths(month + "-01", 1), -1);
    // For the current month, "as of" is today; for past months, the last day
    const asOf = monthEnd < todayISO() ? monthEnd : todayISO();

    // Payments received in this month
    const pays = data.payments.filter((p) => p.paid_on.startsWith(month));
    const collected = pays.reduce((s, p) => s + Number(p.amount), 0);
    // Rent that fell due in this month
    const expected = data.leases.reduce((s, l) => s + chargedInMonth(l, month), 0);
    const rate = expected ? Math.round((collected / expected) * 100) : 0;

    // ---- Per property ----
    const propertyOf = (leaseId) => data.unitById[data.leaseById[leaseId].unit_id].property_id;
    const byProperty = data.properties.map((p) => {
      const exp = data.leases.filter((l) => data.unitById[l.unit_id].property_id === p.id)
        .reduce((s, l) => s + chargedInMonth(l, month), 0);
      const col = pays.filter((x) => propertyOf(x.lease_id) === p.id).reduce((s, x) => s + Number(x.amount), 0);
      return { name: p.name, exp, col };
    });

    // ---- Per payment method ----
    const byMethod = Object.keys(METHOD_LABELS)
      .map((m) => ({ m, total: pays.filter((p) => p.method === m).reduce((s, p) => s + Number(p.amount), 0) }))
      .filter((x) => x.total > 0);

    // ---- Who owed money at the end of the month ----
    const tenantIds = [...new Set(data.leases.filter((l) => l.start_date <= asOf).map((l) => l.tenant_id))];
    const owing = tenantIds
      .map((id) => ({ tenant: data.tenantById[id], ledger: tenantLedger(data, id, asOf) }))
      .filter((x) => x.ledger.balance > 0)
      .sort((a, b) => b.ledger.balance - a.ledger.balance);
    const totalOwed = owing.reduce((s, x) => s + x.ledger.balance, 0);

    // ---- Occupancy at the end of the month ----
    const letUnits = new Set(data.leases
      .filter((l) => l.start_date <= asOf && (l.status === "active" || (l.end_date && l.end_date > asOf)))
      .map((l) => l.unit_id)).size;

    // ---- Repairs ----
    const opened = repairs.filter((r) => toISO(new Date(r.created_at)).startsWith(month)).length;
    const fixed = repairs.filter((r) => r.resolved_at && toISO(new Date(r.resolved_at)).startsWith(month)).length;

    $("#report").innerHTML = `
      <section class="card summary">
        <p class="label">${esc(formatMonth(month))} · rent collected</p>
        <p class="big">${esc(formatK(collected))}</p>
        <div class="progress"><div style="width:${Math.min(100, rate)}%"></div></div>
        <div class="summary-grid">
          <div><strong>${esc(formatK(expected))}</strong><span>Rent due</span></div>
          <div><strong>${rate}%</strong><span>Collected</span></div>
          <div><strong>${esc(formatK(totalOwed))}</strong><span>Owed at ${monthEnd < todayISO() ? "month end" : "today"}</span></div>
        </div>
      </section>

      <h2>By property</h2>
      <section class="card">
        ${byProperty.length ? byProperty.map((p) => barRow(p.name, `${esc(formatK(p.col))} <span class="muted small">/ ${esc(formatK(p.exp))}</span>`, p.exp ? (p.col / p.exp) * 100 : 0)).join("") : `<p class="muted" style="margin:0">No properties.</p>`}
      </section>

      <h2>By payment method</h2>
      <section class="card">
        ${byMethod.length ? byMethod.map((x) => barRow(METHOD_LABELS[x.m], esc(formatK(x.total)), collected ? (x.total / collected) * 100 : 0)).join("") : `<p class="muted" style="margin:0">No payments this month.</p>`}
      </section>

      <h2>Tenants owing (${owing.length})</h2>
      <section class="card">
        ${owing.length ? `<table class="kv">${owing.map((x) => `<tr><td>${esc(x.tenant.full_name)}</td><td class="amount owed">${esc(formatK(x.ledger.balance))}</td></tr>`).join("")}
          <tr class="total"><td>Total</td><td>${esc(formatK(totalOwed))}</td></tr></table>` : `<p class="muted" style="margin:0">Nobody owed rent. 🎉</p>`}
      </section>

      <h2>Summary</h2>
      <section class="card">
        <table class="kv">
          <tr><td>Units let</td><td>${letUnits} of ${data.units.length}</td></tr>
          <tr><td>Payments received</td><td>${pays.length}</td></tr>
          <tr><td>Repairs reported</td><td>${opened}</td></tr>
          <tr><td>Repairs completed</td><td>${fixed}</td></tr>
        </table>
      </section>`;
  }
  render();
})();
