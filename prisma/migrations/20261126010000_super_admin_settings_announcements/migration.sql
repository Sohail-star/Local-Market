-- Non-destructive additive migration for Super Admin Platform Settings & Announcements
-- Preserves all existing tables, rows, users, categories, locations, and SUPER_ADMIN accounts.

CREATE TABLE IF NOT EXISTS "platform_settings" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'GENERAL',
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "platform_settings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "platform_settings_key_key" ON "platform_settings"("key");
CREATE INDEX IF NOT EXISTS "platform_settings_category_idx" ON "platform_settings"("category");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'platform_settings_updatedById_fkey'
    ) THEN
        ALTER TABLE "platform_settings"
            ADD CONSTRAINT "platform_settings_updatedById_fkey"
            FOREIGN KEY ("updatedById") REFERENCES "users"("id")
            ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS "platform_announcements" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "audience" TEXT NOT NULL DEFAULT 'ALL',
    "targetUserId" TEXT,
    "category" TEXT NOT NULL DEFAULT 'GENERAL',
    "deliveredCount" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_announcements_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "platform_announcements_audience_createdAt_idx" ON "platform_announcements"("audience", "createdAt");
CREATE INDEX IF NOT EXISTS "platform_announcements_createdById_createdAt_idx" ON "platform_announcements"("createdById", "createdAt");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'platform_announcements_createdById_fkey'
    ) THEN
        ALTER TABLE "platform_announcements"
            ADD CONSTRAINT "platform_announcements_createdById_fkey"
            FOREIGN KEY ("createdById") REFERENCES "users"("id")
            ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END $$;
