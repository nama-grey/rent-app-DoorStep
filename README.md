# Rent to Zambia: beginner's guide

A rent app for small landlords in Zambia (1–10 units). It's built with plain HTML, CSS, JavaScript and Supabase.

It runs in two modes:

| Mode | When | Data stored |
|---|---|---|
| **Demo** | `js/config.js` is empty (it is right now) | Fake data in this browser only (localStorage) |
| **Live** | You paste your Supabase URL and key into `js/config.js` | Your Supabase database, private to each landlord |

---

## 1. Try it now (demo mode)

1. Open the `rent-app` folder in VS Code (**File → Open Folder**).
2. Right-click `index.html` and choose **Open with Live Server**.
3. Press **F12**, click the phone icon, and choose a small phone size. Set throttling to **Slow 4G**.
4. Click around. To start again with fresh fake data, go to **More → Reset demo data**.

⚠️ Don't double-click `index.html`. Pages opened as `file://...` can't use the service worker or Supabase login.

---

## 2. How the files fit together

```
rent-app/
├── index.html ... more.html    one HTML file per screen
├── css/style.css               all styles (blue theme, cards, forms)
├── js/
│   ├── config.js               your Supabase URL + publishable key
│   ├── ledger.js               dates + rent maths (balances, overdue)
│   ├── db.js                   the ONLY file that talks to the database
│   ├── common.js               shared helpers: top bar, tab bar, validation, formatting
│   └── pages/*.js              one script per screen
├── supabase/schema.sql         all tables + security rules (run once)
├── manifest.json               makes it installable ("Add to Home screen")
├── sw.js                       service worker: offline + fast loading
└── icons/                      app icons
```

Every page loads its scripts in this order (the order matters):
`supabase CDN → config.js → ledger.js → db.js → common.js → pages/<screen>.js`

| Screen | File | What it does |
|---|---|---|
| Home | `index.html` | Summary card, alert banners, quick actions, tab bar |
| 1. Add Property | `add-property.html` | Name, address, town |
| 2. Add Tenant | `add-tenant.html` | Tenant + their lease, in one form |
| 3. Manage Units | `units.html` | Add, edit and delete units for each property |
| 4. Record Payment | `record-payment.html` | Saves a payment, then opens its receipt |
| Receipt | `receipt.html` | Automatic receipt: share, print/PDF, delete |
| Payments tab | `payments.html` | Payments month by month |
| 5. View Tenants | `tenants.html` + `tenant.html` | Balances, filters, reminder, end lease |
| 6. Lease Reminders | `leases.html` | Expired / ending soon / renew |
| 7. Send Announcement | `announcement.html` | Save + share to WhatsApp/SMS |
| 8. Reports | `reports.html` | Monthly report, print/PDF |
| 9. Repairs | `repairs.html` + `add-repair.html` | Photo upload + status |
| Login | `login.html` | Sign in / create account (live mode only) |

### How rent is calculated (`js/ledger.js`)
- A lease starting on **5 March** at **K 2,500** charges K 2,500 on 5 Mar, 5 Apr, 5 May, and so on.
- **Balance** = all rent charged so far minus all payments. A negative balance means credit.
- **Due** means rent was charged but isn't paid yet. **Overdue** means it's still unpaid **5 days** later (`GRACE_DAYS`).
- **Renewing with a new rent** ends the old lease on the next due date and starts a new one. Old months keep the old price, and debt or credit carries over.

---

## 3. Connect Supabase (live mode)

### Step A: create the database
1. In Supabase, open **SQL Editor → New query**.
2. Open `supabase/schema.sql`, copy **all** of it, paste it in, and click **Run**.
3. Check **Table Editor**. You should see 8 tables, each with a "RLS enabled" label.

⚠️ Run it **once**. Running it a second time gives "already exists" errors. That's harmless, and it means it already worked.

### Step B: set where email links point
In **Authentication → URL Configuration**, set **Site URL** to `http://127.0.0.1:5500` (your Live Server address).
⚠️ If you skip this, the "confirm your email" link opens `localhost:3000` and shows an error page.

### Step C: paste your keys
In **Project Settings → API**, copy the **Project URL** and the **publishable / anon key** into `js/config.js`:
```js
const SUPABASE_URL = "https://abcdxyz.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_...";
```
🔐 **Never** paste the secret / `service_role` key there. The anon key is safe to share **only because** RLS is on.

### Step D: test it
1. Reload the app. You'll land on **Sign in**. Use **Create account**, then confirm your email and sign in.
2. Add a property, a unit and a tenant, then record a payment.
3. **Security test (important):** create a **second** account in a private/incognito window. It must see **no** data from the first account. If it does, RLS is not set up: check Step A again.

---

## 4. Security basics used in this app
- **Passwords:** Supabase Auth stores only a hash. There's no password column anywhere in our tables.
- **Row Level Security:** every table has `landlord_id` with a policy `landlord_id = auth.uid()`. The database refuses anyone else's rows, even if someone edits the JavaScript.
- **Composite foreign keys** (`(unit_id, landlord_id)`): stop someone attaching a lease to another landlord's unit.
- **XSS:** every name or note shown on screen goes through `esc()` in `common.js`.
- **Photos:** stored in a **private** bucket under `<your user id>/...`. They're shown through links that expire after 1 hour.
- **No double saves:** buttons are disabled while saving, so a double-tap can't record a payment twice.

---

## 5. Install on a phone
The service worker only works on `localhost` or **https**. To test on a real Android phone you need to host the folder on https. Free options are **Netlify Drop**, **Cloudflare Pages** or **GitHub Pages**: upload the `rent-app` folder. Then:
1. Add the new https address to Supabase's **Site URL / Redirect URLs**.
2. Open the address in Chrome on the phone and choose **⋮ → Add to Home screen / Install app**.

---

## 6. Common mistakes (read before changing code!)
1. **Changes don't show up?** The service worker is serving old files. In Chrome DevTools, open **Application → Service Workers** and tick **Update on reload**. Before publishing a change, bump `CACHE_VERSION` in `sw.js` (`rentapp-v1` → `rentapp-v2`).
2. **Adding a new page or JS file?** Also add it to `APP_FILES` in `sw.js`, or it won't work offline. ⚠️ A misspelled file name in that list stops the whole offline cache from installing.
3. **Got `[object Promise]` or `undefined` data?** You forgot `await` before a `db.` call.
4. **"new row violates row-level security policy"** means you're not logged in, or you tried to save someone else's `landlord_id`.
5. **Free Supabase projects pause** after about 1 week without use. Restore it from the dashboard.
6. **Dates:** always use `todayISO()`, `parseDate()` and `addMonths()` from `ledger.js`, never `new Date("2026-03-05")`. The latter is read as UTC and can be a day off.

## 7. Not built yet (later steps, as agreed)
- Automatic SMS/WhatsApp sending. For now, reminders, receipts and announcements open the phone's **share menu**. Real sending needs a paid SMS provider and server code (Supabase Edge Functions), and its API key must **never** go in these files.
- Tenant logins. Only landlords log in for now.
