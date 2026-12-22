# Decisions

Choices made while building Plug where the handoff brief left room. Newest at the bottom of each section.

## Data model

1. **Range columns are generated.** `appointment.during`, `time_off.period`, `food_drop.collection_window` and `fulfilment_slot.slot_window` are `tstzrange GENERATED ALWAYS AS (tstzrange(start_at, end_at, '[)')) STORED`. The application reads and writes plain `start_at` / `end_at` timestamps, so JPA needs no custom range type, and the exclusion constraint still works on the range.
2. **Locations store `lat` / `lng` plus a generated `geography(Point,4326)` column.** No Hibernate Spatial dependency; distance queries use PostGIS through `JdbcClient`.
3. **Table names `orders` and `food_drop`** instead of `order` and `drop`, which are SQL keywords and need quoting everywhere. Java types are `Order` and `FoodDrop`.
4. **Enums are `text` with `CHECK` constraints**, mapped with `@Enumerated(STRING)` and lower-case Java enum constants via a converter. New values only need a migration that replaces the check.
5. **Idempotency keys are stored in Postgres** (`idempotency_key`, 24-hour `expires_at`, purged hourly), not Redis. The key is written in the same transaction as the booking or order, so a crash cannot leave a booking without its key. Redis is still used for slot holds and rate limits.
6. **`app_user.id` has no foreign key to `auth.users`.** The local Docker database has no `auth` schema. The API creates the `app_user` row on first authenticated request (`/v1/me`), using the JWT `sub`.
7. **Extra tables the brief implies but does not list:** `device_token` (Expo push), `notification_pref`, `notification` (C19 feed), `staff_invite`, `discount_redemption`, `saved_code` (C32), `quick_reply`, `report` (moderation), `assistant_usage`, `assistant_summary`, `admin_audit`, `idempotency_key`, `scheduled_tasks` (db-scheduler).
8. **Order numbers** are a global identity column (`orders.number`) shown as `#1042`. Per-business numbering would need a counter row and a lock per order; not worth it.
9. **Appointment `end_at` includes the buffer**, so the exclusion constraint protects clean-up time too. The customer-facing end time is `end_at - buffer`.
10. **`search_index` is a materialised view** refreshed `CONCURRENTLY` every 5 minutes and right after a business goes live.

## Auth

11. **Local auth without Supabase.** The `local` and `test` profiles run a `DevAuthController` that issues RS256 JWTs from a key generated at start-up and serves them at `/.well-known/jwks.json`. The resource-server config is the same JWKS path as production, only the URL differs. Phone OTP in local mode accepts `000000`.
12. **Customers need only phone OTP**; email is optional on C05.

## Product

13. **Figma frame names differ from the brief in a few places** (for example the brief's C02 "Welcome carousel" is Figma's C02 "Create account"; the brief's B13 "Appointment details" is Figma's B14 "Booking details", and Figma has B13 "Booking requests" and B22 "Insights"). The app builds the union: every screen in the brief and every frame in Figma. The mapping is in `docs/FIGMA_FRAMES.md`.
14. **Platform fee** is `plug.payments.platform-fee-bps` per plan (Free 0, Pro 0 by default). When above zero it is collected as a Stripe application fee, a Paystack subaccount split or a Flutterwave split.
15. **Nigeria and Ghana default to Paystack.** A business can switch to Flutterwave on B37. Stripe is GB only.
16. **Cancellation policy** is JSON on `business`: `freeCancelHours` (default 24), `keepDepositInside` (keep the deposit when cancelling inside the window) and `noShowKeepsDeposit`. Cancelling outside the window refunds everything paid.
17. **Pro plan** costs £12 / ₦9,000 / GH₵150 a month (configurable). Pro unlocks custom domains, removing "Powered by Plug", more than one staff member, more than one location, memberships and the assistant's weekly summary. Free businesses can still use the assistant's description writer, 20 calls a day.
