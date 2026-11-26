-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "AdvertisementType" AS ENUM (
    'HOMEPAGE_MAIN_BANNER',
    'PROMOTIONAL_BANNER',
    'CATEGORY_BANNER',
    'SPONSORED_SECTION',
    'FEATURED_CAMPAIGN'
  );
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "AdvertisementPlacement" AS ENUM (
    'HOMEPAGE_TOP_CAROUSEL',
    'HOMEPAGE_PROMO_SECTION',
    'CATEGORY_PAGE',
    'MARKETPLACE_LISTING_SECTION',
    'SERVICES_SECTION'
  );
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "AdvertisementStatus" AS ENUM (
    'DRAFT',
    'PENDING',
    'APPROVED',
    'SCHEDULED',
    'ACTIVE',
    'PAUSED',
    'REJECTED',
    'EXPIRED'
  );
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "AdvertisementEventType" AS ENUM (
    'IMPRESSION',
    'CLICK'
  );
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- CreateTable
CREATE TABLE IF NOT EXISTS "advertisements" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "imageUrl" TEXT NOT NULL,
    "imageStorageKey" TEXT,
    "imageMimeType" TEXT,
    "imageSizeBytes" INTEGER,
    "type" "AdvertisementType" NOT NULL DEFAULT 'HOMEPAGE_MAIN_BANNER',
    "placement" "AdvertisementPlacement" NOT NULL DEFAULT 'HOMEPAGE_TOP_CAROUSEL',
    "targetCategory" TEXT,
    "destinationUrl" TEXT NOT NULL,
    "ctaText" TEXT NOT NULL DEFAULT 'Learn More',
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 10,
    "status" "AdvertisementStatus" NOT NULL DEFAULT 'DRAFT',
    "rejectionReason" TEXT,
    "createdById" TEXT NOT NULL,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "advertisements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "advertisement_analytics" (
    "id" TEXT NOT NULL,
    "advertisementId" TEXT NOT NULL,
    "eventType" "AdvertisementEventType" NOT NULL,
    "visitorKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "advertisement_analytics_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "advertisements_status_placement_startDate_endDate_idx"
  ON "advertisements"("status", "placement", "startDate", "endDate");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "advertisements_priority_idx"
  ON "advertisements"("priority");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "advertisements_createdById_idx"
  ON "advertisements"("createdById");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "advertisements_targetCategory_idx"
  ON "advertisements"("targetCategory");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "advertisement_analytics_advertisementId_eventType_createdAt_idx"
  ON "advertisement_analytics"("advertisementId", "eventType", "createdAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "advertisement_analytics_advertisementId_eventType_visitorKey_c_idx"
  ON "advertisement_analytics"("advertisementId", "eventType", "visitorKey", "createdAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "advertisement_analytics_createdAt_idx"
  ON "advertisement_analytics"("createdAt");

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "advertisements"
    ADD CONSTRAINT "advertisements_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "advertisements"
    ADD CONSTRAINT "advertisements_approvedById_fkey"
    FOREIGN KEY ("approvedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "advertisement_analytics"
    ADD CONSTRAINT "advertisement_analytics_advertisementId_fkey"
    FOREIGN KEY ("advertisementId") REFERENCES "advertisements"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;
