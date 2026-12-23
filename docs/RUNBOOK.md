# Kerbstall runbook

How to set up, deploy and look after Kerbstall. The commands assume a POSIX shell (Git Bash works on Windows) with
the AWS CLI, Terraform 1.10, Node 22 with pnpm 9 and Java 21.

| Piece | Where it runs | Deployed by |
| --- | --- | --- |
| API (`apps/api`) | AWS ECS Fargate in eu-west-2, behind an ALB | `.github/workflows/deploy-api.yml` |
| Database, auth, file storage | Supabase (Postgres 16 with PostGIS) | Flyway migrations, run by the API deploy |
| Redis | AWS ElastiCache | Terraform |
| Web (`apps/web`) | Vercel | `.github/workflows/deploy-web.yml` |
| Mobile (`apps/mobile`) | App Store and Play Store builds from EAS | `.github/workflows/mobile.yml` |
| Infrastructure | `infra/terraform`, state in S3 | By hand, `terraform apply` |

There are two environments, `staging` and `production`. A push to `main` deploys staging. Publishing a GitHub
release deploys the same commit to production, once the production environment's reviewers approve it.

## Contents

1. [Run it locally](#1-run-it-locally)
2. [Set up an environment for the first time](#2-set-up-an-environment-for-the-first-time)
3. [Deploy and roll back](#3-deploy-and-roll-back)
4. [Rotate a key](#4-rotate-a-key)
5. [Replay webhooks](#5-replay-webhooks)
6. [Restore the database](#6-restore-the-database)
7. [Which fake stands in for which key](#7-which-fake-stands-in-for-which-key)
8. [Watching it run](#8-watching-it-run)

## 1. Run it locally

No provider keys are needed for any of this.

```sh
docker compose up -d                 # Redis and Mailpit
cd apps/api && ./gradlew bootRun     # API: profile "local", every provider faked, demo data seeded
pnpm install && pnpm dev             # web on :3000 (or the next free port) and the Expo dev server
```

The database is the Supabase staging project. `./gradlew bootRun` reads `apps/api/.env.local`, which is
git-ignored, and takes its database settings from there. Create that file from the root `.env.supabase`:

```properties
DATABASE_URL=jdbc:postgresql://aws-0-eu-west-2.pooler.supabase.com:6543/postgres?sslmode=require
DATABASE_USER=postgres.<project-ref>
DATABASE_PASSWORD=<database password>
DB_PREPARE_THRESHOLD=0
FLYWAY_URL=jdbc:postgresql://aws-0-eu-west-2.pooler.supabase.com:5432/postgres?sslmode=require
FLYWAY_USER=postgres.<project-ref>
FLYWAY_PASSWORD=<database password>
PORT=8090
PUBLIC_API_URL=http://<your computer's Wi-Fi address>:8090
```

Without `DATABASE_URL` in that file, the API uses a database on this machine instead: start it with
`docker compose --profile localdb up -d`. Only the `local` profile reads `.env.local`, so the tests (profile
`test`) always use their own throwaway database. Redis is on port 56379 and Mailpit on 51025/58025, so they don't
clash with other projects using the standard ports.

Local runs share the staging database. The demo seed is safe to run again, but anything you create while
testing is visible on staging.

Sign in with any of these usernames. The password is always `plugdemo123`.

| Username | Who |
| --- | --- |
| `amara` | Ivy Hair Studio, a braider (deposits on) |
| `leon` | Sharp Lines Barbers, a barber (no deposits) |
| `titi` | Mama T's Kitchen, a home cook with a live drop (dated the day after the seed runs) |
| `sade` | Crumb & Co, a baker |
| `maya` | A customer |
| `plugadmin` | A Kerbstall admin (`/admin` on the web) |

The demo businesses, products and menus use real photos from Unsplash, kept in the public `demo` bucket in
Supabase Storage. `python infra/demo-photos/upload.py` puts them there (it reads `.env.supabase`); the seed points
at `SEED_PHOTO_BASE`, which defaults to that bucket on `SUPABASE_URL`.

Each business edits its site in the dashboard under Site (or the Site tab in the app): pick a template, a colour,
and the sections, then Publish. Edits save to a draft and only go live on Publish.

If the staging database is unreachable, run against a local one on a free port:
`PLUG_PG_PORT=55432 docker compose --profile localdb up -d`, then start the API with `DATABASE_URL`,
`FLYWAY_URL` set to `jdbc:postgresql://localhost:55432/plug` (user and password `plug`).

Payments open a "Test checkout" page. Texts, WhatsApp messages and push notifications are kept in an outbox you
can read at `GET /v1/dev/messages`. Email goes to Mailpit at http://localhost:58025. To try real Stripe test
webhooks against your machine, run `docker compose --profile stripe up` with `STRIPE_SECRET_KEY` set.

Each app has an `.env.example` listing every value it reads: [API](../apps/api/.env.example),
[web](../apps/web/.env.example), [mobile](../apps/mobile/.env.example).

### Google sign-in (Microsoft later)

Supabase Auth runs the Google screen; the API checks the Supabase token against the project's JWKS
(`SUPABASE_URL`), links it to a Kerbstall account and signs its own tokens, so the rest of the app does not change. A
verified email joins an existing account with that email; an unverified one is refused with `email-taken`.

Google is on in plug-staging. To set it up again or in another project:

1. Google Cloud console: create an OAuth client (Web application). Authorised redirect URI:
   `https://<project>.supabase.co/auth/v1/callback`.
2. Put the client ID and secret in `.env.oauth` at the repo root (git-ignored) and run
   `python infra/supabase-auth/configure.py`. It turns on Google and sets the redirect list:
   `http://localhost:*/auth/callback`, `https://kerbstall.com/auth/callback`, `plug://auth-callback` and `exp://**`.
3. Set `NEXT_PUBLIC_SUPABASE_URL` (web) and `EXPO_PUBLIC_SUPABASE_URL` (mobile). Empty hides the buttons.
   `NEXT_PUBLIC_OAUTH_PROVIDERS` / `EXPO_PUBLIC_OAUTH_PROVIDERS` pick the buttons and default to `google`.

On a phone with Expo Go, start Expo with `pnpm --filter ./apps/mobile dev:tunnel` (needs `npm i -g @expo/ngrok`
once). Supabase refuses to send anyone back to a private IP address such as `exp://192.168.x.x:8097`, whatever the
redirect list says, and falls back to the site URL, so the browser never returns to the app. The tunnel gives Expo
Go a public hostname that `exp://**` matches. Builds use `plug://auth-callback` and do not need this. The API also
needs `SUPABASE_URL` in `apps/api/.env.local`, or it checks Google tokens against the wrong project.

To add Microsoft later: in the Azure portal, App registrations, make an app for "Accounts in any organizational
directory and personal Microsoft accounts" with the same Supabase callback as its Web redirect URI, and a client
secret. Fill in `AZURE_CLIENT_ID` and `AZURE_CLIENT_SECRET` in `.env.oauth`, run the script again, and set the provider
lists to `google,azure`. The Microsoft button and the API side are already built.

## 2. Set up an environment for the first time

Do these steps once per AWS account. They are in order.

### 2.1 State bucket and GitHub sign-in to AWS

```sh
aws s3api create-bucket --bucket plug-terraform-state --region eu-west-2 \
  --create-bucket-configuration LocationConstraint=eu-west-2
aws s3api put-bucket-versioning --bucket plug-terraform-state --versioning-configuration Status=Enabled
aws s3api put-public-access-block --bucket plug-terraform-state \
  --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true

# Lets GitHub Actions sign in to AWS without stored keys. Terraform reads this provider; it does not create it.
aws iam create-open-id-connect-provider --url https://token.actions.githubusercontent.com \
  --client-id-list sts.amazonaws.com
```

### 2.2 Certificate

Request a certificate in ACM in eu-west-2 for `api.staging.kerbstall.com` or `api.kerbstall.com`. Validate it by DNS: add the
CNAME ACM shows you in Cloudflare, with the proxy off. Put its ARN in `infra/terraform/envs/<env>.tfvars` as
`certificate_arn`. `github_repository` is already `Osayuki04/kerbstall`; the deploy role trusts only that
repository, so change it if the code moves.

### 2.3 Apply Terraform

```sh
cd infra/terraform
terraform init -backend-config=envs/staging.s3.tfbackend
terraform plan -var-file=envs/staging.tfvars -out=staging.plan
terraform apply staging.plan
terraform output
```

The outputs give you everything the next steps need: `alb_dns_name`, `deploy_role_arn`, `private_subnets`,
`api_security_group`, `api_secret_name` and `nat_ip`. The ECS service starts with no healthy task until the
first deploy, and that is expected.

### 2.4 Fill in the keys

Staging already exists: Supabase project `plug-staging` (ref `cdfxsmrrvizfjkznbwfy`, London). It has PostGIS,
btree_gist, pg_trgm and pgcrypto in the `extensions` schema, every migration applied, RLS on every table, and the
`public` and `private` storage buckets. Auth uses phone codes only: email sign-in is off and redirects are allowed
for `staging.kerbstall.com`, `plug://` and localhost. Its values are in the git-ignored `.env.supabase` at the repo root.
For a new project, install the extensions into `extensions` before the first migration, so they do not land in
`public`:

```sql
CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
```


Terraform creates the secret `plug/<env>/api` with every key set to an empty value. Write the real values
outside Terraform, so they never reach Terraform state or git. Follow [section 4](#4-rotate-a-key), but fill in
every key at once. For Supabase:

- `DATABASE_URL` is the transaction pooler, `jdbc:postgresql://aws-0-eu-west-2.pooler.supabase.com:6543/postgres?sslmode=require`,
  with `DATABASE_USER=postgres.<project-ref>`. `DB_PREPARE_THRESHOLD=0` is already set in the task definition.
- `FLYWAY_URL` is the session pooler, the same host on port 5432, because migrations need session features. The
  direct host `db.<project-ref>.supabase.co` is IPv6 only, and the VPC has no IPv6.
- Set `SUPABASE_IMAGE_TRANSFORMS=true` only on the Pro plan. Without it, photos are served at full size.
- In Supabase, under Database, Network restrictions, allow only `nat_ip` from the Terraform output.

Sign-in is the API's own (username and password, see [ARCHITECTURE](ARCHITECTURE.md#sign-in)). Each environment
needs `AUTH_SIGNING_KEY`, a private RSA key as a JWK: run `./gradlew authKey` in `apps/api` and store the output in
Secrets Manager. The API refuses to start without it outside `local` and `test`. Rotating it signs everyone out
within 15 minutes (their access tokens stop verifying; their refresh tokens still work, so the apps sign in again
quietly). Local runs make a key once and keep it in `apps/api/.local/` (git-ignored).

### 2.5 GitHub environments

Create the environments `staging` and `production`. Give production required reviewers.

| Name | Kind | Value |
| --- | --- | --- |
| `AWS_DEPLOY_ROLE_ARN` | variable | `deploy_role_arn` output |
| `PRIVATE_SUBNETS` | variable | `private_subnets` output, comma separated |
| `API_SECURITY_GROUP` | variable | `api_security_group` output |
| `API_URL` | variable | `https://api.staging.kerbstall.com` or `https://api.kerbstall.com` |
| `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | variable | From `vercel link` (`.vercel/project.json`) |
| `WEB_DOMAIN` | variable | `staging.kerbstall.com` or `kerbstall.com` |
| `VERCEL_TOKEN` | secret | A Vercel token scoped to the team |
| `EXPO_TOKEN` | secret (repository) | Expo access token for EAS builds |
| `EAS_ENABLED` | variable (repository) | `true` once the EAS project exists |
| `AWS_PLAN_ROLE_ARN` | variable (repository, optional) | A read-only role. When it is set, CI runs a real `terraform plan` on pull requests. |

### 2.6 Vercel

Create one Vercel project with the root directory `apps/web` and the framework set to Next.js. Turn off Vercel's
own Git deploys, because the workflow deploys instead. Add the values from
[apps/web/.env.example](../apps/web/.env.example) for Preview (staging) and Production.

### 2.7 DNS in Cloudflare

| Record | Points at | Proxy |
| --- | --- | --- |
| `api.staging` / `api` | CNAME to the `alb_dns_name` output | On (SSL mode "Full (strict)") |
| `staging` / `@` and `www` | Vercel's CNAME `cname.vercel-dns.com` | Off |
| `sites` | CNAME to Vercel. This is the fallback origin for businesses' own domains. | On |

Businesses' own domains use Cloudflare for SaaS custom hostnames on the zone in `CLOUDFLARE_ZONE_ID`. The API
creates and checks them; the fallback origin must be `CLOUDFLARE_FALLBACK_ORIGIN` (`sites.kerbstall.com`).

### 2.8 Provider webhooks

Register these URLs with each provider and copy each signing secret into the secret (section 4):

| Provider | URL | Secret key |
| --- | --- | --- |
| Stripe (payments and Connect) | `https://<api>/v1/webhooks/stripe` | `STRIPE_WEBHOOK_SECRET` |
| Stripe Identity | `https://<api>/v1/webhooks/stripe-identity` | `STRIPE_IDENTITY_WEBHOOK_SECRET` (each Stripe endpoint has its own secret) |
| Paystack | `https://<api>/v1/webhooks/paystack` | signed with `PAYSTACK_SECRET_KEY` |
| Flutterwave | `https://<api>/v1/webhooks/flutterwave` | `FLUTTERWAVE_WEBHOOK_HASH` |
| Smile ID | `https://<api>/v1/webhooks/smile-id` | signed with `SMILE_ID_API_KEY` |
| WhatsApp Cloud API | `https://<api>/v1/webhooks/whatsapp` | verify token `WHATSAPP_VERIFY_TOKEN`, signature `WHATSAPP_APP_SECRET` |

Then push to `main`. The first deploy migrates the database and starts the API.

## 3. Deploy and roll back

### API

Each deploy, from [deploy-api.yml](../.github/workflows/deploy-api.yml), runs these steps:

1. Builds the image, tagged with the commit SHA, and pushes it to ECR. If that SHA is already built, it skips the build.
2. Runs the migrate task: the same image with the `migrate` profile. The task applies Flyway migrations and exits. A
   non-zero exit stops the deploy before any traffic moves.
3. Registers a new task definition with the new image. ECS replaces tasks one by one and only moves traffic once
   `/actuator/health/readiness` passes. The circuit breaker rolls back on its own if the new tasks never become
   healthy.
4. Smoke tests `GET /actuator/health/readiness` and `GET /v1/public/categories`.

- **Production:** publish a GitHub release on the commit, then approve the run.
- **Roll back:** in Actions, run "Deploy API" with the environment set and `ref` set to the last good SHA. It reuses
  that SHA's image. Migrations only move forward, so they must stay backward compatible: add first, remove a
  release later.
- **Migrate by hand**, for example after restoring a database:

```sh
aws ecs run-task --cluster plug-<env> --launch-type FARGATE --task-definition plug-<env>-migrate \
  --network-configuration "awsvpcConfiguration={subnets=[<private subnets>],securityGroups=[<api sg>]}"
```

### Web

[deploy-web.yml](../.github/workflows/deploy-web.yml) builds with `vercel build` and deploys the result. Staging is
aliased to `WEB_DOMAIN`; production promotes it. To roll back, run `vercel rollback <deployment-url>`, or use
"Instant Rollback" in the Vercel dashboard.

### Mobile

[mobile.yml](../.github/workflows/mobile.yml) runs the Maestro flows (sign up, book, pay) on an Android emulator
against a local API on every pull request that touches the app. Store builds come from EAS on a release:
`eas build --profile production --platform all`, then `eas submit`. To run the Maestro flows yourself, build the
e2e app (`eas build --profile e2e --platform android --local`), start the API locally, install the APK on an
emulator and run `maestro test apps/mobile/.maestro`.

## 4. Rotate a key

Every provider key lives in one JSON secret per environment, `plug/<env>/api`. The tasks read it when they
start, so a rotation is: write the new value, then restart the tasks.

```sh
ENV=staging KEY=STRIPE_SECRET_KEY VALUE='sk_live_...'
SECRET=plug/$ENV/api
aws secretsmanager get-secret-value --secret-id $SECRET --query SecretString --output text \
  | jq --arg k "$KEY" --arg v "$VALUE" '.[$k] = $v' > /tmp/secret.json
aws secretsmanager put-secret-value --secret-id $SECRET --secret-string file:///tmp/secret.json
rm /tmp/secret.json
aws ecs update-service --cluster plug-$ENV --service plug-$ENV-api --force-new-deployment
aws ecs wait services-stable --cluster plug-$ENV --services plug-$ENV-api
```

**Adding a new key** (one added to `secret_keys` in `infra/terraform/secrets.tf`): write it into the JSON with
the commands above *before* applying Terraform or deploying. ECS refuses to start a task that names a key the
secret does not have, and Terraform does not touch the secret's values after creating it.

Keep the old key working until `services-stable` returns, then revoke it at the provider. Some keys need care:

- **Webhook secrets** (`STRIPE_WEBHOOK_SECRET`, `STRIPE_IDENTITY_WEBHOOK_SECRET`, `FLUTTERWAVE_WEBHOOK_HASH`, `WHATSAPP_APP_SECRET`): Stripe lets
  two secrets overlap for up to 24 hours, so roll the endpoint secret in Stripe, update Kerbstall, then expire the old
  one. Events that fail signature checks during the switch are retried by the provider. If any were lost, replay
  them (section 5).
- **`DATABASE_PASSWORD`**: create the new password in Supabase first, update `DATABASE_PASSWORD` and
  `FLYWAY_PASSWORD`, and restart. Supabase has only one password for the `postgres` user, so expect a minute of
  errors. To avoid that, use a separate app role and rotate between two roles.
- **`SUPABASE_SERVICE_ROLE_KEY`**: rotating the JWT secret in Supabase signs everyone out. Do it only if the key
  leaked.
- **Web values** are in Vercel. Change them there, then redeploy. `NEXT_PUBLIC_` values are compiled in, so a
  redeploy is required.
- **Mobile values** (`EXPO_PUBLIC_`) ship inside the app. Publishable keys need no rotation. If one does change,
  ship a new build and keep the old key valid until most people have updated.

If a key has leaked, revoke it at the provider straight away and accept the downtime. Then look in Sentry and
the provider's logs for misuse.

## 5. Replay webhooks

Every webhook is stored in `webhook_event` before it is applied. A delivery that fails, for example because the
database was away, keeps the row with `processed_at` empty and the error. The provider retries on its own
(Stripe for 3 days, Paystack and Flutterwave for a few hours). Replaying is safe: the row lock and
`processed_at` make an event change state once, however often it arrives.

- **From the admin console:** sign in at `https://<web>/admin/webhooks` with an admin account. The page lists
  stuck events, oldest first, with their last error. Use "Replay" on one event or "Replay all". Every attempt
  is written to the admin audit log.
- **From the API:** `GET /v1/admin/webhooks`, `POST /v1/admin/webhooks/replay` or
  `POST /v1/admin/webhooks/{id}/replay`, with an admin token.
- **Events that never reached Kerbstall**, for example during an outage before the ALB: ask the provider to resend.
  In the Stripe dashboard, open Developers, Webhooks, the endpoint, then each failed event, and choose Resend.
  Or use `stripe events resend evt_... --webhook-endpoint we_...`. In Paystack, open Settings, API keys and
  webhooks, then "Resend". In Flutterwave, open Settings, Webhooks, then "Retry". Duplicates are ignored.
- **Find gaps:** compare the provider's list of successful payments with `payment` rows still in `pending`:

```sql
SELECT id, provider, provider_ref, created_at FROM payment
WHERE status = 'pending' AND created_at < now() - interval '30 minutes' ORDER BY created_at;
```

If an event keeps failing with the same error, it is a bug. Fix it and deploy, then replay.

## 6. Restore the database

Supabase takes daily backups. On Pro and above, point-in-time recovery (PITR) lets you choose the minute.
Restoring in place overwrites everything written since that point, so first decide which you need:

- **Something was deleted or broken, and the rest of the data is fine:** restore to a new project, copy the
  rows you need back, and leave production running.
  1. In Supabase, open the production project, then Database, Backups, then "Restore to new project". Pick the
     time just before the damage.
  2. Copy the rows across, for example:
     `pg_dump --data-only -t <table> --where "..." "<restored url>" | psql "<production url>"`.
     Or copy with `\copy` for a filtered set.
  3. Delete the restored project afterwards.
- **The whole database is lost or corrupt:** restore in place.
  1. Stop writes. Scale the API to zero:
     `aws ecs update-service --cluster plug-<env> --service plug-<env>-api --desired-count 0`.
     The web and the app show their "Something went wrong, try again" states while the API is down.
  2. In Supabase, open Database, then Backups. Restore the latest daily backup, or a PITR point.
  3. Run the migrate task (section 3) in case the backup predates a migration. Flyway only applies what is
     missing.
  4. Scale back up to `api_min_count`.
  5. Payments after the restore point exist at the providers but not in Kerbstall. Ask each provider to resend
     events since that time (section 5). Bookings and orders come back as their payments are replayed. Check
     the pending payments query in section 5 for anything left over.
- **Practice:** once a quarter, restore production to a new project, run `./gradlew test` against it with
  `DATABASE_URL` pointed there, and record how long it took.

Redis holds only short-lived things such as rate limits and caches. Bookings, holds and stock live in Postgres.
Redis needs no restore; a new node starts empty and fills again.

## 7. Which fake stands in for which key

Each provider sits behind an interface with a real and a fake implementation, chosen by Spring profile. The
`local` and `test` profiles turn on every fake. In an environment whose keys are not issued yet, add only the
fakes you need to `spring_profiles` in the environment's tfvars, for example `prod,fake-identity`. Never put
`fake-payments` in production: it takes no money.

| Profile | Replaces | Keys it stands in for |
| --- | --- | --- |
| `fake-payments` | Stripe, Paystack, Flutterwave, Stripe Connect and saved cards. Shows a test checkout and sends itself signed webhooks. | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_CONNECT_CLIENT_ID`, `PAYSTACK_SECRET_KEY`, `FLUTTERWAVE_SECRET_KEY`, `FLUTTERWAVE_WEBHOOK_HASH` |
| `fake-identity` | Stripe Identity and Smile ID. Checks pass at `/v1/dev/identity`. | `SMILE_ID_PARTNER_ID`, `SMILE_ID_API_KEY` |
| `fake-messaging` | Twilio, Termii, WhatsApp and Expo push. Messages go to an outbox at `/v1/dev/messages`, and email goes to SMTP (Mailpit). | `TWILIO_*`, `TERMII_*`, `WHATSAPP_*`, `RESEND_API_KEY`, `EXPO_ACCESS_TOKEN` |
| `fake-domains` | Cloudflare for SaaS. Custom domains go live at once. | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ZONE_ID` |
| `fake-ai` | Anthropic. The assistant answers from fixed rules. | `ANTHROPIC_API_KEY` |
| `fake-storage` | Supabase Storage. Files are saved on local disk and served by the API. | `SUPABASE_SERVICE_ROLE_KEY` |
| `seed` | Adds the four demo businesses and the people in section 1. | none |

Sentry and OpenTelemetry need no fake: with `SENTRY_DSN` empty, Sentry is off.

## 8. Watching it run

- **Logs:** CloudWatch log group `/plug/<env>/api`, kept 14 days in staging and 90 in production. Lines are JSON
  with the request's `traceId`. Code that logs a
  phone number or email masks it first (`shared/security/Pii`), and card details never reach Kerbstall. Run
  `aws logs tail /plug/<env>/api --follow`.
- **Errors:** Sentry, one project each for the API, web and mobile, tagged with the environment.
- **Alarms** (SNS topic `plug-<env>-alarms`, which emails `alarm_email`): more than 10 API 5xx responses a minute for
  5 minutes, and no healthy API task for 3 minutes.
- **Health:** `/actuator/health/liveness` (the process is up) and `/actuator/health/readiness` (started and taking
  traffic). `/actuator/health` also checks the database and Redis. `/actuator/prometheus` is blocked at the ALB.
- **Scheduled jobs** (db-scheduler, table `scheduled_tasks`): hold expiry, reminders, abandoned-booking texts,
  review requests, rebook reminders and the Monday summary, among others. A job that keeps failing shows in
  `scheduled_tasks.consecutive_failures`:
  `SELECT task_name, task_instance, consecutive_failures, last_failure FROM scheduled_tasks WHERE consecutive_failures > 0;`
- **Into a running task** (staging only): `aws ecs execute-command --cluster plug-staging --task <id> --container api --interactive --command sh`.
