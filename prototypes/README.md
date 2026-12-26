# Phase 0 prototypes

For review only. They are separate from the application and no production code uses them.

- Admin: open `admin-dashboard/index.html`. Working screens: dashboard, orders, variants. The other 15 modules are placeholders. The selector in the top bar switches the dashboard between data, loading, empty and error.
- Homepage: open `storefront-home/index.html`. The three themes work.

No server is needed. Keep the folder inside the repository: photos load from `front/public`.
All people, orders and figures in the admin are invented. Products and prices are the storefront's current demo data, and claims such as "organic" still need evidence.

Checks: `node prototypes/check-prototypes.cjs` (needs `npm ci` in `front/`); it also refreshes `screenshots/`.
