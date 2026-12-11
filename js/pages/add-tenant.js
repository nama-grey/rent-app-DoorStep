/* add-tenant.js - Screen 2: Add Tenant (creates the tenant AND their lease) */

(async function () {
  await startPage({ title: "Add Tenant", back: "tenants.html" });

  const form = $("#tenant-form");
  const button = form.querySelector("button[type=submit]");
  let data;

  try {
    data = await loadAll();
  } catch (err) {
    return showMessage(friendlyError(err));
  }

  // ---- Fill the unit dropdown with EMPTY units, grouped by property ----
  const vacant = data.units.filter((u) => !data.activeLeaseByUnit[u.id]);
  if (!vacant.length) {
    $("#no-units").hidden = false;
    $("#no-units").innerHTML = data.units.length
      ? emptyHTML("All your units have tenants. Add another unit first, or end a lease.", "units.html", "Manage units")
      : emptyHTML("You need a property with units before adding a tenant.", "add-property.html", "Add a property");
    return;
  }
  form.hidden = false;

  let options = '<option value="">Choose a unit...</option>';
  for (const prop of data.properties) {
    const units = vacant.filter((u) => u.property_id === prop.id);
    if (!units.length) continue;
    options += `<optgroup label="${esc(prop.name)}">` +
      units.map((u) => `<option value="${u.id}">${esc(u.name)} — ${esc(formatK(u.monthly_rent))}</option>`).join("") +
      "</optgroup>";
  }
  $("#unit").innerHTML = options;

  // When a unit is picked, copy its usual rent into the rent box
  $("#unit").addEventListener("change", () => {
    const unit = data.unitById[$("#unit").value];
    if (unit && Number(unit.monthly_rent) > 0) $("#rent").value = unit.monthly_rent;
  });

  // Pre-select a unit if we came from Manage Units (?unit=...)
  const preUnit = getParam("unit");
  if (preUnit && vacant.some((u) => u.id === preUnit)) {
    $("#unit").value = preUnit;
    $("#unit").dispatchEvent(new Event("change"));
  }
  $("#start").value = todayISO();

  // ---- Save ----
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearFieldErrors(form);

    const fullName = $("#full_name").value.trim();
    const phone = normalisePhone($("#phone").value);
    const nrc = $("#nrc").value.trim();
    const unitId = $("#unit").value;
    const rent = $("#rent").value;
    const start = $("#start").value;
    const end = $("#end").value;
    const deposit = $("#deposit").value;
    let ok = true;

    if (fullName.length < 2) { setFieldError($("#full_name"), "Enter the tenant's full name."); ok = false; }
    if (!phone) { setFieldError($("#phone"), "Enter a Zambian mobile number, e.g. 0977 123 456."); ok = false; }
    if (nrc && !/^\d{6}\/\d{2}\/\d$/.test(nrc)) { setFieldError($("#nrc"), "NRC format is 123456/10/1 (or leave it empty)."); ok = false; }
    if (!unitId) { setFieldError($("#unit"), "Choose which unit the tenant will rent."); ok = false; }
    const rentErr = moneyError(rent);
    if (rentErr) { setFieldError($("#rent"), rentErr); ok = false; }
    if (!start) { setFieldError($("#start"), "Choose the date the lease starts."); ok = false; }
    if (end && start && end <= start) { setFieldError($("#end"), "End date must be after the start date."); ok = false; }
    const depErr = deposit === "" ? "" : moneyError(deposit, { allowZero: true });
    if (depErr) { setFieldError($("#deposit"), depErr); ok = false; }
    // Same phone twice is usually a mistake (tenant already added)
    if (phone && data.tenants.some((t) => t.phone === phone && data.activeLeaseByTenant[t.id])) {
      setFieldError($("#phone"), "A current tenant already has this phone number.");
      ok = false;
    }
    if (!ok) return focusFirstError(form);

    setSaving(button, true);
    let tenant = null;
    try {
      // Step 1: save the person
      tenant = await db.insert("tenants", {
        full_name: fullName, phone, nrc_number: nrc || null, notes: $("#notes").value.trim() || null,
      });
      // Step 2: save the lease that links the person to the unit
      await db.insert("leases", {
        tenant_id: tenant.id, unit_id: unitId, start_date: start, end_date: end || null,
        monthly_rent: Number(rent), deposit: Number(deposit || 0),
      });
      toastAfterRedirect("Tenant saved");
      location.href = "tenant.html?id=" + encodeURIComponent(tenant.id);
    } catch (err) {
      // If step 2 failed, remove the half-saved tenant so we don't leave
      // a tenant with no lease behind.
      if (tenant) await db.remove("tenants", tenant.id).catch(() => {});
      showMessage(friendlyError(err));
      setSaving(button, false);
    }
  });
})();
