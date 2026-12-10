# Deploying Loadbearing

The site runs with no database at all: every page works and progress is saved in the visitor's browser. Accounts (email and password, progress synced across devices) switch on when two environment variables are set: `DATABASE_URL` and `BETTER_AUTH_SECRET`. This guide takes a first deploy from nothing to working accounts on free tiers: Neon for Postgres, Vercel for hosting.

## What v1 accounts do and do not do

- Email and password only. No email verification, no password reset and no social sign-in in v1, because the site sends no email. A learner who forgets their password cannot recover the account; their progress is still in each browser they used. The sign-up form says so.
- Passwords are 10 to 128 characters and hashed by Better Auth (scrypt).
- Sessions are database rows referenced by an httpOnly, SameSite=Lax cookie, `Secure` in production, valid for 30 days and refreshed daily.
- Better Auth's rate limiting is on in every environment and stored in Postgres (serverless instances share no memory). Sign-in and sign-up allow 3 attempts per 10 seconds per IP address; other auth routes 100 per minute.
- Sign-up does not reveal whether an email already has an account.

## Free tier facts (checked 6 December 2026)

Neon Free plan, from [neon.com/docs/introduction/plans](https://neon.com/docs/introduction/plans) (page last updated 1 December 2026): up to 100 projects, 1 GB of storage per project (20 GB across the account), 100 CU-hours of compute per project per month, up to 10 branches per project, 5 GB of public egress per project per month, 6 hours of instant restore history. Computes scale to zero after 5 minutes idle and that cannot be turned off, so the first request after a quiet spell waits for a cold start of a few hundred milliseconds.

Vercel Hobby is free and for personal, non-commercial projects only. Commercial use needs Pro; see [Fair use guidelines](https://vercel.com/docs/limits/fair-use-guidelines) and the [terms](https://vercel.com/legal/terms). Limits on the Hobby plan are listed at [vercel.com/docs/plans/hobby](https://vercel.com/docs/plans/hobby).

Re-check both pages before relying on a number; plans change.

## Steps

### Database

The shortest route is Vercel's own Neon integration: in the Vercel project open **Storage**, add **Neon** and connect it to the project. It creates the database and sets `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct) on the project for you, along with other variables this app does not read. Then skip to step 5, copying the two values from the database's `.env.local` tab in Vercel. To create the database in Neon directly instead:

1. Sign in at [console.neon.tech](https://console.neon.tech) and create a project. Pick the region closest to your Vercel functions (Vercel's default is Washington, D.C., `iad1`, so choose AWS `us-east-1`). Postgres 17 is fine.
2. On the project dashboard, open **Connect**. Leave the branch as `main` (your production branch) and the role and database as created.
3. Turn **Connection pooling** on and copy the connection string. It looks like `postgresql://USER:PASSWORD@ep-NAME-pooler.REGION.aws.neon.tech/neondb?sslmode=require`. The host must contain `-pooler`: the app runs in many short-lived serverless instances and the pooler (PgBouncer) stops them exhausting Postgres connections.
4. Optional but recommended: also copy the string with pooling turned off (no `-pooler` in the host). Migrations use it when it is set as `DATABASE_URL_UNPOOLED`.

### Local configuration and the schema

5. In the repository, copy `.env.example` to `.env.local` and fill in:
   - `DATABASE_URL`: the pooled string from step 3.
   - `DATABASE_URL_UNPOOLED`: the direct string from step 4, if you copied it.
   - `BETTER_AUTH_SECRET`: a long random string. Generate one with `openssl rand -base64 32`. Use a different secret for production and preview, and never commit it. Changing it signs everyone out.
   - `BETTER_AUTH_URL`: the address the dev server runs on, `http://localhost:3000` by default.
6. Create the tables: `pnpm db:migrate`. This applies the SQL files in `drizzle/` (Better Auth's `user`, `session`, `account`, `verification` and `rate_limit` tables, plus `lesson_progress`, `quiz_result` and `exercise_answer`) and records them in `drizzle.__drizzle_migrations`, so running it again is a no-op. Check in the Neon console's **Tables** view that the eight tables exist.
7. Run `pnpm dev`, open `/sign-up`, create an account, and confirm you land on `/dashboard` with "Signed in as ...". Open a lesson, mark it complete, then sign in from a private window: the lesson shows as complete there too.

When the schema changes later: edit `src/db/schema.ts`, run `pnpm db:generate` to write a new SQL file into `drizzle/`, review it, commit it, then run `pnpm db:migrate` against each database.

### Hosting

8. Push the repository to GitHub.
9. At [vercel.com/new](https://vercel.com/new), import the repository. Vercel detects Next.js; keep the defaults (build command `pnpm build`, Node runtime). Do not deploy yet if it offers; set the variables first. If it has already deployed, that is fine: the site works without them, with accounts switched off.
10. In the Vercel project, **Settings > Environment Variables**, add for the **Production** environment only:
    - `DATABASE_URL`: the pooled production string.
    - `BETTER_AUTH_SECRET`: a fresh `openssl rand -base64 32`.
    - `BETTER_AUTH_URL`: optional on Vercel. When it is unset the app accepts the project's production domain, which Vercel provides as `VERCEL_PROJECT_PRODUCTION_URL`, and each deployment's own hosts. Set it (the exact origin, no trailing slash) only when the site is reached on more than one domain, for example both `www.` and the bare domain, or when hosting somewhere other than Vercel.
11. For the **Preview** environment, point at a Neon branch, not production data. Preview deployments run every pull request's code; a bug or a test sign-up there should never touch real learners' rows.
    - In Neon, **Branches > Create branch**, name it `preview`, parent `main`. It starts as a copy of production's schema (and data, at that moment); `pnpm db:migrate` with its URL keeps it current. It counts toward the 10 branches per project on the Free plan.
    - Copy that branch's pooled connection string and set it as `DATABASE_URL` for **Preview**.
    - Set a separate `BETTER_AUTH_SECRET` for **Preview**.
    - Leave `BETTER_AUTH_URL` unset for Preview. Each preview deploy has its own host; when the variable is absent the app accepts only that deployment's own hosts (`VERCEL_URL` and `VERCEL_BRANCH_URL`, which Vercel sets) for auth callbacks and origin checks.
    - Neon's Vercel integration can create a branch per preview deploy automatically. It is optional; one shared `preview` branch is enough to start.
12. Redeploy (**Deployments > ... > Redeploy**) so the build picks up the variables. Environment variables are read when the app starts, and the account pages are prerendered with accounts on or off depending on them, so a redeploy is required after any change.
13. Make sure the production database has the schema: run `pnpm db:migrate` locally with `DATABASE_URL` (and `DATABASE_URL_UNPOOLED`) set to the production strings, once per migration. Do the same with the preview branch's strings.

### Verify

14. Open the production URL. The top bar shows **Sign in**. Go to `/sign-up`; you should see the form, not the "Accounts are not set up" notice. If you see the notice, the variables are missing from Production or you have not redeployed.
15. Create an account. You should land on `/dashboard` showing "Signed in as ...". In the Neon console, the `user` and `session` tables each have a row.
16. Open a lesson and mark it complete. Within a couple of seconds the `lesson_progress` table has a row for your user. Sign in on another device or browser and the lesson shows as complete.
17. Sign out from the account menu. The progress stays in that browser; the `session` row is gone.
18. Try five wrong passwords quickly. After the third you get "Too many attempts. Wait a minute, then try again."

## Troubleshooting

- **"Accounts are not set up on this deployment"**: `DATABASE_URL` or `BETTER_AUTH_SECRET` is missing in that environment, or the deployment predates them. Set both and redeploy.
- **Sign-in fails with "The server had a problem"**: usually the schema is missing. Run step 13 against that database. The function logs in Vercel show the Postgres error.
- **403 "Invalid origin" on sign-in**: the host in the address bar is not one the app accepts. On Vercel that means a second domain (for example `www.` against the bare domain): set `BETTER_AUTH_URL` to the exact origin users visit, or redirect the other host to it.
- **`ETIMEDOUT` from `pnpm db:migrate` or local sign-in**: the machine is far from the database region and no address connected in time. The app and `drizzle.config.ts` already allow 2 seconds per address; if it still fails, check that outbound port 5432 is open on your network.
- **First request after a while is slow**: Neon's free compute resumed from scale to zero. Expected on the free plan.
