/* tenants.js - Screen 5: View Tenants
   Search + filters (Overdue / Due / Paid up / Past). Tap a tenant for details. */

(async function () {
  await startPage({ title: "Tenants", tab: "tenants" });
  $("#fab").innerHTML = icon("addTenant");

  let data;
  try {
    data = await loadAll();
  } catch (err) {
    $("#list").innerHTML = "";
    return showMessage(friendlyError(err));
  }

  // Work out each tenant's lease and balance ONCE, then filter quickly.
  const rows = data.tenants.map((t) => {
    const active = data.activeLeaseByTenant[t.id];
    // Past tenants: use their most recent lease
    const lease = active || data.leases.filter((l) => l.tenant_id === t.id).sort((a, b) => (a.start_date < b.start_date ? 1 : -1))[0];
    const ledger = lease ? tenantLedger(data, t.id) : null;
    return { tenant: t, lease, active: Boolean(active), ledger };
  });

  let filter = getParam("filter") || "current";
  const search = $("#search");

  function render() {
    // Highlight the active filter chip
    document.querySelectorAll("#filters button").forEach((b) => b.classList.toggle("active", b.dataset.filter === filter));

    const q = search.value.trim().toLowerCase();
    const shown = rows.filter((r) => {
      if (filter === "past" ? r.active : !r.active) return false;
      if (["overdue", "due", "paid"].includes(filter) && r.ledger.status !== filter) return false;
      if (!q) return true;
      const text = [r.tenant.full_name, r.tenant.phone, formatPhone(r.tenant.phone), r.lease ? unitLabel(data, r.lease.unit_id) : ""].join(" ").toLowerCase();
      return text.includes(q);
    });
    // Most owed first, so problems are at the top
    shown.sort((a, b) => (b.ledger?.balance || 0) - (a.ledger?.balance || 0));

    if (!shown.length) {
      $("#list").innerHTML = rows.length
        ? emptyHTML("No tenants match.")
        : emptyHTML("No tenants yet.", "add-tenant.html", "Add your first tenant");
      return;
    }

    $("#list").innerHTML = shown.map(({ tenant, lease, active, ledger }) => {
      const bal = ledger ? ledger.balance : 0;
      const balText = bal > 0 ? `Owes ${formatK(bal)}` : bal < 0 ? `${formatK(-bal)} credit` : "Nothing owed";
      const status = active ? badge(STATUS_LABELS[ledger.status], ledger.status) : badge("Moved out", "ended");
      return `
        <a class="card" href="tenant.html?id=${tenant.id}">
          <div class="card-row">
            <div>
              <p class="card-title">${esc(tenant.full_name)}</p>
              <p class="card-sub">${esc(lease ? unitLabel(data, lease.unit_id) : "No lease")}</p>
            </div>
            ${status}
          </div>
          <div class="card-row" style="margin-top:8px">
            <span class="card-sub">${esc(formatPhone(tenant.phone))}</span>
            <span class="amount ${bal > 0 ? "owed" : bal < 0 ? "credit" : ""}">${esc(balText)}</span>
          </div>
        </a>`;
    }).join("");
  }

  $("#filters").addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    filter = btn.dataset.filter;
    render();
  });
  search.addEventListener("input", render);   // filters as you type
  render();
})();
