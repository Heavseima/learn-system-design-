import "server-only";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { getNodeDb } from "@/db/client";
import { authSchema } from "@/db/schema";
import { PASSWORD_MAX, PASSWORD_MIN } from "@/components/account/rules";
import { site } from "@/lib/site";

/**
 * Accounts are optional. Without a database and a secret the app runs in
 * browser-only mode: no auth routes, progress stays in localStorage. Every
 * account surface checks this one helper.
 */
export function accountsEnabled(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET);
}

/*
 * Which origins may use the auth routes. BETTER_AUTH_URL wins when it is set.
 * Otherwise, on Vercel, accept the hosts Vercel says belong to this
 * deployment: in production the project's production domain
 * (VERCEL_PROJECT_PRODUCTION_URL), and always the deployment's own hosts
 * (VERCEL_URL, VERCEL_BRANCH_URL), since every preview gets a new one. So a
 * Vercel deploy needs no BETTER_AUTH_URL unless the site is reached on more
 * than one domain.
 */
function baseURL(): BetterAuthOptions["baseURL"] {
  if (process.env.BETTER_AUTH_URL) return process.env.BETTER_AUTH_URL;
  const production = process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : undefined;
  const hosts = [production, process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL].filter((host): host is string => Boolean(host));
  if (hosts.length > 0) return { allowedHosts: [...new Set(hosts)], fallback: `https://${hosts[0]}`, protocol: "https" };
  return undefined;
}

/*
 * On Vercel, also trust the origin of the host the request arrived on. Vercel
 * only routes this project's own domains to the app, and a page on another
 * site cannot change the Host a browser sends, so "Origin equals Host" is the
 * same-origin check. This covers every domain attached to the project,
 * whichever one VERCEL_PROJECT_PRODUCTION_URL happens to name.
 */
function sameHostOrigin(request?: Request): string[] {
  if (!process.env.VERCEL || !request) return [];
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  return host ? [`https://${host}`] : [];
}

function createAuth() {
  return betterAuth({
    appName: site.name,
    baseURL: baseURL(),
    trustedOrigins: async (request) => sameHostOrigin(request),
    secret: process.env.BETTER_AUTH_SECRET,
    // transaction: true so user + credential account are written atomically.
    database: drizzleAdapter(getNodeDb(), { provider: "pg", schema: authSchema, transaction: true }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: PASSWORD_MIN,
      maxPasswordLength: PASSWORD_MAX,
      // v1 has no email sending, so no verification or reset flows.
      requireEmailVerification: false,
      // With autoSignIn off, signing up with an email that already exists gets
      // the same response as a fresh sign-up, so the endpoint does not reveal
      // which emails have accounts. The form signs in as a second step.
      autoSignIn: false,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
    rateLimit: {
      // On in every environment, not only production, and stored in Postgres
      // because serverless instances do not share memory. Sign-in and sign-up
      // get Better Auth's stricter built-in rule (3 per 10 seconds per IP).
      enabled: true,
      storage: "database",
      window: 60,
      max: 100,
    },
    advanced: {
      useSecureCookies: process.env.NODE_ENV === "production",
    },
    // nextCookies must be last: it lets server actions that call auth.api set cookies.
    plugins: [nextCookies()],
  });
}

type Auth = ReturnType<typeof createAuth>;
let instance: Auth | undefined;

/** The Better Auth instance, built on first use. Throws when accounts are not configured. */
export function getAuth(): Auth {
  if (!accountsEnabled()) throw new Error("Accounts are not configured on this deployment.");
  instance ??= createAuth();
  return instance;
}

/** The signed-in user for this request, or null. Call only inside a request scope. */
export async function getSessionUser(requestHeaders: Headers): Promise<{ id: string; name: string; email: string } | null> {
  if (!accountsEnabled()) return null;
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session) return null;
  return { id: session.user.id, name: session.user.name, email: session.user.email };
}
