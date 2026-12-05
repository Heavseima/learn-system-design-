import { sql } from "drizzle-orm";
import { bigint, boolean, check, index, integer, jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

/*
 * Better Auth core tables. Field names and types follow what
 * @better-auth/drizzle-adapter 1.7.29 generates for email and password with
 * database-backed rate limiting; the adapter maps its models by these export
 * names (user, session, account, verification, rateLimit).
 */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").$onUpdate(() => new Date()).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_userId_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").$onUpdate(() => new Date()).notNull(),
  },
  (table) => [index("account_userId_idx").on(table.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

/** Rate limit counters live in Postgres because serverless instances do not share memory. */
export const rateLimit = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

/*
 * Learner progress. One row per (user, item); updated_at is epoch
 * milliseconds, the same clock as `updatedAt` in src/lib/progress/types.ts,
 * and decides every merge. Every query filters on user_id, which is the
 * leading column of each primary key, so the key's index serves them all.
 */

export const lessonProgress = pgTable(
  "lesson_progress",
  {
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    itemId: text("item_id").notNull(),
    status: text("status", { enum: ["started", "done"] }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.itemId] }),
    check("lesson_progress_status_check", sql`${table.status} in ('started', 'done')`),
  ],
);

export const quizResult = pgTable(
  "quiz_result",
  {
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    itemId: text("item_id").notNull(),
    score: integer("score").notNull(),
    total: integer("total").notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.itemId] }),
    check("quiz_result_score_check", sql`${table.total} > 0 and ${table.score} >= 0 and ${table.score} <= ${table.total}`),
  ],
);

export const exerciseAnswer = pgTable(
  "exercise_answer",
  {
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    itemId: text("item_id").notNull(),
    answer: text("answer").notNull(),
    rubric: jsonb("rubric").$type<Record<string, boolean>>().notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.itemId] })],
);

export const authSchema = { user, session, account, verification, rateLimit };
