import {
  sqliteTable,
  integer,
  text,
  primaryKey
} from 'drizzle-orm/sqlite-core';
import { relations } from 'drizzle-orm';

export const titles = sqliteTable('titles', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  type: text('type', { enum: ['singles', 'tag'] }).notNull(),
  division: text('division', { enum: ['heavy', 'junior'] }).notNull(),
  establishedAt: text('established_at').notNull(),
  retiredAt: text('retired_at'),
  nameEn: text('name_en')
});

// export const wrestlers = sqliteTable('wrestlers', {});

// export const wrestlerLinks = sqliteTable('wrestler_links', {});

// export const titleReigns = sqliteTable('title_reigns', {});

// export const reignHolders = sqliteTable('reign_holders', {});
