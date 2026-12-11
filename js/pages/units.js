/* units.js - Screen 3: Manage Units
   Pick a property, see its units (empty or let), add, edit or delete units. */

(async function () {
  await startPage({ title: "Property", back: "more.html" });

  let data;            // everything loaded from the database
  let propertyId;      // the property currently shown

  async function reload() {
    data = await loadAll();
  }

  try {
    await reload();
  } catch (err) {
    $("#content").innerHTML = "";
    return showMessage(friendlyError(err));
  }

  if (!data.properties.length) {
    $("#content").innerHTML = emptyHTML("You have no properties yet.", "add-property.html", "Add a property");
    return;
  }
  $("#content").innerHTML = "";
  $("#manage").hidden = false;

  // ---- Property dropdown ----
  $("#property").innerHTML = data.properties
    .map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join("");
  propertyId = getParam("property");
  if (!data.propertyById[propertyId]) propertyId = data.properties[0].id;
  $("#property").value = propertyId;
  $("#property").addEventListener("change", () => {
    propertyId = $("#property").value;
    render();
  });

  $("#prop-hero").insertAdjacentHTML("afterbegin", houseSVG());
  $("#property-picker").hidden = data.properties.length < 2;

  // ---- Draw the units of the chosen property ----
  function render() {
    const prop = data.propertyById[propertyId];
    const units = data.units.filter((u) => u.property_id === propertyId);
    const leases = units.map((u) => data.activeLeaseByUnit[u.id]).filter(Boolean);
    const today = todayISO();

    // "PROPERTY 01 OF 02"
    const n = data.properties.indexOf(prop) + 1;
    const two = (x) => String(x).padStart(2, "0");
    $("#prop-count").textContent = `Property ${two(n)} of ${two(data.properties.length)}`;
    $("#prop-title").textContent = prop.name;
    $("#prop-sub").textContent = `${[prop.address, prop.town].filter(Boolean).join(", ")} · ${units.length} unit${units.length === 1 ? "" : "s"}`;

    // Stats strip
    $("#stat-occupied").textContent = `${leases.length}/${units.length}`;
    $("#stat-rent").textContent = formatKShort(leases.reduce((s, l) => s + Number(l.monthly_rent), 0));
    const ends = leases.map((l) => l.end_date).filter((d) => d && d >= today).sort();
    $("#stat-next").textContent = ends.length
      ? parseDate(ends[0]).toLocaleDateString("en-GB", { month: "short" }) : "—";

    $("#delete-property").hidden = units.length > 0;   // only empty properties can be deleted

    if (!units.length) {
      $("#unit-list").innerHTML = `<li class="muted">No units yet. Add the first one below.</li>`;
      return;
    }

    // One ruled line per unit: name | tenant | how they stand this month
    const STAND = {
      paid: ["✓ Paid", "var(--paid)"],
      due: ["Due", "var(--due)"],
      overdue: ["Overdue", "var(--late)"],
    };
    $("#unit-list").innerHTML = units.map((u) => {
      const lease = data.activeLeaseByUnit[u.id];
      const tenant = lease ? data.tenantById[lease.tenant_id] : null;
      let status = "";
      if (tenant) {
        const led = tenantLedger(data, tenant.id, today);
        const [text, colour] = STAND[led.status] || ["", ""];
        status = `<span class="mono" style="font-size:12px;font-weight:600;color:${colour}">${esc(text.toUpperCase())}</span>`;
      }
      return `
        <li data-id="${u.id}">
          <span class="code">${esc(u.name)}</span>
          <span class="grow">
            ${tenant ? `<a href="tenant.html?id=${tenant.id}">${esc(tenant.full_name)}</a>`
                     : `<span class="muted" style="font-style:italic">Vacant</span>`}
            <br><span class="card-sub">${esc(formatK(u.monthly_rent))}/month</span>
          </span>
          ${tenant ? status : `<a href="add-tenant.html?unit=${u.id}" style="font-size:12px;font-weight:700;padding:12px 0">Add tenant</a>`}
          <button class="icon-btn" data-action="edit" aria-label="Edit ${esc(u.name)}" style="border:0;background:none;cursor:pointer">${icon("edit")}</button>
        </li>`;
    }).join("");
  }
  render();

  // ---- Edit / delete buttons ----
  // One listener on the whole list ("event delegation") instead of one
  // per button. It still works after we redraw the list.
  $("#unit-list").addEventListener("click", async (event) => {
    const btn = event.target.closest("button[data-action]");
    if (!btn) return;
    const li = btn.closest("li");
    const unit = data.unitById[li.dataset.id];

    if (btn.dataset.action === "delete") {
      if (!confirm(`Delete ${unit.name}? This cannot be undone.`)) return;
      try {
        await db.remove("units", unit.id);
        await reload();
        render();
        toast("Unit deleted");
      } catch (err) {
        showMessage(err.code === "23503"
          ? "This unit has old leases or repairs, so it can't be deleted (we keep the history)."
          : friendlyError(err));
      }
    }

    if (btn.dataset.action === "edit") {
      // Swap the row for a small edit form
      const isLet = Boolean(data.activeLeaseByUnit[unit.id]);
      li.innerHTML = `
        <form class="edit-form" novalidate style="flex:1;padding:10px 0">
          <div class="two-cols">
            <div class="field"><label>Unit name</label><input name="uname" value="${esc(unit.name)}" maxlength="40"><p class="error"></p></div>
            <div class="field"><label>Rent (K)</label><input name="urent" type="number" inputmode="decimal" step="0.01" value="${esc(unit.monthly_rent)}"><p class="error"></p></div>
          </div>
          <p class="hint">Changing the rent here does not change an existing lease.</p>
          <div class="btn-row"><button class="btn btn-primary btn-small" type="submit">Save</button>
          <button class="btn btn-ghost btn-small" type="button" data-cancel>Cancel</button></div>
          ${isLet ? "" : `<button class="btn btn-danger" type="button" data-action="delete">Delete this unit</button>`}
        </form>`;
      const f = li.querySelector("form");
      f.querySelector("[data-cancel]").addEventListener("click", render);
      f.addEventListener("submit", async (e) => {
        e.preventDefault();
        clearFieldErrors(f);
        const name = f.uname.value.trim();
        const rent = f.urent.value;
        let ok = true;
        if (!name) { setFieldError(f.uname, "Enter a name."); ok = false; }
        const rentErr = moneyError(rent, { allowZero: true });
        if (rentErr) { setFieldError(f.urent, rentErr); ok = false; }
        if (data.units.some((u) => u.id !== unit.id && u.property_id === propertyId && u.name.toLowerCase() === name.toLowerCase())) {
          setFieldError(f.uname, "Another unit here has this name."); ok = false;
        }
        if (!ok) return focusFirstError(f);
        try {
          await db.update("units", unit.id, { name, monthly_rent: Number(rent) });
          await reload();
          render();
          toast("Unit updated");
        } catch (err) {
          showMessage(friendlyError(err));
        }
      });
    }
  });

  // ---- Add a unit ----
  const form = $("#unit-form");
  const button = form.querySelector("button[type=submit]");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearFieldErrors(form);
    const name = $("#unit-name").value.trim();
    const rent = $("#unit-rent").value;
    let ok = true;
    if (!name) { setFieldError($("#unit-name"), "Enter a unit name, e.g. Flat 3."); ok = false; }
    else if (data.units.some((u) => u.property_id === propertyId && u.name.toLowerCase() === name.toLowerCase())) {
      setFieldError($("#unit-name"), "This property already has a unit with that name."); ok = false;
    }
    const rentErr = moneyError(rent);
    if (rentErr) { setFieldError($("#unit-rent"), rentErr); ok = false; }
    if (!ok) return focusFirstError(form);

    setSaving(button, true);
    try {
      await db.insert("units", { property_id: propertyId, name, monthly_rent: Number(rent) });
      await reload();
      render();
      form.reset();
      toast(`${name} added`);
    } catch (err) {
      showMessage(friendlyError(err));
    } finally {
      setSaving(button, false);
    }
  });

  // ---- Delete an empty property ----
  $("#delete-property").addEventListener("click", async () => {
    const prop = data.propertyById[propertyId];
    if (!confirm(`Delete ${prop.name}? This cannot be undone.`)) return;
    try {
      await db.remove("properties", propertyId);
      toastAfterRedirect("Property deleted");
      location.href = "units.html";
    } catch (err) {
      showMessage(friendlyError(err));
    }
  });
})();
