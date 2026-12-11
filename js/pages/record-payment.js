/* record-payment.js - Screen 4: Record Payment
   Saves a payment, then opens its receipt automatically. */

(async function () {
  await startPage({ title: "Record payment", back: "payments.html", dark: true });

  const form = $("#payment-form");
  const button = form.querySelector("button[type=submit]");
  let data;
  try {
    data = await loadAll();
  } catch (err) {
    return showMessage(friendlyError(err));
  }

  if (!data.activeLeases.length) {
    $("#empty").hidden = false;
    $("#empty").innerHTML = emptyHTML("You have no tenants yet. Add a tenant first.", "add-tenant.html", "Add tenant");
    return;
  }
  form.hidden = false;

  // ---- Tenant dropdown (one option per ACTIVE lease) ----
  const leases = [...data.activeLeases].sort((a, b) =>
    data.tenantById[a.tenant_id].full_name.localeCompare(data.tenantById[b.tenant_id].full_name));
  $("#lease").innerHTML = '<option value="">Choose a tenant...</option>' + leases.map((l) => {
    const t = data.tenantById[l.tenant_id];
    return `<option value="${l.id}">${esc(t.full_name)} — ${esc(unitLabel(data, l.unit_id))}</option>`;
  }).join("");

  // The date printed at the top of the slip, e.g. "10 DEC 2026"
  $("#slip-date").textContent = "NEW · " + formatDate(todayISO()).toUpperCase();

  // "Balance after this" updates as you type the amount
  function updateAfter() {
    const lease = data.leaseById[$("#lease").value];
    const out = $("#after");
    if (!lease) { out.textContent = "—"; out.style.color = ""; return; }
    const after = round2(tenantLedger(data, lease.tenant_id).balance - (Number($("#amount").value) || 0));
    out.textContent = after > 0 ? `${formatKShort(after)} still owed`
      : after < 0 ? `${formatKShort(-after)} credit` : "K0 · Paid in full";
    out.style.color = after > 0 ? "var(--late)" : "var(--paid)";
  }

  // Show the balance and suggest an amount when a tenant is chosen
  $("#lease").addEventListener("change", () => {
    const lease = data.leaseById[$("#lease").value];
    const box = $("#balance-box");
    if (!lease) { box.hidden = true; updateAfter(); return; }
    const ledger = tenantLedger(data, lease.tenant_id);
    box.hidden = false;
    box.style.color = ledger.status === "overdue" ? "var(--late)" : "var(--muted)";
    box.textContent = ledger.balance > 0
      ? `Owes ${formatK(ledger.balance)} · rent ${formatK(ledger.rent)}/month`
      : ledger.balance < 0
      ? `Paid up, with ${formatK(-ledger.balance)} credit. Next rent due ${formatDate(ledger.nextDue)}.`
      : `Paid up. Next rent of ${formatK(ledger.rent)} due ${formatDate(ledger.nextDue)}.`;
    $("#amount").value = ledger.balance > 0 ? ledger.balance : ledger.rent;
    updateAfter();
  });
  $("#amount").addEventListener("input", updateAfter);

  // Coming from a tenant's page? (?tenant=...)
  const preTenant = getParam("tenant");
  const preLease = preTenant && data.activeLeaseByTenant[preTenant];
  if (preLease) {
    $("#lease").value = preLease.id;
    $("#lease").dispatchEvent(new Event("change"));
  }

  $("#paid_on").value = todayISO();
  $("#paid_on").max = todayISO();   // can't pick a future date

  // Transaction ID only matters for mobile money and bank
  form.addEventListener("change", (e) => {
    if (e.target.name === "method") {
      $("#reference-field").hidden = e.target.value === "cash";
    }
  });

  // ---- Save ----
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearFieldErrors(form);
    $("#method").classList.remove("invalid");

    const lease = data.leaseById[$("#lease").value];
    const amount = $("#amount").value;
    const paidOn = $("#paid_on").value;
    const methodInput = form.querySelector("input[name=method]:checked");
    const method = methodInput ? methodInput.value : "";
    const reference = $("#reference").value.trim();
    let ok = true;

    if (!lease) { setFieldError($("#lease"), "Choose who paid."); ok = false; }
    const amountErr = moneyError(amount);
    if (amountErr) { setFieldError($("#amount"), amountErr); ok = false; }
    if (!paidOn) { setFieldError($("#paid_on"), "Choose the date of payment."); ok = false; }
    else if (paidOn > todayISO()) { setFieldError($("#paid_on"), "The date can't be in the future."); ok = false; }
    if (!method) {
      $("#method").classList.add("invalid");
      $("#method").closest(".field").querySelector(".error").textContent = "Choose how the tenant paid.";
      ok = false;
    }
    if (method && method !== "cash" && reference.length < 4) {
      setFieldError($("#reference"), "Enter the transaction ID from the SMS or bank slip.");
      ok = false;
    }
    if (!ok) return focusFirstError(form);

    // Warn about a likely typo: paying far more than they owe
    const ledger = tenantLedger(data, lease.tenant_id);
    const limit = Math.max(ledger.balance, 0) + ledger.rent * 12;
    if (Number(amount) > limit && !confirm(`${formatK(amount)} is more than a year of rent. Is that correct?`)) return;

    setSaving(button, true);
    try {
      const payment = await db.insert("payments", {
        lease_id: lease.id,
        tenant_id: lease.tenant_id,
        amount: Number(amount),
        paid_on: paidOn,
        method,
        reference: method === "cash" ? null : reference,
        note: $("#note").value.trim() || null,
      });
      toastAfterRedirect("Payment saved");
      // The receipt is made automatically for every payment
      location.href = "receipt.html?id=" + encodeURIComponent(payment.id);
    } catch (err) {
      showMessage(friendlyError(err));
      setSaving(button, false);
    }
  });
})();
