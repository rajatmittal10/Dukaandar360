<div align="center">

<img src="docs/banner.svg" alt="Dukaandar360: your whole dukaan in one app" width="100%"/>

### Billing · Stock · Purchases · Udhaar · GST · Staff · Profit, in one app built for Indian shops

A full-stack business app for any Indian shop that keeps stock: kirana, pharmacy, hardware, clothing, electronics and more.
It handles the counter, the godown, the khata and the staff register in one place.

[Features](#-features) · [Screenshots](#-screenshots) · [Architecture](#-architecture) · [Engineering highlights](#-engineering-highlights) · [Run it locally](#-run-it-locally)

</div>

---

## ✨ At a glance

| | |
|---|---|
| 🧾 **Billing in seconds** | Item search, barcode scanning with the camera, `F2` / `F4` shortcuts, GST bills, UPI QR, thermal or A4 print, WhatsApp share |
| 📦 **Stock that never lies** | Every change is a stock movement; purchases, sales, returns and damage all go through one ledger |
| 💸 **Udhaar (credit) tracking** | Who owes how much, part payments and the full history per customer |
| 📷 **Reads supplier bills** | Take a photo of a printed bill and the purchase form fills itself, read on your own computer |
| 👥 **Staff and salary** | Attendance with in/out times, salary worked out from attendance, advances cut automatically, staff logins with limited access |
| 📊 **Profit and GST** | Real profit after cost of goods and expenses, GST collected vs paid, money in and out by payment mode |
| 🌐 **10 Indian languages** | English, हिन्दी, मराठी, ગુજરાતી, বাংলা, தமிழ், తెలుగు, ಕನ್ನಡ, മലയാളം, ਪੰਜਾਬੀ on every screen |
| 🔒 **Free and private** | Only free and open-source tools. No paid services, no API keys, no outside APIs |

<div align="center">
<img src="docs/flow.svg" alt="How it works: supplier bill, stock goes up, customer bill, profit and GST" width="100%"/>
</div>

---

## 📸 Screenshots

> All data in these screenshots is made up for the demo.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/dashboard.png" alt="Home dashboard"/><p align="center"><b>Home:</b> today's sales, profit, udhaar and low stock</p></td>
    <td width="50%"><img src="docs/screenshots/dashboard-dark.png" alt="Home dashboard in dark mode"/><p align="center"><b>Dark mode</b></p></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/billing.png" alt="Billing counter"/><p align="center"><b>Billing counter:</b> search or scan, GST worked out live</p></td>
    <td><img src="docs/screenshots/invoice.png" alt="GST tax invoice with UPI QR"/><p align="center"><b>Tax invoice:</b> CGST/SGST split, UPI QR for the balance</p></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/stock.png" alt="Stock list"/><p align="center"><b>Stock:</b> live quantities, low-stock alerts, stock value</p></td>
    <td><img src="docs/screenshots/purchase-new.png" alt="New purchase with bill reading"/><p align="center"><b>Purchases:</b> attach the bill photo or let the app read it</p></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/udhaar.png" alt="Udhaar customers"/><p align="center"><b>Udhaar:</b> who owes you, and how much</p></td>
    <td><img src="docs/screenshots/finance.png" alt="Profit and loss"/><p align="center"><b>Finance:</b> profit and loss, GST, money in and out</p></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/attendance.png" alt="Staff attendance"/><p align="center"><b>Attendance:</b> one tap per person, in/out times</p></td>
    <td><img src="docs/screenshots/salary.png" alt="Salary"/><p align="center"><b>Salary:</b> from attendance, advances cut automatically</p></td>
  </tr>
</table>

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/dashboard-hindi.png" alt="App in Hindi"/><p align="center"><b>हिन्दी</b> and 8 more Indian languages</p></td>
    <td width="25%"><img src="docs/screenshots/mobile-dashboard.png" alt="Phone: home"/><p align="center"><b>Phone</b></p></td>
    <td width="25%"><img src="docs/screenshots/mobile-billing.png" alt="Phone: billing"/><p align="center"><b>Bill on a phone</b></p></td>
  </tr>
</table>

---

## 🧩 Features

<details open>
<summary><b>🧾 Billing (the counter)</b></summary>

- Fast item search, and **barcode scanning with the phone or laptop camera**
- Keyboard-first for a busy counter: `F2` to search, `F4` to save the bill
- Shelf prices include GST; the bill shows the **CGST / SGST split** per rate
- Bill-level discount spread fairly across items, total rounded to the rupee
- Pay by **cash, UPI, card or udhaar** (credit), including part payment now
- **UPI QR code** on screen and on the bill, for the exact amount due
- Print on **80 mm thermal** receipt paper or A4, or **share on WhatsApp**
- Bill numbers per financial year (`INV/2026-27/0042`)
- Cancelling a bill puts the stock back and removes the unpaid udhaar
</details>

<details>
<summary><b>📦 Stock and purchases</b></summary>

- Items with category, unit (pcs, kg, g, litre, ml, box, packet, dozen, metre…), sale price, GST rate, HSN code and reorder level
- **Starter categories** for each business type, picked at sign-up
- **Low-stock alerts** on the home screen and in the stock list
- Damage, corrections and manual changes, each with a reason, and a **full movement history** for every item
- **Weighted-average cost**, so profit stays right when buying prices change
- Purchases from suppliers raise stock automatically; **edit, cancel or return** items to the supplier
- New items can be created right from the supplier's bill
- **Bill photo** saved with every purchase (view, replace, remove)
- **Read bill from photo:** fills in the supplier, bill number, date and items from a printed bill and matches names to your own items. You check every line before saving
- Suppliers: amount owed, payments and history
</details>

<details>
<summary><b>💸 Money</b></summary>

- **Udhaar:** every customer's balance, collect payments, full history
- **Expenses** by category (rent, electricity, salary…)
- **Profit and loss** for today, this week, this month, last month, this financial year or any dates
- **GST summary:** collected on sales vs paid on purchases
- **Money in and out** by cash, UPI, card and bank
</details>

<details>
<summary><b>👥 Staff (owner only)</b></summary>

- Daily attendance (present, half day or absent) with in/out times and hours worked
- Weekly off per person
- **Monthly salary from attendance**; advances are taken off automatically
- Salary and advances go to Finance as expenses by themselves
- **Staff logins:** a staff member can bill, add stock and purchases, and collect udhaar, but never sees profit, Finance or other staff. The owner can change their password or turn the login off at any time, and it takes effect **immediately**
</details>

<details>
<summary><b>🌐 Everywhere</b></summary>

- **10 languages** on every screen, switchable at any time
- **Light, dark or follow-the-device** theme
- Works on **phones** (bottom tab bar) and desktops (side menu)
- Smooth, meaningful animations that respect "reduce motion"
</details>

---

## 🏗 Architecture

```mermaid
flowchart LR
    subgraph Browser["🖥️ apps/web · React 19 + Vite"]
        UI[Pages and components] --> RQ[TanStack Query cache]
        UI --> I18N[i18next · 10 languages]
    end

    subgraph Server["⚙️ apps/api · Express 5"]
        MW[Auth · validation · rate limit · Helmet] --> MOD[Modules<br/>billing · stock · purchases<br/>udhaar · finance · staff · scan]
        MOD --> OCR[Tesseract.js<br/>bill reading, runs locally]
    end

    SH[["📦 packages/shared<br/>Zod schemas · GST and bill maths · money helpers"]]

    RQ -- "HTTP / JSON" --> MW
    MOD -- Prisma --> DB[(PostgreSQL)]
    SH -.same rules.- UI
    SH -.same rules.- MOD
```

**One source of truth for the rules.** The browser and the server import the same Zod schemas and the same GST and bill maths from `packages/shared`, so a bill can never show one total on screen and save another.

### Saving a bill, step by step

```mermaid
sequenceDiagram
    autonumber
    participant C as Counter (browser)
    participant A as API
    participant D as PostgreSQL
    C->>A: POST /api/invoices (items, payment)
    A->>A: Check the input (shared Zod schema)
    A->>D: BEGIN transaction
    A->>D: Load items: price, GST and cost come from the database, never the browser
    A->>A: Bill maths (shared): discount spread, CGST/SGST split, round-off
    A->>D: Next invoice number (atomic counter per financial year)
    A->>D: Insert the invoice and its lines, with a cost snapshot for profit
    A->>D: Stock movements: stock = stock − qty (atomic UPDATE)
    A->>D: Udhaar: customer balance up by the unpaid part
    A->>D: Audit log entry
    A->>D: COMMIT (or roll back everything)
    A-->>C: 201 Created → print, QR, WhatsApp
```

---

## 🛠 Engineering highlights

| Area | What was done | Why it matters |
|---|---|---|
| **Money** | Stored as whole **paise**, GST rates as **basis points** | No floating-point rounding errors in totals |
| **Stock** | Every change is an append-only **stock movement**; current stock is a cache of their sum | Stock can always be explained and checked |
| **Concurrency** | Stock changes are atomic `UPDATE … SET stock = stock + x` inside one transaction; purchases lock item rows (`FOR UPDATE`) while updating the average cost | Two counters billing at once never overwrite each other |
| **Costing** | **Weighted-average cost** on each purchase, and a cost snapshot on every bill line | Profit stays right when buying prices change |
| **History** | Stock history is never rewritten: edits, returns and cancellations add new correcting movements | Like real accounting: a clear audit trail |
| **Auth** | 15-minute JWT access token + **rotating refresh tokens** in an httpOnly cookie | A stolen token is short-lived and can't be read by scripts |
| **Theft detection** | A reused refresh token logs out the **whole token family** | Detects and stops a copied session |
| **Instant revoke** | Every request re-checks the account in the database | Turning off a staff login works immediately |
| **Passwords** | **Argon2** hashing, login rate limiting | Resistant to brute force and leaked-hash cracking |
| **Isolation** | Every query is scoped to the user's own shop | One shop can never see another's data |
| **Validation** | Same Zod schemas on client and server | Clear errors in the form, and the server still trusts nothing |
| **i18n** | Strictly typed translations: a missing key **fails the type check** | All 10 languages stay complete |
| **Bill reading** | Tesseract runs inside the server; an item line is accepted only when *qty × rate = amount* | Works offline and doesn't guess silently |
| **Audit** | Important actions are written to an audit log | Who changed what, and when |

---

## 🧰 Tech stack

| Layer | Tools |
|---|---|
| **Frontend** | React 19 · TypeScript · Vite · Tailwind CSS 4 · React Router 7 · TanStack Query · React Hook Form · Zustand · i18next · Motion · ZXing (barcodes) · qrcode |
| **Backend** | Node.js · Express 5 · TypeScript · Prisma ORM · Zod · Pino · Multer · Tesseract.js |
| **Database** | PostgreSQL |
| **Security** | Argon2 · JWT · httpOnly cookies · Helmet · express-rate-limit · CORS |
| **Tooling** | npm workspaces monorepo · tsup · tsx · concurrently |

---

## 📁 Project structure

```
Dukaandar360/
├─ apps/
│  ├─ api/                    Express REST API
│  │  ├─ prisma/              database schema (23 tables) and migrations
│  │  └─ src/
│  │     ├─ config/           environment checks at startup
│  │     ├─ lib/              stock ledger, tokens, uploads, OCR, audit log
│  │     ├─ middleware/       auth, validation, error handling
│  │     └─ modules/          auth · shop · categories · products · suppliers · purchases
│  │                          scan · customers · invoices · finance · staff
│  └─ web/                    React app
│     └─ src/
│        ├─ pages/            one file per screen
│        ├─ features/         billing, inventory, purchases, sales, finance, staff, auth
│        ├─ components/       layout, menu, modals, shared UI, motion
│        └─ i18n/             10 language files
├─ packages/
│  └─ shared/                 schemas, GST and bill maths, money and date helpers
└─ docs/                      README images
```

---

## 🚀 Run it locally

**You need:** Node.js 20+ and PostgreSQL. Nothing else: bill reading comes with `npm install`.

```bash
# 1. Install
npm install

# 2. Settings: copy the example, then set DATABASE_URL and JWT_ACCESS_SECRET
cp apps/api/.env.example apps/api/.env
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"   # a strong secret

# 3. Create the tables
npm run db:migrate

# 4. Start the API and the web app together
npm run dev
```

Open **http://localhost:5173**, sign up, pick your business type and start billing.
The API runs on http://localhost:4000.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the API and web app together |
| `npm run db:migrate` | Applies database changes |
| `npm run typecheck` | Type-checks every package |
| `npm run build` | Production build of the API and web app |
| `npm run db:studio -w @ims/api` | Opens Prisma Studio to browse the data |

---

## 🔒 Privacy and cost

- **100% free and open source.** No paid services and no subscriptions.
- **No outside APIs and no API keys.** The app talks only to its own server and your own database. Fonts, the barcode reader and the bill reader all run from the installed packages.
- **Your data stays with you.** Bill photos (`apps/api/uploads/`) and settings (`apps/api/.env`) are ignored by git.
- The only outside link is **Share on WhatsApp**, a normal link that opens WhatsApp when you click it.

---

## 🗺 Roadmap

- [x] Billing, GST, UPI QR, thermal print, WhatsApp share
- [x] Stock ledger, purchases, returns, suppliers
- [x] Udhaar, expenses, profit and GST reports
- [x] Staff attendance, salary, advances and staff logins
- [x] 10 languages, dark mode, phone layout
- [x] Reading printed supplier bills from a photo
- [ ] Automated test suite
- [ ] Backup and restore of the database
- [ ] GSTR-1 / GSTR-3B exports for the accountant
- [ ] Hosted demo

<div align="center">

<br/>

**Made for the Indian dukaandar** 🇮🇳

</div>
