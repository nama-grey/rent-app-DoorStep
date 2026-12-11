/* repairs.js - Screen 9: Repairs (photo + status)
   Status flow:  Open  ->  In progress  ->  Done   (and Done -> Reopen) */

(async function () {
  await startPage({ title: "Repairs", tab: "repairs" });
  $("#fab").innerHTML = icon("plus");

  let data, repairs;
  async function load() {
    [data, repairs] = await Promise.all([loadAll(), db.list("repair_requests")]);
  }
  try {
    await load();
  } catch (err) {
    $("#list").innerHTML = "";
    return showMessage(friendlyError(err));
  }

  let filter = "active";

  // Which button(s) each status gets
  const NEXT = {
    open: [["in_progress", "Start work"], ["done", "Mark done"]],
    in_progress: [["done", "Mark done"]],
    done: [["open", "Reopen"]],
  };
  const PRIORITY_ORDER = { urgent: 0, normal: 1, low: 2 };

  function render() {
    document.querySelectorAll("#filters button").forEach((b) => b.classList.toggle("active", b.dataset.filter === filter));
    const shown = repairs
      .filter((r) => filter === "all" || (filter === "active" ? r.status !== "done" : r.status === filter))
      // Urgent first, then oldest first (waiting longest)
      .sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || (a.created_at < b.created_at ? -1 : 1));

    if (!shown.length) {
      $("#list").innerHTML = repairs.length ? emptyHTML("Nothing here.") : emptyHTML("No repair requests yet.", "add-repair.html", "Report a repair");
      return;
    }

    $("#list").innerHTML = shown.map((r) => {
      const t = r.tenant_id ? data.tenantById[r.tenant_id] : null;
      return `
        <section class="card" data-id="${r.id}">
          <div style="display:flex;gap:12px">
            ${r.photo_path ? `<button type="button" data-photo style="padding:0;border:0;background:none"><img class="thumb" alt="Repair photo" data-path="${esc(r.photo_path)}"></button>` : ""}
            <div style="flex:1;min-width:0">
              <div class="card-row" style="align-items:flex-start">
                <p class="card-title">${esc(r.title)}</p>
                ${badge(REPAIR_STATUS_LABELS[r.status], r.status)}
              </div>
              <p class="card-sub">${esc(unitLabel(data, r.unit_id))}${t ? " · " + esc(t.full_name) : ""}</p>
              <p class="card-sub">Reported ${esc(formatDate(r.created_at))}${r.resolved_at ? " · Fixed " + esc(formatDate(r.resolved_at)) : ""}
                ${r.priority !== "normal" ? " " + badge(PRIORITY_LABELS[r.priority], r.priority) : ""}</p>
            </div>
          </div>
          ${r.description ? `<p style="margin:10px 0 0;white-space:pre-wrap">${esc(r.description)}</p>` : ""}
          <div class="btn-row" style="margin-top:12px">
            ${NEXT[r.status].map(([s, label]) => `<button type="button" class="btn ${s === "done" ? "btn-primary" : "btn-secondary"} btn-small" data-status="${s}">${label}</button>`).join("")}
          </div>
        </section>`;
    }).join("");

    // Load photo thumbnails AFTER the list is shown (the list appears
    // quickly; photos fill in as they arrive on slow connections).
    document.querySelectorAll("img[data-path]").forEach(async (img) => {
      try {
        img.src = await db.photoUrl(img.dataset.path);
      } catch {
        img.alt = "Photo unavailable";
      }
    });
  }

  $("#filters").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    filter = b.dataset.filter;
    render();
  });

  $("#list").addEventListener("click", async (e) => {
    // Tap a thumbnail to open the full photo
    const photoBtn = e.target.closest("[data-photo]");
    if (photoBtn) {
      const src = photoBtn.querySelector("img").src;
      if (!src) return;
      // A dark full-screen layer with the photo; tap anywhere to close
      const viewer = document.createElement("div");
      viewer.style.cssText = "position:fixed;inset:0;z-index:60;background:rgba(0,0,0,.9);display:grid;place-items:center;padding:16px";
      viewer.innerHTML = `<img src="${esc(src)}" alt="Repair photo" style="max-width:100%;max-height:100%;border-radius:12px">`;
      viewer.addEventListener("click", () => viewer.remove());
      document.body.append(viewer);
      return;
    }

    const btn = e.target.closest("button[data-status]");
    if (!btn) return;
    const id = btn.closest("[data-id]").dataset.id;
    const status = btn.dataset.status;
    btn.disabled = true;
    try {
      await db.update("repair_requests", id, {
        status,
        // remember WHEN it was fixed (for reports); clear it when reopened
        resolved_at: status === "done" ? new Date().toISOString() : null,
      });
      await load();
      render();
      toast(`Marked as ${REPAIR_STATUS_LABELS[status].toLowerCase()}`);
    } catch (err) {
      btn.disabled = false;
      showMessage(friendlyError(err));
    }
  });

  render();
})();
