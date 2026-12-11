/* more.js - "More" tab: links to the other screens, and sign out. */

(async function () {
  const user = await startPage({ title: "More", tab: "more" });

  const links = [
    ["Add property", "add-property.html", "property"],
    ["Manage units", "units.html", "units"],
    ["Add tenant", "add-tenant.html", "addTenant"],
    ["Lease reminders", "leases.html", "lease"],
    ["Send announcement", "announcement.html", "megaphone"],
    ["Monthly reports", "reports.html", "reports"],
  ];
  $("#links").innerHTML = links.map(([label, href, ic]) => `
    <li><a href="${href}" class="card-row" style="color:inherit;text-decoration:none">
      <span style="display:flex;gap:12px;align-items:center"><span style="color:var(--blue)">${icon(ic)}</span>${label}</span>
      <span class="muted">${icon("chevron")}</span>
    </a></li>`).join("");

  $("#signout-btn").innerHTML = icon("logout") + (db.isDemo ? "Reset demo data" : "Sign out");

  try {
    const profile = await db.getProfile();
    $("#profile-name").textContent = profile.full_name;
    $("#profile-sub").textContent = [user.email, formatPhone(profile.phone)].filter(Boolean).join(" · ");
  } catch (err) {
    showMessage(friendlyError(err));
  }

  $("#signout-btn").addEventListener("click", async () => {
    if (db.isDemo) {
      if (!confirm("Delete all demo data and start again with fresh fake data?")) return;
      db.resetDemo();
      location.href = "index.html";
      return;
    }
    await db.signOut();
    location.replace("login.html");
  });
})();
