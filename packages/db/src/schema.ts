import {
  sqliteTable,
  integer,
  text,
  primaryKey,
  unique
} from 'drizzle-orm/sqlite-core';
import { relations } from 'drizzle-orm';

// ===== テーブル =====
export const titles = sqliteTable('titles', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  type: text('type', { enum: ['singles', 'tag'] }).notNull(),
  division: text('division', { enum: ['heavy', 'junior', 'open'] }).notNull(),
  establishedAt: text('established_at').notNull(),
  retiredAt: text('retired_at'),
  nameEn: text('name_en')
});

export const wrestlers = sqliteTable('wrestlers', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  nameKana: text('name_kana').notNull(),
  nickname: text('nickname'),
  birthDate: text('birth_date'),
  hometown: text('hometown'),
  height: integer('height'),
  weight: integer('weight'),
  bloodType: text('blood_type'),
  entranceTheme: text('entrance_theme'),
  signatureMoves: text('signature_moves'),
  debutDate: text('debut_date'),
  debutVenue: text('debut_venue'),
  debutOpponent: text('debut_opponent')
});

export const wrestlerLinks = sqliteTable('wrestler_links', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  wrestlerId: integer('wrestler_id')
    .notNull()
    .references(() => wrestlers.id),
  kind: text('kind', {
    enum: ['x', 'instagram', 'tiktok', 'youtube', 'other']
  }).notNull(),
  label: text('label'),
  url: text('url').notNull()
});

export const titleReigns = sqliteTable(
  'title_reigns',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    titleId: integer('title_id')
      .notNull()
      .references(() => titles.id),
    number: integer('number').notNull(),
    wonAt: text('won_at').notNull(),
    lostAt: text('lost_at'),
    endReason: text('end_reason', { enum: ['lost', 'vacated', 'stripped'] }),
    defenses: integer('defenses').notNull().default(0)
  },
  (t) => [unique().on(t.titleId, t.number)]
);

export const reignHolders = sqliteTable(
  'reign_holders',
  {
    reignId: integer('reign_id')
      .notNull()
      .references(() => titleReigns.id),
    wrestlerId: integer('wrestler_id')
      .notNull()
      .references(() => wrestlers.id)
  },
  (t) => [primaryKey({ columns: [t.reignId, t.wrestlerId] })]
);

// ===== リレーション定義 =====
export const titlesRelations = relations(titles, ({ many }) => ({
  reigns: many(titleReigns)
}));

export const titleReignsRelations = relations(titleReigns, ({ one, many }) => ({
  title: one(titles, {
    fields: [titleReigns.titleId],
    references: [titles.id]
  }),
  holders: many(reignHolders)
}));

export const reignHoldersRelations = relations(reignHolders, ({ one }) => ({
  reign: one(titleReigns, {
    fields: [reignHolders.reignId],
    references: [titleReigns.id]
  }),
  wrestler: one(wrestlers, {
    fields: [reignHolders.wrestlerId],
    references: [wrestlers.id]
  })
}));

export const wrestlersRelations = relations(wrestlers, ({ many }) => ({
  reigns: many(reignHolders),
  links: many(wrestlerLinks)
}));

export const wrestlerLinksRelations = relations(wrestlerLinks, ({ one }) => ({
  wrestler: one(wrestlers, {
    fields: [wrestlerLinks.wrestlerId],
    references: [wrestlers.id]
  })
}));
