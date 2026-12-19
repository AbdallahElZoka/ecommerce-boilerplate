# PaymentGateway feature

Stripe Checkout payments for existing orders in the modular monolith. A logged-in user pays a `PENDING` order on Stripe’s hosted Checkout page. The order becomes `CONFIRMED` only after a verified Stripe webhook.

## Layout

```
src/modules/payment-gateway/
├── controllers/payment.controller.ts
├── services/payment.service.ts
├── repositories/payment.repository.ts
├── models/schemas.ts
├── routes.ts
├── index.ts          # public entry: createPaymentGatewayRouter, paymentService
└── feature_spec.md
```

MVC matches the products module. Authenticated routes use `authenticate` from `users/index.ts` and Zod via the shared `validate` middleware. The webhook uses Stripe signature verification and raw body parsing (mounted before `express.json` in `app.ts`).

## Data model

- `Payment`: one row per order (`orderId` unique). Stores amount, currency, status, and Stripe ids.
- `PaymentStatus`: `PENDING | SUCCEEDED | FAILED | CANCELLED | EXPIRED`.
- `stripeCheckoutSessionId` is unique. `stripePaymentIntentId` is optional and filled from the session when available.
- Cascade: deleting an order deletes its payment. The payment module does not query `orders` or `users` tables; it calls `orderService` for ownership and confirmation.

Order status reuse: unpaid orders stay `PENDING`; successful payment promotes them to `CONFIRMED`. No new `OrderStatus` values.

## Endpoints

Authenticated routes require a Bearer access token. Prefix is `API_PREFIX` (default `/api/v1`).

| Method | Path | Success | Behavior |
|--------|------|---------|----------|
| POST | `/payments/checkout` | 201 | Create (or reuse) a Stripe Checkout Session for a `PENDING` order owned by the caller |
| GET | `/payments/me/:orderId` | 200 | Payment row for that order, scoped to the caller |
| POST | `/payments/webhook` | 200 | Stripe webhook; verifies signature; confirms payment and order |

Checkout response `data`:

- `paymentId`, `checkoutUrl`, `sessionId`, `status`

Payment status response `data`:

- `id`, `orderId`, `amount`, `currency`, `status`, `stripeCheckoutSessionId`, `stripePaymentIntentId`, `createdAt`, `updatedAt`

Webhook response `data`: `{ received: true }`.

## Validation

- `orderId` (checkout body and status params): cuid
- Checkout creates a session only when the order is `PENDING` and belongs to `req.user`
- Amounts sent to Stripe are integer cents (`totalAmount * 100`)
- Currency comes from `STRIPE_CURRENCY` (default `usd`)

## Cross-module rules

- Identity comes only from `req.user` set by `authenticate` (checkout and status).
- Order ownership and confirmation go through `orderService.getForUser` / `orderService.markConfirmed` exported from `orders/index.ts`.
- Payment-gateway never imports order repositories or Prisma order models for business rules beyond its own `Payment` table.
- Orders never call Stripe; only this module talks to the Stripe SDK.

## Errors

| Case | Status | Message |
|------|--------|---------|
| Missing access token | 401 | Auth required |
| Order not found / not owned | 404 | Order not found |
| Order not `PENDING` | 400 | Order is not payable |
| Payment already succeeded | 409 | Payment already completed |
| Payment row missing for status | 404 | Payment not found |
| Invalid Stripe webhook signature | 400 | Invalid webhook signature |
| Invalid body or params | 400 | Zod validation error |
| Stripe API failure | 502 / 500 | Payment provider error |

## Out of scope

Refunds, multi-provider gateways, PaymentIntent + Stripe Elements, guest checkout, and automatic stock release on abandoned Checkout sessions are not implemented.
