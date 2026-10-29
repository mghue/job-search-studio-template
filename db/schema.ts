import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const careerRevisions = sqliteTable("career_revisions", {
  revision: integer("revision").primaryKey(),
  data: text("data").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const applicationDocuments = sqliteTable("application_documents", {
  draftId: text("draft_id").primaryKey(),
  revision: integer("revision").notNull(),
  jobDescription: text("job_description").notNull().default(""),
  resume: text("resume").notNull().default(""),
  letter: text("letter").notNull().default(""),
  updatedAt: text("updated_at").notNull(),
});

export const applicationDocumentVersions = sqliteTable("application_document_versions", {
  draftId: text("draft_id").notNull(),
  revision: integer("revision").notNull(),
  name: text("name").notNull(),
  jobDescription: text("job_description").notNull().default(""),
  resume: text("resume").notNull().default(""),
  letter: text("letter").notNull().default(""),
  updatedAt: text("updated_at").notNull(),
}, (table) => [uniqueIndex("application_document_versions_draft_revision_unique").on(table.draftId, table.revision)]);

export const searchProfiles = sqliteTable("search_profiles", {
  id: integer("id").primaryKey(),
  name: text("name").notNull(),
  headline: text("headline").notNull(),
  locations: text("locations").notNull(),
  targetRoles: text("target_roles").notNull(),
  strengths: text("strengths").notNull(),
  linkedin: text("linkedin").notNull(),
  notes: text("notes").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const leads = sqliteTable("leads", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  company: text("company").notNull(),
  location: text("location").notNull(),
  url: text("url").notNull(),
  source: text("source").notNull(),
  stage: text("stage").notNull(),
  priority: text("priority").notNull(),
  payRange: text("pay_range").notNull().default(""),
  fit: text("fit").notNull(),
  notes: text("notes").notNull(),
  foundAt: text("found_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, (table) => [uniqueIndex("leads_url_unique").on(table.url)]);

export const scoutReports = sqliteTable("scout_reports", {
  id: text("id").primaryKey(),
  createdAt: text("created_at").notNull(),
  summary: text("summary").notNull(),
  details: text("details").notNull(),
  foundCount: integer("found_count").notNull(),
});

export const botStatus = sqliteTable("bot_status", {
  id: integer("id").primaryKey(),
  state: text("state").notNull(),
  action: text("action").notNull(),
  nextSearchAt: text("next_search_at"),
  nextWeeklyAt: text("next_weekly_at"),
  lastRunAt: text("last_run_at"),
  lastResult: text("last_result"),
  updatedAt: text("updated_at").notNull(),
});
