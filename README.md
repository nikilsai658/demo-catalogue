# MAPEX — Pharmaceutical Products Catalogue

A pharmacy storefront with a full product catalogue and an admin panel, built with
**React 19 + TypeScript + Vite** on the front end and **json-server** as a REST
backend backed by `db.json`.

## Quick start

```bash
npm install
npm run dev        # starts json-server (port 3000) + Vite (port 5173) together
```

Open http://localhost:5173.

| Script            | What it does                                              |
| ----------------- | --------------------------------------------------------- |
| `npm run dev`     | API + web app together (via `concurrently`)               |
| `npm run server`  | json-server only → http://localhost:3000                  |
| `npm run client`  | Vite only (needs the server running)                      |
| `npm run reset-db`| Restores `db.json` from `db.seed.json` (original data)    |
| `npm run build`   | Type-check and build for production into `dist/`          |
| `npm run lint`    | ESLint                                                    |

### Demo accounts

| Role     | Email                | Password      |
| -------- | -------------------- | ------------- |
| Admin    | admin@gmail.com      | admin123      |
| Customer | customer@gmail.com   | customer123   |

Signing in as admin takes you straight to the **Admin panel** (`/admin`).

## Features

**Storefront**
- Home page with hero, category tiles and featured products
- Catalogue with search (name / brand / salt), category, OTC vs Rx, price range,
  in-stock filter, sorting and pagination — all executed by json-server queries
- Product detail with composition, dosage, side effects, stock status and related items
- Sign-in required for the cart: each user's cart is saved in the `carts` collection
  and restored on login; checkout pre-fills from the saved profile, order confirmation;
  placing an order decrements stock in the database
- Register / login, **My account** page (profile details from the database, editable;
  current cart; order stats and recent orders), "My orders" history, contact form

**Admin panel** (admin role only)
- **Dashboard** — products, orders, revenue, inventory value, low-stock alerts,
  products-per-category breakdown, recent orders
- **Products** — view every product in a sortable, searchable table;
  **add**, **edit**, **delete** (single or bulk), quick stock +/-, toggle featured,
  filter by category / low stock / out of stock, export catalogue as JSON
- **Categories** — add, edit (name, description, colour), delete empty categories
- **Orders** — filter by status, search, view details, change status
  (cancelling restocks the items)
- **Messages** — contact-form inbox with read/unread and delete
- **Customers** — accounts with order count and total spent

## Project structure

```
db.json               json-server database (users, categories, products, orders, messages, carts)
db.seed.json          pristine copy used by `npm run reset-db`
vite.config.ts        proxies /api/* → http://localhost:3000
src/
  api.ts              typed REST client for json-server + formatting helpers
  types.ts            domain types
  hooks.ts            useAsync / useDebounced
  context/            auth, cart and toast providers
  components/         layout, header/footer, product card, SVG product visuals, modal, etc.
  pages/              storefront pages
  pages/admin/        admin panel pages
```

## API (json-server v1)

The React app calls `/api/...`, which Vite forwards to json-server.

```
GET    /products?_page=1&_per_page=12&_sort=-price&_embed=category
GET    /products/:id?_embed=category
POST   /products            PATCH /products/:id        DELETE /products/:id
GET    /categories          POST / PATCH / DELETE
GET    /orders?_sort=-createdAt
POST   /orders              PATCH /orders/:id
GET    /users               POST /users          PATCH /users/:id
GET    /carts?_where={"userId":{"eq":"2"}}      POST /carts    PUT /carts/:id
GET    /messages            POST / PATCH / DELETE
```

> json-server v1 coerces plain query values (`?categoryId=1` is matched as the
> number `1`, so string ids never match). Filters are therefore sent through
> `_where`, which accepts typed JSON, e.g.
> `/products?_where={"categoryId":{"eq":"1"},"prescription":{"eq":false}}`.

## Notes

- This is a demo backend: passwords are stored in plain text in `db.json` and
  checked in the browser, and admin routes are protected only on the client.
  For production, use a real backend with hashed passwords and server-side
  authorisation.
- Product images are drawn as SVG illustrations from each product's dosage form and
  category colour, so the app has no external image dependencies.
- Medical information in the seed data is illustrative only and is not medical advice.

## Product photos

All product photos in `public/products/` are real photographs from
[Wikimedia Commons](https://commons.wikimedia.org), used under their free licences
(CC0 / public domain / CC BY / CC BY-SA). Each product's `imageCredit` and
`imageSource` in `db.json` record the author, licence and source page, and the
credit is shown on the product page as the licences require. Photos are
representative; replace them with your own product photography by setting a
product's photo URL in **Admin → Products → Edit**. Products without a photo fall
back to a generated pack illustration.
