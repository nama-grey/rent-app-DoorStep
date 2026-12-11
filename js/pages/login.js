/* login.js - Sign in / Create account
   Passwords are handled ONLY by Supabase Auth, which stores a hash
   (scrambled one-way version), never the real password. We never save
   the password anywhere ourselves - not in localStorage, not in a table. */

(async function () {
  // The house and the PAID stamp from the design (drawn in common.js)
  $("#hero-house").insertAdjacentHTML("afterbegin", houseSVG("hero-house-svg"));
  $("#hero-slip").insertAdjacentHTML("beforeend", stampSVG("RENT TO ZAMBIA · RECEIVED · ", "hero-stamp"));

  // Demo mode: no login needed
  if (db.isDemo) {
    $("#demo-box").hidden = false;
    $("#start-btn").href = "index.html";
    return;
  }
  $("#auth-box").hidden = false;

  // "Start your rent book" jumps to the form, set to Create account
  $("#start-btn").addEventListener("click", () => setMode("signup"));
  $("#signin-link").addEventListener("click", () => setMode("signin"));

  // Already logged in? Go straight to the home screen.
  if (await db.getUser()) {
    location.replace("index.html");
    return;
  }

  const form = $("#auth-form");
  const button = $("#submit-btn");
  let mode = "signin";

  // Switching tabs shows/hides the extra sign-up fields
  function setMode(newMode) {
    mode = newMode;
    clearFieldErrors(form);
    $("#tab-signin").classList.toggle("active", mode === "signin");
    $("#tab-signup").classList.toggle("active", mode === "signup");
    document.querySelectorAll(".signup-only").forEach((el) => (el.hidden = mode !== "signup"));
    button.textContent = mode === "signin" ? "Sign in" : "Create account";
    // Helps password managers offer to SAVE a new password
    $("#password").autocomplete = mode === "signin" ? "current-password" : "new-password";
  }
  $("#tab-signin").addEventListener("click", () => setMode("signin"));
  $("#tab-signup").addEventListener("click", () => setMode("signup"));

  form.addEventListener("submit", async (event) => {
    event.preventDefault();   // stop the browser reloading the page
    clearFieldErrors(form);

    const email = form.email.value.trim();
    const password = form.password.value;   // don't trim passwords
    let ok = true;

    // ---- Validation ----
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFieldError(form.email, "Enter a valid email, e.g. name@gmail.com");
      ok = false;
    }
    if (!password) {
      setFieldError(form.password, "Enter your password.");
      ok = false;
    }

    let fullName = "", phone = null;
    if (mode === "signup") {
      fullName = form.full_name.value.trim();
      if (fullName.length < 2) {
        setFieldError(form.full_name, "Enter your full name.");
        ok = false;
      }
      phone = normalisePhone(form.phone.value);
      if (!phone) {
        setFieldError(form.phone, "Enter a Zambian mobile number, e.g. 0977 123 456.");
        ok = false;
      }
      if (password && (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password))) {
        setFieldError(form.password, "Use at least 8 characters with letters and numbers.");
        ok = false;
      }
    }
    if (!ok) return focusFirstError(form);

    // ---- Send to Supabase ----
    setSaving(button, true, mode === "signin" ? "Signing in..." : "Creating account...");
    try {
      if (mode === "signin") {
        await db.signIn(email, password);
        location.replace("index.html");
      } else {
        const result = await db.signUp(email, password, fullName, phone);
        if (result.needsConfirmation) {
          showMessage("Account created! Check your email and tap the confirmation link, then sign in here.", "success");
          setMode("signin");
        } else {
          location.replace("index.html");
        }
      }
    } catch (err) {
      // Supabase says "Invalid login credentials" - we don't reveal
      // whether the email or the password was wrong (security).
      const msg = /invalid login/i.test(err.message)
        ? "Email or password is wrong."
        : /not confirmed/i.test(err.message)
        ? "Please confirm your email first (check your inbox)."
        : friendlyError(err);
      showMessage(msg);
    } finally {
      setSaving(button, false);
      button.textContent = mode === "signin" ? "Sign in" : "Create account";
    }
  });
})();
