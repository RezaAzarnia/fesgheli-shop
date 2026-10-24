# Fesgholi — Backend (placeholder)

Backend development has **not started yet**. This folder is intentionally empty apart
from this note.

The React frontend in `../front` currently runs fully on its own:

- Catalogue, orders, profile and addresses come from static modules in `front/src/data/`.
- Cart, wishlist, checkout details, session flag, profile edits, addresses and demo orders
  are kept in the browser (`localStorage`, keys prefixed with `fesgholi:`).
- Login/OTP, payments and the newsletter are **demonstration flows only** — no SMS is sent,
  no payment gateway is contacted, and no data leaves the browser.

When the backend is built, the natural integration points are the providers in
`front/src/context/` (`ShopProvider`, `AccountProvider`), which already expose every
read/write the pages need.
