# Fesgholi — فسقلی

Persian (RTL) storefront for an organic baby & children's clothing boutique, implemented
in React from the approved Google Stitch exports in the parent `ui/` folder (which are
kept untouched as read-only references).

```text
fesgholi-project/
├── front/   React + TypeScript + Vite frontend (runs standalone)
├── back/    Old map server, unused and isolated (the backend is `apps/api/`)
└── docs/    ui-inventory · routes-map · missing-assets · visual-qa
```

## Run

```bash
cd front
npm install
npm run dev
```

Open http://localhost:5173. Details, QA commands and demo behaviour: `front/README.md`.

## Status

- All approved screens implemented (storefront, cart & checkout, customer account,
  invoice, login, OTP, 404) with working routes and frontend state.
- Header, Footer and global theme taken only from `ui/index`.
- Payments, SMS/OTP and the contact form are **frontend demonstrations**; no backend or
  third-party service is contacted.
