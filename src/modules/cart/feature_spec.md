# Cart feature

Authenticated shopping cart for the modular monolith. One cart per logged-in user. Stock is checked when lines change and reserved only when checkout creates an order.

## Layout

```
src/modules/cart/
├── controllers/cart.controller.ts
├── services/cart.service.ts
├── repositories/cart.repository.ts
├── models/schemas.ts
├── routes.ts
└── index.ts          # public entry: createCartRouter, cartService
```

MVC matches the products module. Routes use `authenticate` from `users/index.ts` and Zod via the shared `validate` middleware.

## Data model

- `Cart`: one row per user (`userId` unique). Created on the first add. Cascade-deleted with the user.
- `CartItem`: `cartId`, `productId`, `quantity`. Unique `(cartId, productId)`.
- The product foreign key exists so a line cannot point at a missing product id at the database. Cart code does not read the `products` or `orders` tables.

`GET /cart` with no row returns `{ id: null, items: [], itemCount: 0, subtotal: 0 }` and does not insert a cart.

## Endpoints

All routes require a Bearer access token. Prefix is `API_PREFIX` (default `/api/v1`).

| Method | Path | Success | Behavior |
|--------|------|---------|----------|
| GET | `/cart` | 200 | Current cart, or the empty payload above |
| POST | `/cart/items` | 201 | Add a line, or add to the quantity if the product is already in the cart |
| PATCH | `/cart/items/:productId` | 200 | Set the line quantity |
| DELETE | `/cart/items/:productId` | 200 | Remove one line |
| DELETE | `/cart` | 200 | Remove every line. The cart row stays |
| POST | `/cart/checkout` | 201 | Create an order from the lines, then clear them |

Cart response `data`:

- `id`, `items`, `itemCount` (sum of quantities), `subtotal` (available lines only, 2 decimal places)
- Each line: `productId`, `name`, `slug`, `unitPrice`, `quantity`, `lineTotal`, `available`

Prices are read live from the products module. They are not stored on the cart line. Checkout snapshots `unitPrice` inside `orderService.create` / `checkAndReserveStock`.

A line whose product is inactive or missing stays in the cart with `available: false`. Its `lineTotal` is omitted from `subtotal`. `name`, `slug`, `unitPrice`, and `lineTotal` are `null` when the product row is gone.

## Validation

- `productId`: cuid
- `quantity`: integer 1–100
- Checkout `shippingAddress` (optional): `line1`, `city`, `postalCode`, `country` (2 letters), optional `line2` and `state`. Same shape as order creation. The cart module defines its own schema and does not import orders models.

Adding the same product increments quantity. The resulting quantity must be at most 100 and at most current stock. Setting quantity uses the same caps.

## Cross-module rules

- Identity comes only from `req.user` set by `authenticate`.
- Availability, name, price, and stock come from `productService.getSnapshotsByIds`. That call does not decrement stock.
- Checkout calls `orderService.create` with the cart lines and optional shipping address. Cart items are cleared only after that call returns.
- If order creation fails, the cart is left unchanged. A failure after some stock was reserved but before the order row is written is existing orders behavior and is not handled here.

## Errors

| Case | Status | Message |
|------|--------|---------|
| Missing access token | 401 | Auth required |
| Add missing or inactive product | 404 | Product not found |
| Update when product is inactive or gone | 400 | Product is no longer available |
| Quantity above stock | 400 | Insufficient stock for product {name} |
| Quantity above 100 | 400 | Quantity cannot exceed 100 |
| Update, remove, or clear with no cart | 404 | Cart not found |
| Update or remove with no line | 404 | Cart item not found |
| Checkout with no cart or no lines | 400 | Cart is empty |
| Invalid body or params | 400 | Zod validation error |

## Out of scope

Guest carts and merging a guest cart on login are not implemented. A later step can expose `mergeGuestCart(userId, guestCartId)` from this module and call it from login through an event or a thin facade.
