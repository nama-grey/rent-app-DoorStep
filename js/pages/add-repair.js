/* add-repair.js - New repair request, with an optional photo.
   A phone camera photo is often 3-5 MB. On slow data that's too big,
   so we shrink it to max 1024 pixels wide as a JPEG (~100-200 KB). */

// Shrinks a photo file using a <canvas>. Returns a JPEG Blob.
function compressPhoto(file, maxSize = 1024, quality = 0.7) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      // Keep the shape (aspect ratio), but make the longest side <= maxSize
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not process the photo."))), "image/jpeg", quality);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("This file is not a photo the phone can read. Try another one."));
    };
    img.src = url;
  });
}

(async function () {
  await startPage({ title: "New Repair", back: "repairs.html" });

  const form = $("#repair-form");
  const button = form.querySelector("button[type=submit]");
  let data;
  try {
    data = await loadAll();
  } catch (err) {
    return showMessage(friendlyError(err));
  }

  if (!data.units.length) {
    $("#empty").hidden = false;
    $("#empty").innerHTML = emptyHTML("Add a property and its units first.", "add-property.html", "Add a property");
    return;
  }
  form.hidden = false;

  // ---- Unit dropdown, grouped by property ----
  $("#unit").innerHTML = '<option value="">Choose a unit...</option>' + data.properties.map((p) => {
    const units = data.units.filter((u) => u.property_id === p.id);
    if (!units.length) return "";
    return `<optgroup label="${esc(p.name)}">${units.map((u) => {
      const lease = data.activeLeaseByUnit[u.id];
      const t = lease ? data.tenantById[lease.tenant_id] : null;
      return `<option value="${u.id}">${esc(u.name)}${t ? " — " + esc(t.full_name) : ""}</option>`;
    }).join("")}</optgroup>`;
  }).join("");

  $("#unit").addEventListener("change", () => {
    const lease = data.activeLeaseByUnit[$("#unit").value];
    $("#tenant-hint").textContent = lease ? `Tenant: ${data.tenantById[lease.tenant_id].full_name}` : "";
  });

  // ---- Photo: shrink it as soon as it's chosen and show a preview ----
  let photoBlob = null;
  $("#photo").addEventListener("change", async () => {
    const file = $("#photo").files[0];
    clearFieldErrors(form);
    photoBlob = null;
    $("#preview").hidden = true;
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setFieldError($("#photo"), "Please choose a photo (JPG or PNG).");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setFieldError($("#photo"), "This photo is too big (over 20 MB).");
      return;
    }
    try {
      photoBlob = await compressPhoto(file);
      $("#preview").src = URL.createObjectURL(photoBlob);
      $("#preview").hidden = false;
    } catch (err) {
      setFieldError($("#photo"), err.message);
    }
  });

  // ---- Save ----
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearFieldErrors(form);
    const unitId = $("#unit").value;
    const title = $("#title").value.trim();
    let ok = true;
    if (!unitId) { setFieldError($("#unit"), "Choose which unit needs the repair."); ok = false; }
    if (title.length < 3) { setFieldError($("#title"), "Describe the problem in a few words."); ok = false; }
    if ($("#photo").files[0] && !photoBlob) { setFieldError($("#photo"), "Wait for the photo to load, or choose another."); ok = false; }
    if (!ok) return focusFirstError(form);

    const lease = data.activeLeaseByUnit[unitId];
    setSaving(button, true, photoBlob ? "Uploading photo..." : "Saving...");
    let photoPath = null;
    try {
      // 1) upload the photo, 2) save the repair with the photo's location
      if (photoBlob) photoPath = await db.uploadPhoto(photoBlob);
      await db.insert("repair_requests", {
        unit_id: unitId,
        tenant_id: lease ? lease.tenant_id : null,
        title,
        description: $("#description").value.trim() || null,
        priority: form.querySelector("input[name=priority]:checked").value,
        photo_path: photoPath,
      });
      toastAfterRedirect("Repair request saved");
      location.href = "repairs.html";
    } catch (err) {
      // Don't leave an orphan photo in storage if step 2 failed
      if (photoPath) await db.deletePhoto(photoPath).catch(() => {});
      showMessage(friendlyError(err));
      setSaving(button, false);
    }
  });
})();
