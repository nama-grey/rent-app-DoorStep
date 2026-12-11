/* payments.js - Payments tab: every payment, month by month.
   Tap a payment to open its receipt. The blue + records a new one. */

(async function () {
  await startPage({ title: "Payments", tab: "payments" });
  $("#fab").innerHTML = icon("plus");

  let data;
  try {
    data = await loadAll();
  } catch (err) {
    $("#list").innerHTML = "";
    return showMessage(friendlyError(err));
  }

  // ---- Month dropdown: this month + every month that has payments ----
  const thisMonth = todayISO().slice(0, 7);
  const months = new Set([thisMonth, ...data.payments.map((p) => p.paid_on.slice(0, 7))]);
  const sorted = [...months].sort().reverse();   // newest first
  $("#month").innerHTML = sorted.map((m) => `<option value="${m}">${formatMonth(m)}</option>`).join("") +
    '<option value="all">All payments</option>';
  $("#month").addEventListener("change", render);

  function render() {
    const month = $("#month").value;
    const rows = data.payments
      .filter((p) => month === "all" || p.paid_on.startsWith(month))
      // Newest date first; same date -> newest receipt first
      .sort((a, b) => a.paid_on === b.paid_on ? b.receipt_no - a.receipt_no : (a.paid_on < b.paid_on ? 1 : -1));

    const total = rows.reduce((s, p) => s + Number(p.amount), 0);
    $("#total-label").textContent = month === "all" ? "Collected (all time)" : `Collected in ${formatMonth(month)}`;
    $("#total").textContent = formatK(total);

    if (!rows.length) {
      $("#list").innerHTML = emptyHTML("No payments recorded for this month.", "record-payment.html", "Record a payment");
      return;
    }

    $("#list").innerHTML = `<section class="card"><ul class="list">` + rows.map((p) => {
      const t = data.tenantById[p.tenant_id];
      const l = data.leaseById[p.lease_id];
      return `
        <li><a href="receipt.html?id=${p.id}" style="color:inherit;text-decoration:none">
          <div class="card-row">
            <div>
              <p class="card-title">${esc(t ? t.full_name : "Unknown tenant")}</p>
              <p class="card-sub">${esc(formatDate(p.paid_on))} · ${esc(METHOD_LABELS[p.method])} · ${esc(l ? unitLabel(data, l.unit_id) : "")}</p>
            </div>
            <div class="right">
              <div class="amount">${esc(formatK(p.amount))}</div>
              <div class="card-sub">${esc(receiptNumber(p.receipt_no))}</div>
            </div>
          </div>
        </a></li>`;
    }).join("") + `</ul></section>`;
  }
  render();
})();
