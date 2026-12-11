/* leases.js - Screen 6: Lease Reminders
   Groups active leases into Expired / Ending soon / Later / No end date.
   Each lease can be renewed (new end date) or the tenant reminded. */

(async function () {
  await startPage({ title: "Lease Reminders", back: "more.html" });

  let data, profile;

  async function load() {
    [data, profile] = await Promise.all([loadAll(), db.getProfile()]);
  }

  try {
    await load();
  } catch (err) {
    $("#content").innerHTML = "";
    return showMessage(friendlyError(err));
  }

  function leaseCard(lease) {
    const t = data.tenantById[lease.tenant_id];
    const exp = leaseExpiry(lease);
    const when = exp.state === "expired" ? badge(`Expired ${-exp.daysLeft} days ago`, "expired")
      : exp.state === "soon" ? badge(`${exp.daysLeft} days left`, "soon")
      : exp.state === "ok" ? badge(`${exp.daysLeft} days left`, "ok")
      : badge("No end date", "none");
    return `
      <section class="card" data-id="${lease.id}">
        <div class="card-row">
          <div>
            <p class="card-title"><a href="tenant.html?id=${t.id}" style="color:inherit">${esc(t.full_name)}</a></p>
            <p class="card-sub">${esc(unitLabel(data, lease.unit_id))}</p>
            <p class="card-sub">${esc(formatDate(lease.start_date))} → ${esc(lease.end_date ? formatDate(lease.end_date) : "open")}</p>
          </div>
          ${when}
        </div>
        <div class="btn-row" style="margin-top:12px">
          <button class="btn btn-secondary btn-small" data-action="renew" type="button">Renew</button>
          ${lease.end_date ? `<button class="btn btn-secondary btn-small" data-action="remind" type="button">Remind tenant</button>` : ""}
        </div>
        <div class="renew-box"></div>
      </section>`;
  }

  function render() {
    const groups = { expired: [], soon: [], ok: [], none: [] };
    for (const l of data.activeLeases) groups[leaseExpiry(l).state].push(l);
    // Soonest end date first
    for (const g of Object.values(groups)) g.sort((a, b) => ((a.end_date || "") < (b.end_date || "") ? -1 : 1));

    if (!data.activeLeases.length) {
      $("#content").innerHTML = emptyHTML("No active leases yet.", "add-tenant.html", "Add a tenant");
      return;
    }
    const section = (title, list, note) => list.length
      ? `<h2>${title} (${list.length})</h2>${note ? `<p class="muted small" style="margin-top:-6px">${note}</p>` : ""}${list.map(leaseCard).join("")}` : "";

    $("#content").innerHTML =
      (groups.expired.length || groups.soon.length ? "" :
        `<div class="message success">No leases end in the next ${EXPIRY_WARNING_DAYS} days.</div>`) +
      section("Expired", groups.expired, "The end date has passed but the tenant is still there. Rent keeps being charged. Renew the lease or end it on the tenant's page.") +
      section(`Ending in the next ${EXPIRY_WARNING_DAYS} days`, groups.soon) +
      section("Later", groups.ok) +
      section("No end date", groups.none);
  }
  render();

  // ---- Buttons (one listener for the whole page) ----
  $("#content").addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-action]");
    if (!btn) return;
    const card = btn.closest("[data-id]");
    const lease = data.leaseById[card.dataset.id];
    const tenant = data.tenantById[lease.tenant_id];

    if (btn.dataset.action === "remind") {
      const from = profile.business_name || profile.full_name;
      const exp = leaseExpiry(lease);
      const text = exp.state === "expired"
        ? `Dear ${tenant.full_name}, your lease for ${unitLabel(data, lease.unit_id)} ended on ${formatDate(lease.end_date)}. Please contact me to renew it. Thank you. - ${from}`
        : `Dear ${tenant.full_name}, your lease for ${unitLabel(data, lease.unit_id)} ends on ${formatDate(lease.end_date)}. Please let me know if you would like to renew. Thank you. - ${from}`;
      shareText("Lease reminder", text);
    }

    if (btn.dataset.action === "renew") {
      // Suggest one year after the current end date (or from today)
      const from = lease.end_date && lease.end_date > todayISO() ? lease.end_date : todayISO();
      const box = card.querySelector(".renew-box");
      box.innerHTML = `
        <form novalidate style="margin-top:14px">
          <div class="two-cols">
            <div class="field"><label>New end date</label><input type="date" name="end" value="${addMonths(from, 12)}"><p class="error"></p></div>
            <div class="field"><label>Rent (K/month)</label><input type="number" inputmode="decimal" step="0.01" name="rent" value="${esc(lease.monthly_rent)}"><p class="error"></p></div>
          </div>
          <p class="hint">A new rent starts from the next due date. Past months keep the old rent.</p>
          <div class="form-actions" style="margin-top:8px"><button class="btn btn-primary" type="submit">Save renewal</button></div>
        </form>`;
      const f = box.querySelector("form");
      f.addEventListener("submit", async (e) => {
        e.preventDefault();
        clearFieldErrors(f);
        const end = f.end.value;
        const rent = f.rent.value;
        let ok = true;
        if (!end) { setFieldError(f.end, "Choose the new end date."); ok = false; }
        else if (end <= todayISO()) { setFieldError(f.end, "The new end date must be in the future."); ok = false; }
        const rentErr = moneyError(rent);
        if (rentErr) { setFieldError(f.rent, rentErr); ok = false; }
        if (!ok) return focusFirstError(f);
        try {
          if (Number(rent) === Number(lease.monthly_rent)) {
            // Same rent: just move the end date
            await db.update("leases", lease.id, { end_date: end });
          } else {
            // New rent: close the old lease at the next due date and start
            // a new lease from that date. Old months keep the old rent,
            // and the tenant's balance carries over (see leaseLedger).
            const switchDate = leaseLedger(lease, data.payments).nextDue;
            if (end <= switchDate) {
              setFieldError(f.end, `With a new rent, the end date must be after ${formatDate(switchDate)}.`);
              return focusFirstError(f);
            }
            const oldValues = { status: lease.status, end_date: lease.end_date };
            await db.update("leases", lease.id, { status: "ended", end_date: switchDate });
            try {
              await db.insert("leases", {
                tenant_id: lease.tenant_id, unit_id: lease.unit_id, start_date: switchDate,
                end_date: end, monthly_rent: Number(rent), deposit: lease.deposit,
              });
            } catch (err) {
              await db.update("leases", lease.id, oldValues).catch(() => {});   // undo step 1
              throw err;
            }
          }
          await load();
          render();
          toast("Lease renewed");
        } catch (err) {
          showMessage(friendlyError(err));
        }
      });
    }
  });
})();
