-- Non-destructive upgrade for LocalMarket Advertisement Management Platform
-- Preserves all existing tables, enum values, records, and constraints.

-- 1. Extend AdvertisementType enum safely
ALTER TYPE "AdvertisementType" ADD VALUE IF NOT EXISTS 'GENERAL_ADVERTISEMENT';
ALTER TYPE "AdvertisementType" ADD VALUE IF NOT EXISTS 'PRODUCT_PROMOTION';
ALTER TYPE "AdvertisementType" ADD VALUE IF NOT EXISTS 'SERVICE_PROMOTION';
ALTER TYPE "AdvertisementType" ADD VALUE IF NOT EXISTS 'BUSINESS_PROMOTION';
ALTER TYPE "AdvertisementType" ADD VALUE IF NOT EXISTS 'SPONSORED_CATEGORY';
ALTER TYPE "AdvertisementType" ADD VALUE IF NOT EXISTS 'SPECIAL_CAMPAIGN';

-- 2. Extend AdvertisementPlacement enum safely
ALTER TYPE "AdvertisementPlacement" ADD VALUE IF NOT EXISTS 'HOMEPAGE_BETWEEN_PRODUCTS';
ALTER TYPE "AdvertisementPlacement" ADD VALUE IF NOT EXISTS 'SEARCH_RESULTS_PAGE';
ALTER TYPE "AdvertisementPlacement" ADD VALUE IF NOT EXISTS 'PRODUCT_DETAILS_PAGE';
ALTER TYPE "AdvertisementPlacement" ADD VALUE IF NOT EXISTS 'SERVICE_DETAILS_PAGE';

-- 3. Extend AdvertisementStatus enum safely
ALTER TYPE "AdvertisementStatus" ADD VALUE IF NOT EXISTS 'ARCHIVED';

-- 4. Add rich campaign, targeting, mobile banner, and lifecycle columns to advertisements
ALTER TABLE "advertisements"
  ADD COLUMN IF NOT EXISTS "fullDescription" TEXT,
  ADD COLUMN IF NOT EXISTS "advertiserName" TEXT,
  ADD COLUMN IF NOT EXISTS "advertiserContact" TEXT,
  ADD COLUMN IF NOT EXISTS "mobileImageUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "mobileImageStorageKey" TEXT,
  ADD COLUMN IF NOT EXISTS "placements" "AdvertisementPlacement"[] NOT NULL DEFAULT ARRAY[]::"AdvertisementPlacement"[],
  ADD COLUMN IF NOT EXISTS "targetAudiences" TEXT[] NOT NULL DEFAULT ARRAY['ALL_VISITORS']::TEXT[],
  ADD COLUMN IF NOT EXISTS "targetCities" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "targetProvinces" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "targetProductCategories" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "targetServiceCategories" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "sortOrder" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3);

-- Backfill placements array from legacy single placement for any pre-existing advertisements
UPDATE "advertisements"
SET "placements" = ARRAY["placement"]
WHERE COALESCE(array_length("placements", 1), 0) = 0;

-- 5. Add placement dimension to advertisement_analytics for per-placement performance reporting
ALTER TABLE "advertisement_analytics"
  ADD COLUMN IF NOT EXISTS "placement" "AdvertisementPlacement";

-- 6. Add performance indexes
CREATE INDEX IF NOT EXISTS "advertisements_status_startDate_endDate_idx"
  ON "advertisements"("status", "startDate", "endDate");

CREATE INDEX IF NOT EXISTS "advertisements_priority_sortOrder_idx"
  ON "advertisements"("priority", "sortOrder");

CREATE INDEX IF NOT EXISTS "advertisement_analytics_placement_eventType_createdAt_idx"
  ON "advertisement_analytics"("placement", "eventType", "createdAt");
