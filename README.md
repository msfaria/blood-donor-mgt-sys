# Blood Donor Management System

Users register as blood donors, people in need search donors by blood group and location and send donation requests, and an admin monitors donors and requests from a dashboard.

- **Frontend:** HTML, CSS, vanilla JavaScript (`docs/`), hosted on GitHub Pages
- **Backend:** Node.js + Express REST API (`backend/`), hosted on Render
- **Database:** MongoDB Atlas (3 collections: `users`, `donors`, `bloodrequests`)

## Features

| Area | What it does |
|---|---|
| Accounts | Register with name, phone, optional email and password. Log in with **phone or email**. |
| Donor profile | Create, update or delete your donor profile (blood group, gender, district, area, last donation date). |
| Availability | Switch availability on/off. A donor who gave blood in the last 90 days is shown as unavailable automatically. |
| Search | Filter by blood group and district, search by area. Optionally include unavailable donors. Phone numbers are masked (`018******13`). |
| Requests | Send a request (patient, units, hospital, needed-by date). The donor accepts or declines. The requester marks it fulfilled, which sets the donor's last donation date to today. The donor's phone is revealed after they accept. |
| Admin dashboard | Totals: donors per blood group, available donors, pending requests. Block/unblock or delete donors, delete requests. **Import donors from the registration-form CSV.** |

## Project structure

```
blood-donor-system/
├── backend/                  Node.js API  → Render
│   ├── package.json
│   ├── .env.example          environment variables to set
│   └── src/
│       ├── server.js         app setup, routes, admin account
│       ├── db.js             MongoDB connection
│       ├── models/           User, Donor, BloodRequest
│       ├── middleware/       login checks
│       ├── routes/           auth, donors, requests, admin
│       └── utils/            helpers, CSV import logic
└── docs/                     Website  → GitHub Pages
    ├── index.html            login / register
    ├── search.html           find donors + send request
    ├── profile.html          donor profile + account
    ├── requests.html         received / sent requests
    ├── admin.html            admin dashboard + CSV import
    ├── css/style.css
    └── js/                   config.js (API URL), common.js, one script per page
```

## Database design

| Collection | Fields | Notes |
|---|---|---|
| users | name, phone, email, passwordHash, role, timestamps | phone unique (login); email optional, unique when given; role is "admin" or "user" |
| donors | userId (ref users), bloodGroup, gender, district, area, lastDonationDate, isAvailable, isBlocked, timestamps | one profile per user; bloodGroup one of A+, A-, B+, B-, AB+, AB-, O+, O-; index on (bloodGroup, district) |
| bloodrequests | requesterId (ref users), donorId (ref donors), patientName, bloodGroup, units, hospital, neededBy, status, timestamps | status is Pending, Accepted, Declined or Fulfilled; bloodGroup copied from the donor |

Donor search query:

```js
find({ bloodGroup, district, isAvailable: true, isBlocked: false,
       $or: [{ lastDonationDate: null }, { lastDonationDate: { $lte: today - 90 days } }] })
```

## Importing the registration-form CSV

Do **not** upload the CSV to GitHub: it contains real phone numbers and the repository is public. (`.gitignore` already blocks `*.csv` and `*.zip`.)

Import it through the website instead: **Admin Dashboard → Import donors (CSV)**.

- Each person gets an account. They log in with their **phone number** and the password set in `IMPORT_DEFAULT_PASSWORD`. They can change it on **My Profile**.
- Both column layouts of the form are handled.
- "Willing to donate = No" → availability off. Blank → on.
- The form timestamp becomes the registration date.
- Invalid rows (bad phone, bad blood group, empty) and duplicate phone numbers are skipped and listed in a report. The later duplicate is kept.
- Importing again is safe: people are matched by phone, so they are updated, not duplicated.

With the current file: **73 donors added, 8 rows skipped** (2 invalid blood groups, 2 invalid phones, 3 duplicates, 1 empty row).

---

# Deployment guide (step by step)

Do the steps in order. At each 📸 checkpoint, send the screenshots so they can be verified before you continue. **Hide passwords and connection strings** in screenshots.

## Step 1: MongoDB Atlas (database)

1. Go to https://cloud.mongodb.com and sign up or log in.
2. **Create a cluster:** choose the **Free (M0)** tier. Pick a region close to you (e.g. Mumbai or Singapore). Name it anything, e.g. `Cluster0`. Click **Create Deployment**.
3. **Create a database user** (Atlas asks right away, or go to **Security → Database Access → Add New Database User**):
   - Authentication: Password
   - Username: e.g. `blood_admin`
   - Password: use letters and numbers only (symbols like `@ : / ?` break the connection string). Save it somewhere.
   - Role: *Read and write to any database*
4. **Allow network access:** **Security → Network Access → Add IP Address → Allow Access from Anywhere** (`0.0.0.0/0`) → Confirm. Render has no fixed IP address, so this is needed.
5. **Get the connection string:** **Database → Connect → Drivers** → copy the string. It looks like:
   ```
   mongodb+srv://blood_admin:<db_password>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0
   ```
   Replace `<db_password>` with your password and add the database name `blood_donor` after `.net/`:
   ```
   mongodb+srv://blood_admin:YOURPASSWORD@cluster0.xxxxx.mongodb.net/blood_donor?retryWrites=true&w=majority&appName=Cluster0
   ```
   Keep this. It is your `MONGODB_URI`.

📸 **Checkpoint 1:** send (a) the cluster overview page, (b) the Network Access page showing `0.0.0.0/0`, and (c) the Database Access page showing your user.

## Step 2: GitHub repository

1. Go to https://github.com/new. Name the repository e.g. `blood-donor-system`, set it to **Public** (GitHub Pages is free only for public repos), and click **Create repository**.
2. On the new repo page click **uploading an existing file**. Drag in the **contents** of the project folder: `backend`, `docs`, `README.md`, `.gitignore`.
   - Do **not** upload `backend/node_modules` (if present), any `.env` file, or the CSV.
   - If your computer hides `.gitignore` (dot files), it's OK to skip it.
3. Click **Commit changes**.

📸 **Checkpoint 2:** send the repo's main page showing the file list (`backend/`, `docs/`, `README.md`).

## Step 3: Render (backend API)

1. Go to https://render.com and sign up with GitHub.
2. Click **New + → Web Service** and connect your `blood-donor-system` repository. Allow Render to access it if asked.
3. Fill in:

   | Setting | Value |
   |---|---|
   | Name | e.g. `blood-donor-api` (this becomes your URL) |
   | Region | the one closest to your Atlas region (e.g. Singapore) |
   | Branch | `main` |
   | Root Directory | `backend` |
   | Runtime / Language | Node |
   | Build Command | `npm install` |
   | Start Command | `npm start` |
   | Instance Type | **Free** |

4. Under **Environment Variables** add:

   | Key | Value |
   |---|---|
   | `MONGODB_URI` | the connection string from Step 1 |
   | `JWT_SECRET` | any long random text, e.g. `k8s2Lq9vXr41mPz7` |
   | `ADMIN_PHONE` | admin login phone, e.g. `01700000000` |
   | `ADMIN_PASSWORD` | admin password |
   | `ADMIN_EMAIL` | (optional) admin login email |
   | `ADMIN_NAME` | (optional) e.g. `Admin` |
   | `IMPORT_DEFAULT_PASSWORD` | password given to donors imported from the CSV, e.g. `donor123` |

5. Click **Deploy Web Service** and wait for the log to show:
   ```
   MongoDB connected
   Admin account ready (01700000000)
   API listening on port 10000
   ```
6. Open `https://<your-service-name>.onrender.com/api/health` in a browser. It should show `{"status":"ok", ...}`.

📸 **Checkpoint 3:** send (a) the service Settings (Root Directory, build/start commands), (b) the Environment page (**values hidden**), (c) the deploy log with the three lines above, and (d) the `/api/health` page.

> The free Render plan sleeps after about 15 minutes of no traffic. The first request after that takes up to a minute; the site shows "Waking up the server..." while it waits.

## Step 4: GitHub Pages (website)

1. In your GitHub repo, open `docs/js/config.js` → click the ✏️ (Edit) icon.
2. Replace the placeholder with your Render URL (keep `/api` at the end):
   ```js
   const RENDER_API_URL = 'https://blood-donor-api.onrender.com/api';
   ```
3. Click **Commit changes**.
4. Go to **Settings → Pages**. Under **Build and deployment**: Source = **Deploy from a branch**, Branch = **main**, Folder = **/docs** → **Save**.
5. Wait 1–2 minutes and refresh. The site URL appears at the top: `https://<your-username>.github.io/blood-donor-system/`.

📸 **Checkpoint 4:** send (a) the Pages settings showing the live URL, and (b) the site's login page opened from that URL.

## Step 5: Import donors and test

1. Open the site and log in with `ADMIN_PHONE` (or `ADMIN_EMAIL`) and `ADMIN_PASSWORD`. You land on the Admin Dashboard.
2. **Import donors (CSV)** tab → choose the CSV file → District: **Chattogram** → **Import**. Expect *73 added, 8 rows skipped*.
3. Log out. **Register** a new test user, then:
   1. On **Find Donors**, search O+ / Chattogram and send a request to a donor.
   2. Note the donor's name. As admin, the **Donors** tab shows their phone. Log in as that donor (phone + `IMPORT_DEFAULT_PASSWORD`) → **Requests → Received** → **Accept**.
   3. Log back in as the test user → **Requests → Sent** → the donor's phone is now visible → **Mark fulfilled**.
   4. Log in as admin. That donor now shows *Unavailable until …*, and the totals have updated.
4. In Atlas, open **Database → Browse Collections** (Data Explorer).

📸 **Checkpoint 5:** send (a) the import result, (b) the Admin Dashboard, (c) the Sent requests page after fulfilling, and (d) Atlas **Browse Collections** showing `users`, `donors` and `bloodrequests` in the `blood_donor` database.

---

## Running locally (optional)

Needs Node.js 18+ and a MongoDB connection string (Atlas works).

```bash
cd backend
cp .env.example .env      # then edit .env
npm install
npm start                 # API on http://localhost:5000
```

Serve the `docs/` folder with any static server, e.g. `npx serve docs` or VS Code Live Server. When the site is opened on `localhost`, `config.js` automatically uses `http://localhost:5000/api`.

## API reference

All paths start with `/api`. Every route except health, register and login needs `Authorization: Bearer <token>`.

| Method & path | Who | Purpose |
|---|---|---|
| `GET /health` | anyone | server check |
| `POST /auth/register` | anyone | create account |
| `POST /auth/login` | anyone | log in with `identifier` (phone or email) + `password` |
| `GET /auth/me`, `PUT /auth/me` | user | read / update own account |
| `PATCH /auth/password` | user | change password |
| `GET /donors?bloodGroup=&district=&area=&includeUnavailable=true` | user | search donors |
| `GET/POST/PUT/DELETE /donors/me` | user | own donor profile |
| `PATCH /donors/me/availability` | user | switch availability |
| `POST /requests` | user | send a request |
| `GET /requests/sent`, `GET /requests/received` | user | request lists |
| `PATCH /requests/:id/status` | donor / requester | Accepted, Declined (donor) · Fulfilled (requester) |
| `DELETE /requests/:id` | requester | cancel a pending request or remove a declined one |
| `GET /admin/stats` | admin | dashboard totals |
| `GET /admin/donors`, `PATCH /admin/donors/:id/block`, `DELETE /admin/donors/:id` | admin | manage donors |
| `GET /admin/requests`, `DELETE /admin/requests/:id` | admin | manage requests |
| `POST /admin/import` | admin | import donors from CSV rows |

## Troubleshooting

| Problem | Fix |
|---|---|
| Render log: `Startup failed: bad auth` | Wrong username or password in `MONGODB_URI`. |
| Render log: timeout / `querySrv` error | Atlas Network Access is missing `0.0.0.0/0`. |
| Site says "Cannot reach the server" | Check `RENDER_API_URL` in `docs/js/config.js` (must end with `/api`), and open `/api/health` to wake the server. |
| Admin login fails | Check `ADMIN_PHONE` / `ADMIN_PASSWORD` on Render, then redeploy. The admin account is refreshed on every start. |
| GitHub Pages shows 404 | Pages must use branch `main` and folder `/docs`; wait a couple of minutes after saving. |

This is a demo project: security is kept deliberately simple.
