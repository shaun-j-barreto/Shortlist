import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type {
  AnalysisPayload,
  DeterministicTelemetry,
  FileType,
} from "@/lib/analyzer/types";

/**
 * Better Auth core tables.
 *
 * Generated with `npx @better-auth/cli generate` against the auth config in
 * `src/lib/auth/server.ts` (Google provider, email/password disabled, plus the
 * three `default*` user fields). Regenerate after changing the auth config
 * instead of hand-editing these definitions.
 */
export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
  defaultRole: text("default_role").default(""),
  defaultDomain: text("default_domain").default(""),
  defaultExperience: text("default_experience").default(""),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => new Date())
      .notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_userId_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => new Date())
      .notNull(),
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
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

/**
 * Derived reports only. The uploaded PDF/DOCX and its file name are never
 * written here. Each row is capped to the newest three per user by the insert
 * query in `src/lib/db/queries/analyses.ts`.
 */
export const analyses = pgTable(
  "analyses",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    role: text("role").notNull(),
    experience: text("experience").notNull(),
    domain: text("domain").notNull(),
    targetCompany: text("target_company").notNull(),
    hasJobDescription: boolean("has_job_description").notNull().default(false),
    score: integer("score").notNull(),
    fileType: text("file_type").$type<FileType>().notNull(),
    contentHash: text("content_hash").notNull(),
    analysis: jsonb("analysis").$type<AnalysisPayload>().notNull(),
    deterministic: jsonb("deterministic")
      .$type<DeterministicTelemetry>()
      .notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("analyses_user_hash_unique").on(
      table.userId,
      table.contentHash,
    ),
    index("analyses_user_created_idx").on(table.userId, table.createdAt),
  ],
);

/**
 * Monthly quota counter. Kept separate from `analyses` because reports are
 * pruned to three while quota usage must survive pruning for the month.
 */
export const usageCounters = pgTable(
  "usage_counters",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    period: text("period").notNull(),
    count: integer("count").notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.userId, table.period] })],
);

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
  analyses: many(analyses),
  usageCounters: many(usageCounters),
}));

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, {
    fields: [session.userId],
    references: [user.id],
  }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, {
    fields: [account.userId],
    references: [user.id],
  }),
}));

export const analysesRelations = relations(analyses, ({ one }) => ({
  user: one(user, {
    fields: [analyses.userId],
    references: [user.id],
  }),
}));

export const usageCountersRelations = relations(usageCounters, ({ one }) => ({
  user: one(user, {
    fields: [usageCounters.userId],
    references: [user.id],
  }),
}));
