# Decisions

Choices made while building Kerbstall where the handoff brief left room. Newest at the bottom of each section.

## Data model

1. **Range columns are generated.** `appointment.during`, `time_off.period`, `food_drop.collection_window` and `fulfilment_slot.slot_window` are `tstzrange GENERATED ALWAYS AS (tstzrange(start_at, end_at, '[)')) STORED`. The application reads and writes plain `start_at` / `end_at` timestamps, so JPA needs no custom range type, and the exclusion constraint still works on the range.
2. **Locations store `lat` / `lng` plus a generated `geography(Point,4326)` column.** No Hibernate Spatial dependency; distance queries use PostGIS through `JdbcClient`.
3. **Table names `orders` and `food_drop`** instead of `order` and `drop`, which are SQL keywords and need quoting everywhere. Java types are `Order` and `FoodDrop`.
4. **Enums are `text` with `CHECK` constraints**, mapped with `@Enumerated(STRING)` onto Java enum constants spelled exactly like the database values (lower case, e.g. `pending_payment`), so no converter is needed. New values only need a migration that replaces the check.
5. **Idempotency keys are stored in Postgres** (`idempotency_key`, 24-hour `expires_at`, purged hourly), not Redis. A servlet filter claims the key before the request runs (a second request with the same key gets 409 while the first is in progress), stores the response after it, replays it for repeats, and deletes the claim if the request fails with a 5xx so the client can retry. A crash between the booking commit and storing the response leaves the claim in progress; the client sees 409 and then the booking in its list, which is safe because the booking itself is protected by the slot constraint. Redis is still used for slot holds and rate limits.
6. **`app_user.id` has no foreign key to `auth.users`.** The local Docker database has no `auth` schema. The API creates the `app_user` row on first authenticated request (`/v1/me`), using the JWT `sub`.
7. **Extra tables the brief implies but does not list:** `device_token` (Expo push), `notification_pref`, `notification` (C19 feed), `staff_invite`, `discount_redemption`, `saved_code` (C32), `quick_reply`, `report` (moderation), `assistant_usage`, `assistant_summary`, `admin_audit`, `idempotency_key`, `scheduled_tasks` (db-scheduler).
8. **Order numbers** are a global identity column (`orders.number`) shown with the business's initials, e.g. `MT-208` (as on B27). Per-business numbering would need a counter row and a lock per order; not worth it.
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
17. **Pro plan** costs £12 / ₦9,000 / GH₵150 a month (configurable). Pro unlocks custom domains, removing "Powered by Kerbstall", more than one staff member, more than one location, memberships and the assistant's weekly summary. Free businesses can still use the assistant's description writer, 20 calls a day.

## Code

18. **JPA entities use public fields and plain UUID foreign keys**, with no JPA associations. Modules never navigate into another module's tables, and the entities stay simple data holders; rules live in the app services.
19. **Module boundaries are enforced by an ArchUnit test** (`ModuleBoundariesTest`): a module may use another module's `app` package only, `shared` depends on no module, and `domain` packages never depend on web or infra code. Cross-module facts that would create cycles go through `shared.spi` (`CustomerRelationship` for visit counts and follows) or `shared.events`.
20. **Business clients (B15, B34) live in the booking and ordering read models plus `site` for notes and tags.** There is no separate CRM table of clients: a client is anyone who booked or ordered.

## Business rules

21. **Licence checks** are required for the categories `massage`, `tattoo`, `piercing` and `aesthetics`. Food businesses need a food registration, hygiene rating and allergen confirmation instead.
22. **The service must finish before closing; its buffer may run past closing** (clean-up after the last client is normal), but never into another booking.
23. **Packages are paid with `payable_type = 'package'`**, memberships with `'membership'` (provider subscriptions).
24. **Flutterwave refunds**: Flutterwave confirms refunds by webhook in the same way as Stripe and Paystack; the refund stays `pending` until it arrives.

## Ordering

25. **One transaction per order.** Plates (`drop_item.qty_left`), shop stock (`stock_level.qty`) and the slot (`orders_count < max_orders`) are each taken with a conditional `UPDATE`. If any fails, the whole order rolls back. The payment is started only after the commit, and a failure to start it cancels the order and gives everything back.
26. **Unpaid orders expire after 15 minutes** (db-scheduler job every 30 seconds). A payment that arrives after expiry keeps the order if the plates and slot can still be taken, otherwise it is refunded automatically.
27. **Customers can cancel an order until the business starts preparing it and, for a drop, before the cut-off.** After that they message the business. Cancelling gives a full refund.
28. **Without slots, a drop gets half-hour slots** over the collection window (15 orders each; delivery slots too when delivery is on). The cook can set their own on B26.
29. **Shop products (not drops) can be collected or delivered locally**; delivery has no fee or radius check because the business arranges it. Drops check the delivery radius against the address's coordinates.
30. **Pay on collection** is allowed only when the business turns on cash (`business.cash_enabled`). Such orders go straight to the board, show "Pay on collection", and the cash is recorded when the order is marked collected.
31. **Orders the business adds by hand may come after the cut-off** (the cook decides) but never beyond the plates left.
32. **Ready orders are completed automatically after 12 hours** if nobody marks them collected.
33. **Guest checkout (C34) signs the guest in with phone OTP**, which creates a lightweight customer account behind the scenes. Every online order therefore has a `customer_id`, so the order status page, receipts and refunds work the same for guests; `guest_name` / `guest_phone` are used only for orders a business adds by hand.

## Messaging

34. **`notification_log` is the outbox.** Every message is a row first (unique `dedupe_key` per message and channel, so a reminder can never be sent twice), then sent right after the commit or, when delayed, by the `notification-dispatcher` job every 30 seconds. Failed sends retry with growing gaps, up to 5 attempts.
35. **Delayed messages are checked again when they are due.** A guard (booking still confirmed, visit completed, not rebooked since) and the business's automation switch are re-read at send time, so turning an automation off or cancelling a booking stops messages already queued.
36. **Messaging handlers run after the business transaction commits, in their own transaction.** A provider outage or a template bug can never roll back a booking, order or payment. The price is that a crash in the instant after a commit can drop that one notification.
37. **Kerbstall uses one WhatsApp Business number.** Businesses do not connect their own (Meta's embedded signup is a separate approval). Outgoing messages carry the business's name; replies are routed to the thread that last wrote to that number. Outside the 24-hour window the client gets the approved `plug_whatsapp_reply_notice` template once per window, and the business's text waits in the thread.
38. **WhatsApp templates are named `plug_<template key>`** and must be approved in Meta Business Manager before production (listed in RUNBOOK).
39. **Locally, email really goes to Mailpit** (http://localhost:58025) and SMS, push and WhatsApp land in an in-memory outbox at `GET /v1/dev/messages`.
40. **The 2-hour reminder is push only**, with the `appointment` notification category so the lock screen offers "Directions" and "Message" (C31). The 24-hour reminder uses the channels chosen on B36.

## Marketplace

41. **Categories are a fixed list in code** (`business.app.Categories`), up to five per business. A free-text category would split search ("braids" vs "braiding") and the explore chips need stable keys. New ones ship as code changes.
42. **Search reads a materialised view (`search_index`) refreshed every 5 minutes**, plus a debounced refresh when a business goes live or changes its profile. Searches never join across module tables at request time. A brand-new business can take up to a minute to appear.
43. **Text search is Postgres trigram matching** (`pg_trgm` similarity and word similarity over name, categories, services, products, area and city), not a separate search engine. It tolerates typos and is enough at local-business scale. The radius is capped at 80 km.
44. **Default ranking** is text relevance first, then rating weighted by review count and damped by distance (3 km halves the score). The "Available today" filter checks real availability for the top 200 candidates only.
45. **Public pages never show an exact home address.** Coordinates are rounded to about 1 km and only the outward postcode (e.g. "B1") is shown. The exact address appears on a booking or order only once it is confirmed or paid.
46. **Only customers with a completed booking or order can review**, once per visit. The business can reply once (and edit the reply). Admins can hide a review but not delete it, and the rating is recalculated whenever one is added or hidden.
47. **In-app notifications do not depend on a device.** If a push has nowhere to go (no device registered), the notice still lands in the customer's notification feed (C19).

## Site, sharing and clients

48. **The look (theme, brand colour, "Powered by plug") stays on `business`**; `site` holds layout, headline and the custom domain. The duplicate `site.theme` column was dropped.
49. **Brand colours on the free plan come from a six-colour palette** (Green, Forest, Ink, Clay, Ocean, Ochre; no pinks). Pro can pick any colour and hide "Powered by plug".
50. **Custom domains are Pro only, through Cloudflare for SaaS custom hostnames.** The owner adds a CNAME to `sites.kerbstall.com` plus the TXT records Cloudflare asks for. A job re-checks pending domains every 2 minutes and gives up after 3 days. If the plan lapses, the domain stops serving but stays saved, so upgrading again brings it back. `www.` falls back to the bare domain when only the bare one is connected (the owner adds `www` as its own hostname if they want TLS on it).
51. **Share links are reused, not minted per tap.** One link per business, target, template and channel, so clicks and sales are not split across codes. A sale counts once (`story_link_conversion` is keyed by the order or booking), and refunds do not reduce link takings.
52. **Guest checkout is a phone-OTP Supabase session.** "Guest" means someone with no profile yet, not someone with no account. Every order still has a `customer_id`, so the customer can track it, get texts and later sign in to the same history.
53. **The QR code and poster PDFs are drawn by the web app** (`/api/poster/{slug}`) from the content `GET /v1/business/{id}/qr` returns. The API does not render images.
54. **The client book is its own table** (`client`), filled when a booking is confirmed or an order paid, and by hand. Walk-ins are matched by phone (stored as E.164; manual entries are normalised), and when that person later signs up with the same number, the walk-in record is linked to their account.
55. **Client tags are partly automatic**: Regular (3+ visits), Reliable (2+ visits, no no-shows), Missed visits (2+ no-shows), New (at most one visit, added in the last 60 days), Not seen lately (no visit in 8 weeks and nothing booked). Businesses add up to 10 of their own. Notes are one editable text, as in B34.
56. **Staff who only see their own calendar cannot open the client book**, which needs the `all_bookings` permission.
57. **Location sharing (B42) is one setting per business**, stored on every location row so older per-location reads keep working. With client sharing off, staff tied to a location see only clients who visited that location (plus clients added by hand). Owners and managers always see everyone.
58. **Staff have an optional job title** ("Junior stylist"). B41's second line is built by the app from the title, the staff member's services and an access label from the API ("own calendar", "all bookings · payouts").

## Assistant

59. **The assistant uses Claude Opus 5.5 (`claude-opus-5-5`) by default**, set by `ANTHROPIC_MODEL`. It runs through the official Java SDK at low effort for short writing (descriptions, reply drafts, the weekly round-up) and medium effort for planning and questions. Server-side refusal fallbacks are on, so a declined request is retried on a fallback model within the same call.
60. **The model only ever sees facts built by `BusinessFacts` for the business asking**: its own takings, bookings, services, hours, drops, stock and the first names of lapsed regulars. No phone numbers or emails are sent. Customer messages being replied to go inside tags and are marked as data, not instructions.
61. **The numbers on the weekly card ("£1,180 from 42 bookings, up 12%") are computed, not written by the model.** The model writes only the two or three sentences beneath them. The card's buttons open existing screens (a 10% code for the quiet slot, a message to lapsed regulars); nothing is sent automatically.
62. **Allowance: 20 assistant requests a day on free and 200 on Pro**, counted per business in its own time zone, plus a burst limit of 10 a minute. The Monday round-up does not count. Every call is logged with its input and output tokens in `assistant_usage`.
63. **Reply drafts are never sent by the assistant.** The owner edits and sends them from the inbox.

## Admin

64. **Admins are users with the `admin` role** (`user_role`). There is no separate admin login: `/admin` in the web app checks the role, and every `/v1/admin/**` call needs it.
65. **Only checks that need a person appear in the queue** (provider `manual`: licences, food registration, document fallbacks). Provider checks (Stripe Identity, Smile ID) decide themselves through their webhooks. Rejecting a check or asking for more information needs a note, which is shown to the business.
66. **Suspension hides a business and stops new bookings and orders, but keeps existing ones**, so customers can still message it and get refunds. Reinstating returns it to live if it had passed verification before, otherwise to review.
67. **Every admin action writes `admin_audit`** (who, what, target, note). Reviews are hidden, never deleted.

## Local demo data

68. **`./gradlew bootRun` seeds four Birmingham businesses** (profile `seed`, part of `local`): Ivy Hair Studio (braider), Sharp Lines Barbers, Mama T's Kitchen (home cook with a live drop, renewed on every start so it is always taking orders) and Crumb & Co (baker with stock). It also adds customers with past visits and reviews, and an admin. Owners sign in with +44 7700 900101–104, the customer with +44 7700 900201 and the admin with +44 7700 900999, all with code 000000. Seed businesses have no photos; the apps show their tinted placeholder.

## Web app

69. **Public pages are server components with a 10–30 s cache**; checkout, dashboard and admin are client components talking to the API with the user's token. Stock counts on a menu can be up to 10 s stale on first paint; the order itself is checked by the API's conditional UPDATE, so staleness never oversells.
70. **Guest checkout signs the guest in.** Phone OTP (Supabase in production, the API's `000000` stand-in locally) creates a light account, so guests can see and cancel their order later from the same link. A name is asked for only if the account has none.
71. **The story-link `ref` travels in the URL** (`/s/{code}` → `/{slug}/drops/{id}?ref=code`) and is resolved with `preview=true` at checkout, so a click is counted once and the sale is credited to the link. The public lookup now returns the link's template so `/api/og/story` draws the chosen card.
72. **Hosted checkouts (Paystack, Flutterwave) return to `/pay/return?payment=`,** which finds what was paid for in `/v1/me/payments`. Stripe Elements returns straight to the order or booking page. Pages poll while a payment is pending because state only changes on the webhook.
73. **Delivery postcodes are located with postcodes.io** (UK open data, no key, only the postcode is sent) so the API can check the cook's delivery radius. Outside the UK, delivery shows only when the drop has no radius.
74. **Generated images (OG, story, QR poster) use Geist (was DM Sans until the 2026-12-23 redesign) vendored as .woff** in `apps/web/assets/fonts` (OFL), because satori cannot read woff2 and the standalone build does not trace font packages.
75. **The web dashboard covers running the business day to day** (today, calendar, order board, inbox with WhatsApp window and AI drafts, clients, menu/services on/off, site and domain, money). Onboarding, verification, creating services and drops stay in the mobile app, which owns those B screens.
76. **Custom domains are resolved in Next middleware** through `/v1/sites/resolve`, cached for 60 s per host; `/s`, `/orders`, `/bookings`, `/api` and `/sign-in` work on every host. An unknown host gets a "not connected yet" page, never another business.
77. **Local ports can be moved** with `PLUG_PG_PORT`, `PLUG_REDIS_PORT`, `PLUG_SMTP_PORT` and `PLUG_MAILPIT_PORT` in `docker compose`, for machines that already run another Postgres or Redis.
78. **Sign-in is phone and one-time code only, so there is no password to reset.** The Figma "Reset password" frame became "Trouble getting your code?" (`app/(auth)/reset.tsx`): check the number, resend by SMS or WhatsApp, or contact support.
79. **Expo SDK 58 with React 19.3 is pinned across the workspace** (web and mobile use the same React) because pnpm hoists one copy and two Reacts in one tree break hooks.
80. **Money, date and phone formatting and the postcode lookup live in `@plug/api-client`** so the web and the app show the same labels as the API. `apps/web/src/lib/format.ts` and `geo.ts` now just re-export them.
81. **The public profile carries add-ons:** per service (`services[].addons`) and per product, drop dishes included (`addonsByProduct`). C12 and C27 need them before checkout, and the API still re-prices every add-on when the booking or order is placed.
82. **`GET /v1/public/food` lists drops for C25** with `day=today|tomorrow` (in each cook's own timezone) and `fulfilment=collection|delivery`. The home feed's "Food today" is the same query with `day=today`.
83. **Orders can be paid again (`POST /v1/orders/{id}/pay`)** while they still hold their stock, the same as bookings within their 10-minute hold. Closing a hosted checkout no longer strands an order until it expires.
84. **Codes can be added without naming the business** (`businessSlug` is optional on `POST /v1/me/saved-codes`); only codes two businesses share need it. C32's "From businesses you follow" is `GET /v1/me/offers`: live codes for everyone or followers at places you follow or saved. First-visit codes stay out because they apply at checkout anyway.
85. **Push categories are named for their lock-screen actions** (C31): `booking_reminder` (Confirm, Cancel), `order_ready` (Directions), `booking_abandoned` (Finish booking), `new_booking` (View). Confirm only clears the reminder, since the booking is already confirmed. Cancel opens the booking, because refund rules need reading first.
86. **Every push and feed item carries `{ type, id }`** (its ref), and `apps/mobile/src/lib/links.ts` is the one table that turns those into a screen for customers and businesses.
87. **Message attachments are `{ url, contentType }`,** uploaded first through a signed URL from `/v1/uploads` (purpose `message_attachment`, up to 10 MB, images only). The same helper uploads avatars, reviews and business photos.
88. **Receipts become PDFs on the phone** (expo-print renders the receipt HTML) rather than through a server PDF service. The emailed receipt from Resend stays the record.

## Business app

89. **B02's setup chips are how the business is run, not its legal form:** solo, team or more than one location (`setup`). It decides whether the team and locations screens matter and what the tabs show.
90. **Identity checks use the provider's hosted flow** (Stripe Identity in the UK, Smile ID in Nigeria and Ghana). B05 opens it and B06 waits for the provider's webhook, so no photo of an ID passes through Kerbstall. Proof of address and licences are private uploads (`id_document`, `licence`) reviewed by a person, and a company number goes in the document's details.
91. **UK payouts use Stripe's hosted onboarding** (B08, B37), which returns to `plug://payouts/return`. Nigeria and Ghana pick a bank and enter an account number, which Paystack or Flutterwave verify by name.
92. **New bookings can wait for the business (B13).** `auto_accept` is on by default, so most businesses never see a request. When it is off, a paid booking still holds the slot but shows "Waiting for the business" to the customer until it is accepted; declining refunds in full. The customer is told either way.
93. **There is no instant payout button (B20).** None of the three providers offers instant payouts to these account types, so Money shows the next scheduled payout and its date instead.
94. **B32's "Hide when sold out" became two switches:** Track stock and On sale. A tracked item with none left shows as sold out on its own; On sale hides it whatever the count.
95. **The site preview (B19) is the customer page itself** with `preview=1`: the bottom bar becomes a "This is a preview" note and nothing can be booked, so the preview never drifts from what customers see.
96. **Insights (B22) come from `GET /insights?period=week|month|year`**: bookings, orders, takings and repeat customers against the previous period, the busiest days, and where customers came from (link, search, returning, added by hand).
97. **The Pro fee row (B23) reads the platform fee from the API** (`feeBps` on `/v1/plans`), so a fee change is one config value.
98. **Business notification switches (B24) are topics on the person, not the business:** `bookings` (new bookings and orders), `messages` and `summary` (Monday's weekly round-up, now also sent as a push). Someone on two teams gets one set of switches.
99. **B04's "show full address" sets the area label.** Off, customers see "Jewellery Quarter B18" until they have booked; on, the label is the full first line.
100. **The avatar on Today opens a "More" hub** for everything that isn't a tab (inbox, assistant, story links, codes, packages, team, locations, payments, settings), filtered by what the person may do.
101. **Drop slots are made by the app (B25)** from the collection window, slot length (15, 30 or 60 minutes) and orders per slot, so the default 30-minute slots on the API are only a fallback. Once a drop is live its day and slots are fixed, but each slot's cap can still move (`PUT /drops/{id}/slots/{slotId}`), never below the orders already in it.
102. **Sharing to Snapchat and Instagram (B28) goes through the system share sheet** with the drawn story card. Their own sharing SDKs need app review and keys per platform; the share sheet reaches the same story composer. Each channel still gets its own link, so sales are credited to the channel.
103. **The inbox filters by channel (B35):** Kerbstall, Booking page and WhatsApp, plus Unread and Archived. Starting a chat from the inbox goes by WhatsApp, because that is the only way to reach someone who isn't on Kerbstall.
104. **B37's country chips are information, not a setting.** A business's country decides its currency and providers at sign-up and cannot change; the other chips show what is used there.
105. **Memberships need Kerbstall Pro** because they take recurring card payments; packs of sessions do not. A new membership price applies to new members only, since each subscription keeps the price it started on.
106. **Team members can have their own working hours (B41)**, read and set at `/staff/{id}/hours`. With none, they work whenever their location is open.

## Operations

107. **Migrations run as a one-off task, not when the API starts.** The `migrate` profile runs Flyway, then exits with code 0. The deploy waits for that exit code before rolling out the API, so a failed migration stops the deploy while the old tasks keep serving. The profile sets `server.port: 0` rather than turning the web server off, because the security configuration needs a servlet context.
108. **Terraform creates the ECS service and its first task definition; deploys own the image after that.** The service ignores changes to `task_definition` and `desired_count`, so autoscaling is not reset either. A Terraform apply never rolls the API back to an old image, and a deploy never needs Terraform.
109. **Provider keys live in one JSON secret per environment, written outside Terraform.** Terraform creates every key with an empty value and then ignores the values, so real keys never reach Terraform state or git. Rotating a key means writing the new value and forcing a new deployment.
110. **Terraform is tested without AWS.** `terraform test` uses a mocked AWS provider to plan staging and production and check the settings that matter: two private subnets, rollback on a failed deploy, Redis failover and no shell into tasks in production, and a 30-day recovery window on production secrets. CI runs a real `plan` only when a read-only plan role is configured.
111. **The API runs on ECS Fargate in eu-west-2 (London) and the web on Vercel.** Fargate keeps one long-running JVM with db-scheduler and steady connection pools. Vercel suits ISR and Next.js middleware for businesses' own domains. Staging and production are separate stacks with the same code, and production deploys the image staging already ran.
112. **Stuck webhooks are replayed from the admin console** (`/admin/webhooks`, `POST /v1/admin/webhooks/replay`). The dev-only replay endpoint stays for local testing. Every replay is audited, and a failed replay stores its error on the event.
113. **Maestro runs against a dedicated `e2e` build** (app id `to.plug.app.e2e`, dev sign-in, API at `10.0.2.2:8080`) on an Android emulator in CI. Store builds never contain dev sign-in. The flows sign up, book Ivy Hair Studio's first service and pay through the fake provider's test checkout.
114. **The terms and privacy pages are a plain-English first draft.** They describe what Kerbstall actually does (payments through Stripe, Paystack and Flutterwave; identity checks; message channels; how long records are kept), but a lawyer must review them before launch in each country.
115. **Line endings are LF in git** (`.gitattributes`), so formatting checks give the same result on Windows checkouts and in CI.
116. **The API accepts ES256 and RS256 Supabase tokens.** New Supabase projects sign access tokens with asymmetric ES256 keys published as a JWKS. Spring's JWKS decoder accepts only RS256 by default, which would have rejected every signed-in request. RS256 stays for the local stand-in.
117. **Photos are served at full size unless `SUPABASE_IMAGE_TRANSFORMS=true`.** Supabase image resizing is a Pro plan feature, and on the free plan the resize URL returns 403. The switch turns on resized URLs once the project is on Pro.
118. **Supabase extensions live in the `extensions` schema,** installed before the first migration. The migrations' `CREATE EXTENSION IF NOT EXISTS` then does nothing, and nothing extra lands in `public`, which the Data API exposes.
119. **Supabase auth is phone-only.** Email sign-in is off because neither app offers it, so it can't be used to create accounts. Signing in by WhatsApp code goes through the same Twilio setting as SMS.
120. **Local runs use the Supabase staging database.** `./gradlew bootRun` loads `apps/api/.env.local` (git-ignored) under the `local` profile only, so a developer's machine and staging share one database, while tests keep their own throwaway Postgres. Docker now runs only Redis and Mailpit, on ports away from the defaults. A local Postgres is still available with `docker compose --profile localdb up -d`.

## Sign-in moves from Supabase phone codes to API-owned usernames and passwords (2026-12-23)

Phone codes cost money per text, fail on slow networks in Nigeria and Ghana, and tied every account to Supabase
Auth. The Java API now owns sign-in: bcrypt passwords, RS256 access tokens it signs itself, rotating refresh tokens
with reuse detection, and password reset by email. Supabase stays the database and file store only. Phone numbers
remain on the profile for texts, but are no longer checked by a code. Accounts made before this have no password;
they reset one by email if they have an email, or are re-created.

## A black and white design system replaces the green and cream style guide (2026-12-23)

The first style guide (`packages/ui-tokens`: forest green, cream, DM Sans) made every business look like the same
wellness brand and fought with people's own photos. It is replaced by `packages/design`: ink on white, Geist,
hairlines instead of shadows, and colour only from photos, a business's own site colour and errors. The booking and
checkout price sits in a black "ticket" bar so the amount is always in view. See [DESIGN.md](../DESIGN.md).

## The site builder becomes a multi-page website builder (2026-12-26)

The site builder is Kerbstall's main feature for student businesses, so it has to build a real website, not a
profile page. Each site now has a home page plus its own pages (About, Services, Contact and so on, served at
`/{business}/{page}`), each with its own sections. A site-wide style (font, background palette, corners and button
style) sits on top of the template, and each section can set its own background (including a photo), spacing and
alignment. The owner edits on the page itself: click a section to select it, click text to type over it, drag to
reorder, undo and redo. Photos upload from the computer into a site photo library.

- **One document, optional fields.** Pages, style and the photo library are optional fields on the existing draft and
  published documents, so sites saved before still read, and the phone builder (which only edits the home page's
  sections) keeps working: the API keeps what it does not send.
- **Two extra pages on the free plan, nine on Pro.** Enough for Home, About and Contact on free. After a downgrade
  the extra pages stay in the document but are not served, so upgrading again brings them back.
- **Reserved page addresses.** `book`, `shop`, `drops` and the paths custom domains share with Kerbstall cannot be
  page addresses.
- **Section ids are unique across the whole site**, because they are anchors on the live page and keys in the editor.
- **Choosing a template brings its look** (font, palette, corners) but keeps pages, sections, words and photos.
  "Start again" replaces pages and sections and keeps photos.

## Site builder pass 2: new sections, student starters and site forms (2026-12-26)

- New sections: links, price list, video (YouTube, Vimeo, TikTok), before and after, countdown, contact form, email sign-up.
- Templates come in two groups. Looks (Studio, Editorial, Evening, Market) change the style and keep your words. Starters
  (twelve, for braiders, lash techs, tutors, bakers, resellers and others) bring sections and words to type over. Prices
  and questions in starters are examples; reviews, services and photos still come from the business, so nothing is faked.
- The business record keeps one of the four base looks (`theme`), because its column and older readers only know those.
  Each starter names the look it builds on.
- Contact forms and sign-ups go to a new `site_message` table, not the WhatsApp-style inbox, because a web visitor may
  give only an email. A form only accepts posts while its section is live on that page. Posts are rate limited per
  visitor, carry a hidden field for bots, and are allowed from any origin (no credentials) so custom domains work.
  Posting through the web server instead would make every visitor share one address and one rate limit.
- Half-typed links and video links are not errors: autosave runs while typing, so the API leaves incomplete links out and
  the editor only saves a video link once it can play. Unsafe schemes (javascript:, data:) are still refused.
- Starters are picked on the web for now; the phone app lists only the four looks until mobile builder parity (pass 3).
