# Kerbstall architecture

Kerbstall is one modular Spring Boot service, a React Native (Expo) app with a customer mode and a business mode, and a Next.js web app. Data and file storage live on Supabase; sign-in belongs to the API. Redis holds slot holds, rate-limit buckets and short-lived cache.

## System overview

```mermaid
flowchart LR
  subgraph Clients
    M[Mobile app<br/>Expo, customer + business modes]
    W[Next.js web<br/>booking sites, story links,<br/>marketplace, dashboard, admin]
  end
  subgraph AWS
    ALB[ALB + ACM] --> API[Spring Boot API<br/>ECS Fargate]
  end
  subgraph Supabase
    PG[(Postgres + PostGIS)]
    ST[Storage]
  end
  R[(Redis)]
  M -- JWT --> ALB
  W -- JWT / anonymous --> ALB
  API --> PG
  API --> R
  API -- signed upload URLs --> ST
  API --> EXT[Stripe, Paystack, Flutterwave,<br/>Stripe Identity, Smile ID,<br/>Twilio, Termii, WhatsApp Cloud,<br/>Resend, Expo Push, Cloudflare, Claude]
  EXT -- webhooks --> ALB
  CF[Cloudflare for SaaS<br/>custom hostnames] --> W
```

## Backend modules

Each module is a package `com.plug.<module>` with four layers:

| Layer | Holds | May depend on |
|---|---|---|
| `api` | REST controllers, request/response records | own `app` |
| `app` | application services (the module's public surface), events | own `domain`, other modules' `app` |
| `domain` | JPA entities, repositories, pure domain logic | `shared` |
| `infra` | provider clients, JDBC queries, schedulers | own `domain`, own `app` |

Modules talk to each other only through application services or Spring events. A module never touches another module's `domain` (entities or repositories). ArchUnit tests in `ModuleBoundaryTest` enforce this.

```mermaid
flowchart TB
  identity
  business --> identity
  catalog --> business
  booking --> catalog
  booking --> business
  ordering --> catalog
  ordering --> inventory
  inventory --> catalog
  payments --> business
  promotions --> catalog
  messaging --> business
  marketplace --> business
  marketplace --> catalog
  site --> business
  site --> catalog
  assistant --> booking
  assistant --> ordering
  assistant --> payments
  admin --> identity
  admin --> business
  payments -. PaymentSucceeded / PaymentFailed events .-> booking
  payments -. events .-> ordering
  payments -. events .-> promotions
  booking -. AppointmentConfirmed / HoldExpired events .-> messaging
  ordering -. OrderReady / OrderPaid events .-> messaging
  ordering -. DropPublished event .-> marketplace
```

## Sign-in

People sign in with a username (or email) and password. The `identity` module owns it (`AuthService`,
`/v1/auth/*`):

- Passwords are hashed with bcrypt, cost 12. A wrong username costs the same time as a wrong password, and both get
  the same answer. Sign-in and reset are rate limited per address.
- Access tokens are RS256 JWTs (`iss=plug`, `aud=plug-api`, `typ=access`) that live 15 minutes. The key comes from
  `AUTH_SIGNING_KEY`; the public half is at `/.well-known/jwks.json`.
- Refresh tokens are 256-bit random strings that live 30 days. Only their SHA-256 is stored
  (`auth_refresh_token`). Each refresh replaces the token; using a replaced token again revokes that whole sign-in,
  so a stolen token stops working the moment either party uses it. The shared client
  (`packages/api-client/src/auth.ts`) refreshes once at a time, across browser tabs too.
- Forgot password emails a single-use link valid for 30 minutes (`password_reset`, also hashed). Using it, or
  changing the password, signs out every device.

`shared` (`com.plug.shared`) holds cross-cutting code every module may use: money, errors (RFC 7807), security (`CurrentUser`, `BusinessAccess`), idempotency, rate limiting, cursor pagination and clock.

## Booking sequence

```mermaid
sequenceDiagram
  autonumber
  actor C as Customer
  participant App as Mobile / web
  participant API as API (booking)
  participant R as Redis
  participant DB as Postgres
  participant Pay as API (payments)
  participant P as Stripe / Paystack / Flutterwave
  C->>App: Pick service and time (C12)
  App->>API: GET /v1/businesses/{id}/availability
  API->>DB: hours, time off, appointments
  API-->>App: 15-minute start times per staff
  App->>API: POST /v1/bookings (Idempotency-Key)
  API->>R: SET hold:{staff}:{start} NX EX 600
  API->>DB: INSERT appointment status=held (exclusion constraint)
  alt slot already taken
    DB-->>API: exclusion_violation
    API-->>App: 409 slot-taken
  end
  API->>Pay: createPayment(deposit or full price)
  Pay->>P: create payment intent / transaction
  Pay-->>API: client secret or checkout URL
  API->>DB: status=pending_payment, hold_expires_at=now+10m
  API-->>App: booking + payment details
  App->>P: confirm payment (PaymentSheet / hosted checkout)
  P-->>Pay: webhook payment succeeded (signed)
  Pay->>DB: INSERT webhook_event (dedupe on event_id)
  Pay->>DB: payment.status=succeeded
  Pay-->>API: PaymentSucceeded event
  API->>DB: appointment.status=confirmed
  API->>R: DEL hold key
  API-->>C: push + text confirmation
  Note over API,DB: If no payment in 10 minutes, the HoldExpiry job cancels the appointment<br/>and schedules the abandoned_booking_1h automation.
```

## Order sequence (food drops and products)

```mermaid
sequenceDiagram
  autonumber
  actor C as Customer
  participant App as Mobile / story-link page
  participant API as API (ordering)
  participant DB as Postgres
  participant Pay as API (payments)
  participant P as Provider
  actor B as Business
  App->>API: POST /v1/orders (lines, slot, Idempotency-Key)
  API->>API: check order_cutoff
  rect rgb(237,240,228)
  Note over API,DB: one transaction
  API->>DB: UPDATE drop_item SET qty_left = qty_left - n WHERE id = ? AND qty_left >= n
  API->>DB: UPDATE fulfilment_slot SET orders_count = orders_count + 1 WHERE id = ? AND orders_count < max_orders
  API->>DB: INSERT orders status=pending_payment, expires_at=now+15m
  end
  Note over API: 0 rows updated means sold out / slot full: roll back, 409
  API->>Pay: createPayment(total)
  App->>P: pay
  P-->>Pay: webhook succeeded
  Pay-->>API: PaymentSucceeded
  API->>DB: status=paid; supplies count down from recipes; stock_movement rows
  API-->>B: push "New order #1042"
  B->>API: POST /v1/business/{id}/orders/{orderId}/ready
  API-->>C: order_ready push or text
  Note over API,DB: Payment failed or 15 minutes pass: OrderExpiry job restores qty_left and slot count.
```

## Payment and webhook sequence

```mermaid
sequenceDiagram
  autonumber
  participant P as Provider
  participant WH as WebhookController
  participant DB as Postgres
  participant PS as PaymentService
  participant M as Other modules
  P->>WH: POST /v1/webhooks/{provider}
  WH->>WH: provider.verifyWebhook(signature, raw body)
  alt bad signature
    WH-->>P: 400
  end
  WH->>DB: INSERT webhook_event ON CONFLICT (event_id) DO NOTHING
  alt already stored and processed
    WH-->>P: 200 (duplicate, no state change)
  end
  WH->>PS: provider.parseEvent(payload)
  PS->>DB: SELECT payment FOR UPDATE, apply transition
  PS->>M: PaymentSucceeded / PaymentFailed / RefundSucceeded / AccountUpdated (Spring events, same transaction)
  PS->>DB: webhook_event.processed_at = now()
  WH-->>P: 200
```

The provider is chosen from the business's country: GB uses Stripe Connect (Express accounts, cards and Pay by Bank); NG and GH use Paystack by default, with Flutterwave as the alternative the business can pick on B37.

## Data rules

- UUID primary keys, `timestamptz` everywhere, money as `bigint` minor units with a `char(3)` currency.
- Double booking is blocked by the `appointment_no_overlap` exclusion constraint. Redis holds are a fast pre-check, not the source of truth.
- Overselling is blocked by conditional `UPDATE ... WHERE qty_left >= n` statements plus `CHECK (qty_left >= 0)`.
- Webhooks are idempotent through `webhook_event.event_id UNIQUE`. Client POSTs that create money or bookings are idempotent through the `Idempotency-Key` header (`idempotency_key` table, 24 hours).
- Row-level security is on for every table with no policies, so Supabase's public keys can read nothing.

## Web routing

| Path | What |
|---|---|
| `kerbstall.com/{slug}` | business booking site in its theme (ISR, ETag from the API) |
| `kerbstall.com/s/{code}` | story-link landing page with guest checkout (C34) |
| `/explore` | marketplace, server rendered |
| `/dashboard/*` | business dashboard |
| `/admin` | verification queue and moderation |
| `/api/og/*` | story and share images (`@vercel/og`) |
| any custom host | `middleware.ts` maps the Host header to the business slug |

## Mobile

One Expo Router app. `app/(customer)` and `app/(business)` are tab groups; the mode is stored on the user (`default_mode`) and switchable from Account. The business tab bar is picked from the business type (`services` vs `food`) unless overridden by `business.tab_layout`.

## Delivery

```mermaid
flowchart LR
  PR[Pull request] --> CI[ci.yml<br/>API tests + OpenAPI drift,<br/>JS typecheck + tests, Playwright,<br/>Terraform fmt/validate/test]
  PR --> MOB[mobile.yml<br/>Maestro on Android emulator]
  MAIN[Push to main] --> DA[deploy-api.yml]
  MAIN --> DW[deploy-web.yml]
  REL[GitHub release] --> DA & DW
  DA --> ECR[(ECR image<br/>tagged by SHA)] --> MIG[migrate task<br/>Flyway, then exits] --> ECS[ECS rolling deploy<br/>circuit breaker]
  DW --> VC[Vercel]
  REL --> EAS[EAS build + submit]
```

- `infra/terraform` owns the network, ALB, ECS cluster, service and task definitions, ElastiCache, ECR, the provider-key secret, alarms and the GitHub deploy role. Supabase and Vercel are set up by hand (docs/RUNBOOK.md, section 2).
- The image is built once per commit, and production runs the same image that staging ran.
- Migrations run as their own one-off task before any new API task starts. API tasks start with `FLYWAY_ON_START=false`.
- How to deploy, rotate keys, replay webhooks and restore the database is in docs/RUNBOOK.md.
