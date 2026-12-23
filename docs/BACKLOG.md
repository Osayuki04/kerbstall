# Kerbstall backlog

The code for every screen and endpoint is in the repo and passes its tests locally. Everything below is what
stands between that and real customers. Each item is ready to paste as a GitHub issue: the heading is the
title, the line under it holds the labels, and the rest is the body.

| # | Title | Priority | Area |
| --- | --- | --- | --- |
| 1 | Get CI green on GitHub | P0 | ci |
| 2 | Bootstrap the staging AWS account | P0 | infra |
| 3 | Create the Supabase projects (staging done) | P0 | infra |
| 4 | Set up Vercel and Cloudflare DNS | P0 | infra |
| 5 | Stripe live account, Connect and Identity | P0 | payments |
| 6 | Messaging providers for the UK | P0 | messaging |
| 7 | First staging deploy and smoke test | P0 | release |
| 8 | Legal review of terms and privacy | P0 | legal |
| 9 | App Store and Play Store accounts and listings | P0 | mobile |
| 10 | Visual check of every screen against Figma | P1 | design |
| 11 | Accessibility pass with VoiceOver and TalkBack | P1 | a11y |
| 12 | Provider contract tests against live sandboxes | P1 | payments |
| 13 | Load test booking and drop checkout | P1 | performance |
| 14 | Security review before launch | P1 | security |
| 15 | Production environment and first release | P1 | release |
| 16 | Database backups and a restore drill | P1 | ops |
| 17 | Password rotation without downtime | P2 | ops |
| 18 | Nigeria and Ghana launch | P2 | payments |
| 19 | WhatsApp message templates | P2 | messaging |
| 20 | Clear the Jackson deprecation warning in the Paystack provider | P2 | tech-debt |

---

## 1. Get CI green on GitHub

`P0` `ci`

The workflows in `.github/workflows` have only been checked with actionlint, and each command they run passes
locally. They have not yet run on GitHub.

- [ ] Push to `main` and watch `ci.yml`: the api, js, e2e and terraform jobs.
- [ ] Open a pull request that touches `apps/mobile` and watch `mobile.yml` (Maestro on an Android emulator).
- [ ] Fix any differences between Linux runners and the Windows machine the code was built on.
- [ ] Protect `main`: require the CI checks and one review.

**Done when** every job passes on a pull request, and `main` is protected.

## 2. Bootstrap the staging AWS account

`P0` `infra`

Follow `docs/RUNBOOK.md` sections 2.1 to 2.3.

- [ ] Create the S3 state bucket `plug-terraform-state` with versioning on.
- [ ] Create the GitHub OIDC provider in IAM.
- [ ] Request an ACM certificate for `api.staging.kerbstall.com` and put its ARN in `infra/terraform/envs/staging.tfvars`.
- [ ] Run `terraform apply` with `envs/staging.tfvars`.
- [ ] Copy the outputs into the GitHub `staging` environment: `AWS_DEPLOY_ROLE_ARN`, `PRIVATE_SUBNETS`, `API_SECURITY_GROUP` and `API_URL`.

**Done when** `terraform plan` shows no changes and the GitHub environment has every variable.

## 3. Create the Supabase projects

`P0` `infra`

- [x] Create `plug-staging` in London (eu-west-2), with the ref `cdfxsmrrvizfjkznbwfy`.
- [x] Install PostGIS, btree_gist, pg_trgm and pgcrypto in the `extensions` schema.
- [x] Apply every migration (V1–V21), and turn on RLS for every table, `flyway_schema_history` included.
- [x] Create the storage buckets: `public` for images and `private` for documents, each with a 10 MB limit and an allowed list of file types.
- [x] Configure auth: site URL `https://staging.kerbstall.com`, redirects for `plug://` and localhost, email sign-in off, 6-digit SMS code valid for 5 minutes.
- [x] Check that the API runs against the project through the transaction pooler and accepts a real ES256 Supabase token.
- [ ] Turn on phone sign-in once Twilio exists (item 6): Authentication, Providers, Phone, with SMS provider Twilio.
- [ ] Restrict database access to the NAT IP from the Terraform output (item 2).
- [ ] Write the values from `.env.supabase` into `plug/staging/api` (RUNBOOK section 4).
- [ ] Create `plug-production` the same way. The free plan allows two active projects, so this needs Pro or pausing another project.

**Done when** the migrate task runs from ECS against staging and exits 0, and a phone sign-in works on staging.

## 4. Set up Vercel and Cloudflare DNS

`P0` `infra`

- [ ] Create a Vercel project with root directory `apps/web`, and turn off Vercel's own Git deploys.
- [ ] Add the values from `apps/web/.env.example` for Preview and Production.
- [ ] Add `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` (variables) and `VERCEL_TOKEN` (secret) to GitHub.
- [ ] Add the Cloudflare records in RUNBOOK section 2.7: `api.staging`, `staging` and `sites`.
- [ ] Turn on Cloudflare for SaaS on the zone, with fallback origin `sites.kerbstall.com`.

**Done when** `https://staging.kerbstall.com` serves the home page, and a test custom domain resolves to a business page.

## 5. Stripe live account, Connect and Identity

`P0` `payments`

- [ ] Activate the Stripe account and turn on Connect (Express accounts, UK).
- [ ] Turn on Stripe Identity.
- [ ] Register the webhook endpoints `/v1/webhooks/stripe` and `/v1/webhooks/stripe-identity`, and save both signing secrets.
- [ ] Turn on Apple Pay (domain verification) and Pay by Bank.
- [ ] Put test-mode keys in staging and live keys in production.

**Done when** a staging booking with a deposit is paid with a test card, and a test business finishes Connect onboarding.

## 6. Messaging providers for the UK

`P0` `messaging`

- [ ] Twilio: buy a UK sender, or register an alphanumeric sender ID.
- [ ] Resend: verify the `kerbstall.com` domain (SPF, DKIM, DMARC) and set `EMAIL_FROM`.
- [ ] Expo: create the EAS project, upload the APNs key and FCM credentials, and set `EXPO_ACCESS_TOKEN`.
- [ ] Create Sentry projects for the API, web and mobile, and set the DSNs.

**Done when** a staging booking sends its confirmation by SMS, email and push.

## 7. First staging deploy and smoke test

`P0` `release`

- [ ] Push to `main`. Check that the image builds, the migration task exits 0, the ECS deploy becomes healthy and the smoke test passes.
- [ ] Sign up as a business on the staging web and app, go live, and take a real test booking and a drop order.
- [ ] Set `alarm_email` and confirm the alarm subscription.

**Done when** a booking and an order go end to end on staging with test payments.

## 8. Legal review of terms and privacy

`P0` `legal`

`/terms` and `/privacy` are a plain-English first draft (DECISIONS 114).

- [ ] Have a UK lawyer review both pages, covering the marketplace role, deposits, refunds and UK GDPR.
- [ ] Decide on the registered company name and address, and the data protection contact.
- [ ] Add a cookie notice if analytics are added.

**Done when** the reviewed versions are live on staging.

## 9. App Store and Play Store accounts and listings

`P0` `mobile`

- [ ] Get Apple Developer and Google Play Console accounts under the company.
- [ ] Set the bundle id `to.plug.app` and signing through EAS.
- [ ] Prepare the listing copy, screenshots, privacy labels and data safety form.
- [ ] Ship TestFlight and internal-testing builds with `eas build --profile production`.

**Done when** testers install the staging-pointed build from TestFlight and Play internal testing.

## 10. Visual check of every screen against Figma

`P1` `design`

Use `docs/FIGMA_FRAMES.md` to work through C01–C34 and B01–B44.

- [ ] Compare each screen on an iPhone and a small Android phone with its Figma frame.
- [ ] Log spacing, type and colour differences as sub-issues, and fix them.

**Done when** every frame in `FIGMA_FRAMES.md` has been compared, and the differences are fixed or accepted.

## 11. Accessibility pass with VoiceOver and TalkBack

`P1` `a11y`

- [ ] Book, pay and manage a booking using only VoiceOver, then only TalkBack.
- [x] Check contrast on the badges (the tint and cream badges went with the old style guide).
- [ ] Check that the web passes axe on the business page, story checkout and dashboard.

**Done when** both screen readers complete the booking flow and axe reports no serious issues.

## 12. Provider contract tests against live sandboxes

`P1` `payments`

The contract tests run against recorded fixtures.

- [ ] Add a nightly workflow that runs them against the real Stripe, Paystack and Flutterwave test modes using test keys.
- [ ] Have it alert when a response shape changes.

**Done when** the nightly job runs green for a week.

## 13. Load test booking and drop checkout

`P1` `performance`

- [ ] Write k6 scripts for the availability search, the booking hold and drop checkout. Run 200 buyers at once on one drop.
- [ ] Run them against staging at its production size.
- [ ] Record p95 latency, and check for zero oversells and zero double bookings.

**Done when** p95 is under 500 ms at the target load, with no oversells.

## 14. Security review before launch

`P1` `security`

- [ ] Run an external penetration test on the API and web, covering auth, IDOR across businesses, webhooks and uploads.
- [ ] Add dependency audits: OWASP dependency-check or GitHub dependency review for the API, and `pnpm audit` for JS.
- [ ] Turn on GitHub secret scanning and Dependabot.

**Done when** no high findings are open.

## 15. Production environment and first release

`P1` `release`

- [ ] Repeat items 2 to 6 for production, with `envs/production.tfvars` and a production certificate.
- [ ] Add required reviewers to the GitHub `production` environment.
- [ ] Publish release `v1.0.0` and approve the deploy.

**Done when** `https://kerbstall.com` and `https://api.kerbstall.com` serve production.

## 16. Database backups and a restore drill

`P1` `ops`

- [ ] Move the production Supabase project to a plan with point-in-time recovery.
- [ ] Do the restore drill in RUNBOOK section 6: restore to a new project, run the tests against it, and record the time taken.

**Done when** the drill is recorded, along with how much data can be lost and how long recovery takes.

## 17. Password rotation without downtime

`P2` `ops`

Supabase has one password for the `postgres` user, so rotating it causes about a minute of errors (RUNBOOK section 4).

- [ ] Create two app roles with the same grants, and switch `DATABASE_USER` between them on each rotation.

**Done when** a password rotation causes no errors.

## 18. Nigeria and Ghana launch

`P2` `payments`

- [ ] Activate Paystack and Flutterwave live accounts, and register their webhooks.
- [ ] Sign the Smile ID contract and put in live keys.
- [ ] Register the Termii sender ID `Kerbstall` with the networks in Nigeria and Ghana.
- [ ] Set NGN and GHS plan prices and check the fee settings.
- [ ] Have a local lawyer review the terms for each country.

**Done when** a Lagos test business takes a paid booking in NGN and receives a payout.

## 19. WhatsApp message templates

`P2` `messaging`

- [ ] Verify the Meta business and register the WhatsApp number.
- [ ] Submit the templates for approval: booking reminder, order ready, abandoned booking and receipt.
- [ ] Set `WHATSAPP_*` in staging, and register the webhook with `WHATSAPP_VERIFY_TOKEN`.

**Done when** a staging booking reminder arrives on WhatsApp.

## 20. Clear the Jackson deprecation warning in the Paystack provider

`P2` `tech-debt`

`PaystackProvider` calls `JsonNode.fields()`, which is deprecated.

- [ ] Replace it with `properties()`.
- [ ] Re-run the provider contract tests.

**Done when** the API compiles with no deprecation warnings.
