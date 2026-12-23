# Kerbstall

Booking, an online shop and a marketplace for small local businesses: braiders, barbers, home cooks, bakers.
It has one app with a customer mode and a business mode, a web app for booking sites, story links, the
marketplace, the business dashboard and the admin console, and one API behind them. The UK launches first, then
Nigeria and Ghana.

| Folder | What |
| --- | --- |
| `apps/api` | Java 21, Spring Boot 3.5 modular monolith (Gradle). Modules in `com.plug.<module>`; ArchUnit keeps them apart. |
| `apps/web` | Next.js 15 |
| `apps/mobile` | Expo SDK 58, Expo Router |
| `packages/api-client` | Types generated from the API's OpenAPI document, plus shared formatting |
| `packages/design` | The black and white design tokens for both apps ([DESIGN.md](DESIGN.md)) |
| `infra/terraform` | AWS: VPC, ALB, ECS Fargate, ElastiCache, ECR, Secrets Manager |
| `docs` | [Architecture](docs/ARCHITECTURE.md), [decisions](docs/DECISIONS.md), [runbook](docs/RUNBOOK.md), [Figma frame map](docs/FIGMA_FRAMES.md) |

## Run it

You need Docker, Java 21, Node 22 and pnpm 9. No provider keys are needed: the local profile fakes every third
party and seeds four businesses.

```sh
docker compose up -d                  # Redis and Mailpit
cd apps/api && ./gradlew bootRun      # the API, API docs at /swagger-ui.html
pnpm install && pnpm dev              # web on http://localhost:3000 (or the next free port), Expo for the app
```

The database is the Supabase staging project: `apps/api/.env.local` (git-ignored) holds its connection details,
the API port and more. See [the runbook](docs/RUNBOOK.md#1-run-it-locally) for what goes in it.

Sign in with the username `amara` (a braider), `leon` (a barber), `titi` (a home cook with a live drop),
`sade` (a baker), `maya` (a customer) or `plugadmin` (an admin). Every demo password is `plugdemo123`. Password
reset emails land in Mailpit at http://localhost:58025. See [the runbook](docs/RUNBOOK.md#1-run-it-locally) for
ports, the message outbox and test payments.

## Check it

```sh
cd apps/api && ./gradlew spotlessCheck test   # unit, property, concurrency and provider contract tests (Testcontainers)
pnpm typecheck && pnpm test                   # web, app and api-client
pnpm --filter @plug/web e2e                   # Playwright: sign-in, password reset, story link to paid order
maestro test apps/mobile/.maestro             # sign up, log in, book, pay (needs the e2e build, see the runbook)
```

After changing an API endpoint, run `./gradlew exportOpenApi` in `apps/api` and `pnpm api:types` at the root,
and commit both. CI fails when either is out of date.
