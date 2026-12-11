/* announcement.js - Screen 7: Send Announcement
   In-app version: the announcement is SAVED (history) and opened in the
   phone's share menu so you can post it to WhatsApp/SMS yourself.
   Automatic SMS/WhatsApp sending is a later step (it needs a paid
   SMS provider and server code - never put SMS API keys in this app). */

(async function () {
  await startPage({ title: "Send Announcement", back: "more.html" });

  const form = $("#announce-form");
  const button = form.querySelector("button[type=submit]");
  let data, profile, announcements;

  async function load() {
    [data, profile, announcements] = await Promise.all([loadAll(), db.getProfile(), db.list("announcements")]);
  }
  try {
    await load();
  } catch (err) {
    $("#history").innerHTML = "";
    return showMessage(friendlyError(err));
  }

  // ---- "Send to" dropdown ----
  $("#to").innerHTML = '<option value="all">All tenants</option>' +
    data.properties.map((p) => `<option value="${p.id}">${esc(p.name)} tenants only</option>`).join("");

  // Current tenants for "all" or for one property
  function recipientsFor(to) {
    return data.activeLeases
      .filter((l) => to === "all" || data.unitById[l.unit_id].property_id === to)
      .map((l) => data.tenantById[l.tenant_id]);
  }
  function updateHint() {
    const n = recipientsFor($("#to").value).length;
    $("#recipients-hint").textContent = `${n} current tenant${n === 1 ? "" : "s"}`;
  }
  $("#to").addEventListener("change", updateHint);
  updateHint();

  // Live character counter
  $("#message").addEventListener("input", () => ($("#count").textContent = $("#message").value.length));

  const fullText = (a) => `${a.title}\n\n${a.message}\n\n- ${profile.business_name || profile.full_name}`;

  // ---- History ----
  function renderHistory() {
    const list = [...announcements].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    if (!list.length) {
      $("#history").innerHTML = `<p class="muted">Nothing sent yet.</p>`;
      return;
    }
    $("#history").innerHTML = list.map((a) => `
      <section class="card" data-id="${a.id}">
        <div class="card-row">
          <p class="card-title">${esc(a.title)}</p>
          <span class="card-sub nowrap">${esc(formatDate(a.created_at))}</span>
        </div>
        <p class="card-sub">To: ${esc(a.property_id ? (data.propertyById[a.property_id]?.name || "Deleted property") : "All tenants")}</p>
        <p style="white-space:pre-wrap;margin:8px 0">${esc(a.message)}</p>
        <button class="btn btn-secondary btn-small" type="button" data-share>${icon("share")}Share again</button>
      </section>`).join("");
  }
  renderHistory();

  $("#history").addEventListener("click", (e) => {
    if (!e.target.closest("[data-share]")) return;
    const a = announcements.find((x) => x.id === e.target.closest("[data-id]").dataset.id);
    shareText(a.title, fullText(a));
  });

  // ---- Save & share ----
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearFieldErrors(form);
    const to = $("#to").value;
    const title = $("#title").value.trim();
    const message = $("#message").value.trim();
    let ok = true;
    if (title.length < 3) { setFieldError($("#title"), "Enter a short title (at least 3 letters)."); ok = false; }
    if (message.length < 10) { setFieldError($("#message"), "Write the message (at least 10 characters)."); ok = false; }
    const recipients = recipientsFor(to);
    if (!recipients.length) { setFieldError($("#to"), "There are no current tenants here to send to."); ok = false; }
    if (!ok) return focusFirstError(form);

    setSaving(button, true);
    try {
      const saved = await db.insert("announcements", { property_id: to === "all" ? null : to, title, message });
      announcements.push(saved);
      renderHistory();
      form.reset();
      $("#count").textContent = "0";
      updateHint();

      // Show who to send it to (handy for a WhatsApp broadcast list)
      $("#recipients").innerHTML = `
        <section class="card">
          <p class="card-title">Saved. Send it to:</p>
          <ul class="list" style="margin-top:8px">${recipients.map((t) =>
            `<li class="card-row"><span>${esc(t.full_name)}</span><a href="tel:${esc(t.phone)}">${esc(formatPhone(t.phone))}</a></li>`).join("")}</ul>
        </section>`;
      await shareText(title, fullText(saved));
    } catch (err) {
      showMessage(friendlyError(err));
    } finally {
      setSaving(button, false);
    }
  });
})();
