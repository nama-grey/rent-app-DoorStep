/* receipt.js - The automatic receipt for one payment
   Opened as receipt.html?id=<payment id> */

(async function () {
  await startPage({ title: "Receipt", back: "payments.html" });

  const id = getParam("id");
  let data, profile, payment;
  try {
    [data, profile] = await Promise.all([loadAll(), db.getProfile()]);
    payment = data.payments.find((p) => p.id === id);
    if (!payment) throw Object.assign(new Error("This payment was not found. It may have been deleted."), { code: "not_found" });
  } catch (err) {
    $("#receipt").innerHTML = "";
    return showMessage(friendlyError(err));
  }

  const lease = data.leaseById[payment.lease_id];
  const tenant = data.tenantById[payment.tenant_id];

  // Balance AFTER this payment: count only payments made up to this one
  // (same day = earlier receipt numbers), so old receipts stay correct.
  const upToThis = data.payments.filter((p) =>
    p.paid_on < payment.paid_on || (p.paid_on === payment.paid_on && p.receipt_no <= payment.receipt_no));
  // All this tenant's leases, so debt/credit from an older lease counts too
  const after = leaseLedger(tenantLeases(data, tenant.id), upToThis, payment.paid_on);
  const balanceText = after.balance > 0 ? formatK(after.balance) + " owing"
    : after.balance < 0 ? formatK(-after.balance) + " credit" : "Fully paid";

  const landlordName = profile.business_name || profile.full_name;

  // A paper receipt slip with torn edges and the red PAID stamp
  const line = (label, value) => `<div class="line"><span>${esc(label)}</span><span>${esc(value)}</span></div>`;
  $("#receipt").innerHTML = `
    <article class="slip-wrap">
      <div class="perf-t"><div class="perf-b slip">
        <div class="slip-head"><span>RECEIPT</span><span>No. ${esc(String(payment.receipt_no).padStart(4, "0"))}</span></div>
        <p class="from"><strong>${esc(landlordName)}</strong>
          <span class="muted small">${esc(profile.business_name ? profile.full_name + " · " : "")}${esc(formatPhone(profile.phone))}</span></p>
        <div class="rule"></div>
        ${line("Tenant", tenant.full_name)}
        ${line("Unit", unitLabel(data, lease.unit_id))}
        ${line("Date paid", formatDate(payment.paid_on))}
        ${line("Paid with", METHOD_LABELS[payment.method])}
        ${payment.reference ? line("Ref", payment.reference) : ""}
        ${payment.note ? line("Note", payment.note) : ""}
        ${line("Monthly rent", formatK(lease.monthly_rent))}
        <div class="rule"></div>
        <div class="paid-big"><span>Paid</span><strong>${esc(formatKShort(payment.amount))}</strong></div>
        <div class="rule"></div>
        <div class="line"><span>Balance after this</span><span style="color:${after.balance > 0 ? "var(--late)" : "var(--paid)"}">${esc(balanceText)}</span></div>
        <p class="muted" style="margin:14px 0 0;font-size:11px">${esc(receiptNumber(payment.receipt_no))} · Thank you.</p>
      </div></div>
      ${stampSVG("RENT TO ZAMBIA · RECEIVED · ")}
    </article>`;

  // ---- Buttons ----
  $("#actions").hidden = false;
  $("#share-btn").innerHTML = icon("share") + "Share";
  $("#print-btn").className = "btn btn-secondary";
  $("#print-btn").innerHTML = icon("print") + "Print";

  // Plain-text version for WhatsApp/SMS
  const text =
    `RENT RECEIPT ${receiptNumber(payment.receipt_no)}\n` +
    `${landlordName}\n\n` +
    `Received from: ${tenant.full_name}\n` +
    `Unit: ${unitLabel(data, lease.unit_id)}\n` +
    `Amount: ${formatK(payment.amount)}\n` +
    `Date: ${formatDate(payment.paid_on)}\n` +
    `Method: ${METHOD_LABELS[payment.method]}${payment.reference ? " (" + payment.reference + ")" : ""}\n` +
    `Balance: ${balanceText}\n\nThank you.`;
  $("#share-btn").addEventListener("click", () => shareText("Rent receipt", text));
  $("#print-btn").addEventListener("click", () => window.print());

  // Deleting fixes mistakes (wrong amount, wrong tenant). Then re-record it.
  $("#delete-btn").addEventListener("click", async () => {
    if (!confirm(`Delete this payment of ${formatK(payment.amount)} from ${tenant.full_name}? The tenant's balance will go up again. This cannot be undone.`)) return;
    try {
      await db.remove("payments", payment.id);
      toastAfterRedirect("Payment deleted");
      location.href = "payments.html";
    } catch (err) {
      showMessage(friendlyError(err));
    }
  });
})();
