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
