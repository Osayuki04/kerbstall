# Figma frames → code

Figma file `taWkKfYmqmyheZOJnFEUgV`. Node ids below open the frame: `https://www.figma.com/design/taWkKfYmqmyheZOJnFEUgV?node-id=<id with - for :>`.

The Figma file shows the first, green and cream style guide. Since the 2026-12-23 redesign the look is set by
[DESIGN.md](../DESIGN.md); use the frames for content and flow, not for colour or type.

Where the brief and Figma name a screen differently, both are built (see DECISIONS.md #13).

## Customer app (page 01, node 2:103)

| Frame | Node | Brief name | Mobile route | Web route |
|---|---|---|---|---|
| C01 Welcome | 2:104 | C01 Splash | `app/index.tsx` (splash) and `app/(auth)/welcome.tsx` | |
| C02 Create account | 2:124 | C02 Welcome carousel | `app/(auth)/welcome.tsx` (3-slide carousel), `app/(auth)/create-account.tsx` | |
| C03 Verify number | 2:174 | C03 Phone number | `app/(auth)/phone.tsx` | |
| C04 Log in | 2:207 | C04 OTP code | `app/(auth)/code.tsx`, `app/(auth)/log-in.tsx` | |
| C05 Reset password | 2:248 | C05 Name and email | `app/(auth)/profile.tsx`, `app/(auth)/reset.tsx` | |
| C06 Your location | 2:272 | C06 Location permission | `app/(auth)/location.tsx` | |
| C07 What do you book | 2:336 | C07 Interests | `app/(auth)/interests.tsx` | |
| C08 Home | 11:2 | C08 Home | `app/(customer)/(tabs)/index.tsx` | `/explore` |
| C09 Search results | 2:511 | C09 Explore | `app/(customer)/(tabs)/explore.tsx` | `/explore?q=` |
| C10 Business profile | 2:613 | C10 Business profile | `app/(customer)/business/[slug].tsx` | `/{slug}` |
| C11 Choose a time | 2:693 | C11 Service details + C12 Pick a time | `app/(customer)/book/service.tsx`, `app/(customer)/book/time.tsx` | `/{slug}/book` |
| C12 Checkout | 2:788 | C13 Checkout | `app/(customer)/book/checkout.tsx` | `/{slug}/book` |
| C13 Booking confirmed | 2:863 | | `app/(customer)/book/confirmed.tsx` | |
| C14 Bookings | 3:2 | C14 Bookings | `app/(customer)/(tabs)/bookings.tsx` | |
| C15 Booking details | 3:89 | C15 Booking details | `app/(customer)/booking/[id].tsx` | |
| C16 Inbox | 3:169 | C16 Inbox | `app/(customer)/(tabs)/inbox.tsx` | |
| C17 Chat | 3:259 | C17 Chat | `app/chat/[id].tsx` | |
| C18 Leave a review | 3:330 | C18 Leave a review | `app/(customer)/review.tsx` | |
| C19 Notifications | 3:385 | C19 Notifications | `app/notifications.tsx` | |
| C20 Account | 3:462 | C20 Account | `app/(customer)/(tabs)/account.tsx` | |
| C21 Edit profile | 3:593 | C21 Edit profile | `app/(customer)/account/edit.tsx` | |
| C22 Payment methods | 3:644 | C22 Payment methods | `app/(customer)/account/payment-methods.tsx` | |
| C23 Settings | 3:725 | C23 Saved and following | `app/(customer)/account/settings.tsx`, `app/(customer)/account/saved.tsx` | |
| C24 Help & support | 3:804 | C24 Settings and help | `app/(customer)/account/help.tsx` | |
| C25 Food near you | 11:125 | C25 | `app/(customer)/food.tsx` | |
| C26 Seller shop | 11:232 | C26 | `app/(customer)/shop/[slug].tsx` | `/{slug}` (market theme) |
| C27 Item | 11:311 | C27 | `app/(customer)/item.tsx` | |
| C28 Basket | 11:365 | C28 | `app/(customer)/basket.tsx` | |
| C29 Order status | 11:449 | C29 | `app/(customer)/order/[id].tsx` | `/orders/{id}` |
| C30 Receipt | 11:518 | C30 | `app/(customer)/order/receipt.tsx` | |
| C31 Reminders | 11:576 | C31 Lock-screen reminders | notification categories in `src/notifications.ts`, preview `app/(customer)/account/reminders.tsx` | |
| C32 Add a code | 11:628 | C32 | `app/(customer)/account/codes.tsx` | |
| C33 Packages | 11:671 | C33 | `app/(customer)/packages.tsx` | |
| C34 Story link page | 11:709 | C34 | | `/s/{code}` |

## Business app (page 02, node 4:2)

| Frame | Node | Brief name | Mobile route | Web route |
|---|---|---|---|---|
| B01 Kerbstall for business | 4:3 | B01 Welcome | `app/(business-onboarding)/index.tsx` | `/dashboard/start` |
| B02 What do you sell | 12:2 | B02 | `app/(business-onboarding)/sell.tsx` | |
| B03 Business details | 4:118 | B03 | `app/(business-onboarding)/details.tsx` | |
| B04 Where you work | 4:166 | B04 Location and service area | `app/(business-onboarding)/location.tsx` | |
| B05 Verify your identity | 4:233 | B05 ID check | `app/(business-onboarding)/id-check.tsx` | |
| B06 Face check | 4:302 | B06 Selfie | `app/(business-onboarding)/selfie.tsx` | |
| B07 Licences & insurance | 12:78 | B07 Licences | `app/(business-onboarding)/licences.tsx` | |
| B08 Payouts | 4:418 | B08 Payout account | `app/(business-onboarding)/payouts.tsx` | |
| B09 Under review | 4:484 | B09 In review | `app/(business-onboarding)/review.tsx` | |
| B10 You're live | 4:556 | B10 Approved | `app/(business-onboarding)/live.tsx` | |
| B11 Today | 5:2 | B11 | `app/(business)/(tabs)/index.tsx` | `/dashboard` |
| B12 Calendar | 5:182 | B12 | `app/(business)/(tabs)/calendar.tsx` | `/dashboard/calendar` |
| B13 Booking requests | 5:272 | B13 Appointment details | `app/(business)/requests.tsx` | `/dashboard/calendar` |
| B14 Booking details | 5:341 | B14 Add booking manually | `app/(business)/appointment/[id].tsx`, `app/(business)/add-booking.tsx` | |
| B15 Clients | 5:427 | B15 | `app/(business)/(tabs)/clients.tsx` | `/dashboard/clients` |
| B16 Services | 5:531 | B16 | `app/(business)/services/index.tsx` | `/dashboard/services` |
| B17 Edit service | 5:632 | B17 | `app/(business)/services/[id].tsx` | |
| B18 Booking site | 5:683 | B18 | `app/(business)/(tabs)/site.tsx` | `/dashboard/site` |
| B19 Public booking page | 5:770 | B19 Site preview and share | `app/(business)/site-preview.tsx` | `/{slug}` |
| B20 Money | 5:825 | B20 | `app/(business)/(tabs)/money.tsx` | `/dashboard/money` |
| B21 Reviews | 5:919 | B21 Transaction / refund + B22 Reviews | `app/(business)/transaction/[id].tsx`, `app/(business)/reviews.tsx` | |
| B22 Insights | 5:1004 | | `app/(business)/insights.tsx` | `/dashboard/insights` |
| B23 Kerbstall Pro | 5:1081 | B23 Plan | `app/(business)/plan.tsx` | `/dashboard/plan` |
| B24 Settings | 5:1150 | B24 | `app/(business)/settings.tsx` | `/dashboard/settings` |
| B25 New drop | 12:178 | B25 | `app/(business)/drops/new.tsx` | `/dashboard/drops` |
| B26 Collection & delivery | 12:285 | B26 | `app/(business)/drops/fulfilment.tsx` | |
| B27 Orders | 12:396 | B27 Orders board | `app/(business)/(tabs)/orders.tsx` | `/dashboard/orders` |
| B28 Share to story | 12:511 | B28 | `app/(business)/share-story.tsx` | `/api/og/story` |
| B29 QR code | 12:661 | B29 | `app/(business)/qr.tsx` | `/api/poster/{slug}` |
| B30 Food safety | 12:694 | B30 | `app/(business)/food-safety.tsx` | |
| B31 Stock | 12:780 | B31 | `app/(business)/(tabs)/stock.tsx` | `/dashboard/stock` |
| B32 Item & profit | 12:876 | B32 | `app/(business)/product/[id].tsx` | |
| B33 Supplies | 12:937 | B33 | `app/(business)/supplies.tsx` | |
| B34 Client profile | 13:2 | B34 | `app/(business)/client/[id].tsx` | `/dashboard/clients/{id}` |
| B35 Inbox | 13:81 | B35 | `app/(business)/inbox.tsx` | `/dashboard/inbox` |
| B36 Automations | 13:225 | B36 | `app/(business)/automations.tsx` | `/dashboard/automations` |
| B37 Payments | 13:292 | B37 | `app/(business)/payments.tsx` | `/dashboard/payments` |
| B38 Discount codes | 13:381 | B38 | `app/(business)/codes.tsx` | `/dashboard/offers` |
| B39 Bundles & add-ons | 13:453 | B39 | `app/(business)/bundles.tsx` | |
| B40 Packages & memberships | 13:516 | B40 | `app/(business)/packages.tsx` | |
| B41 Staff | 13:570 | B41 | `app/(business)/staff.tsx` | `/dashboard/team` |
| B42 Locations | 13:633 | B42 | `app/(business)/locations.tsx` | |
| B43 Domain & themes | 13:686 | B43 | `app/(business)/domain.tsx` | `/dashboard/site` |
| B44 Assistant | 13:794 | B44 | `app/(business)/assistant.tsx` | `/dashboard/assistant` |
