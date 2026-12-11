/* add-property.js - Screen 1: Add Property */

(async function () {
  await startPage({ title: "Add Property", back: "more.html" });

  const form = $("#property-form");
  const button = form.querySelector("button[type=submit]");

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearFieldErrors(form);

    // .trim() removes spaces at the start/end ("  Ndola " -> "Ndola")
    const name = $("#name").value.trim();
    const address = $("#address").value.trim();
    const town = $("#town").value.trim();

    // ---- Validation: check everything, then show ALL errors at once ----
    let ok = true;
    if (name.length < 2) {
      setFieldError($("#name"), "Enter the property name (at least 2 letters).");
      ok = false;
    }
    if (!town) {
      setFieldError($("#town"), "Enter the town, e.g. Ndola.");
      ok = false;
    }
    if (!ok) return focusFirstError(form);

    setSaving(button, true);
    try {
      // Check for a duplicate name (easy mistake when the save is slow
      // and the landlord goes back and saves again).
      const existing = await db.list("properties");
      if (existing.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
        setFieldError($("#name"), "You already have a property with this name.");
        setSaving(button, false);
        return focusFirstError(form);
      }

      const property = await db.insert("properties", { name, address: address || null, town });
      toastAfterRedirect("Property saved. Now add its units.");
      // Go to Manage Units with this property selected
      location.href = "units.html?property=" + encodeURIComponent(property.id);
    } catch (err) {
      showMessage(friendlyError(err));
      setSaving(button, false);
    }
  });
})();
