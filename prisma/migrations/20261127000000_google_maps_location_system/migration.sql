-- Additive migration for Google Maps Location Picker, Privacy Visibility & Service Coverage
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'LocationVisibility') THEN
    CREATE TYPE "LocationVisibility" AS ENUM ('CITY_ONLY', 'AREA_ONLY', 'APPROXIMATE', 'EXACT');
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ServiceCoverageMode') THEN
    CREATE TYPE "ServiceCoverageMode" AS ENUM ('AT_MY_LOCATION', 'CUSTOMER_LOCATION', 'BOTH');
  END IF;
END
$$;

ALTER TABLE "products"
  ADD COLUMN IF NOT EXISTS "formattedAddress" TEXT,
  ADD COLUMN IF NOT EXISTS "placeId" TEXT,
  ADD COLUMN IF NOT EXISTS "locationVisibility" "LocationVisibility" NOT NULL DEFAULT 'AREA_ONLY';

ALTER TABLE "services"
  ADD COLUMN IF NOT EXISTS "formattedAddress" TEXT,
  ADD COLUMN IF NOT EXISTS "placeId" TEXT,
  ADD COLUMN IF NOT EXISTS "locationVisibility" "LocationVisibility" NOT NULL DEFAULT 'AREA_ONLY',
  ADD COLUMN IF NOT EXISTS "coverageMode" "ServiceCoverageMode" NOT NULL DEFAULT 'CUSTOMER_LOCATION',
  ADD COLUMN IF NOT EXISTS "serviceRadiusKm" INTEGER DEFAULT 15;

CREATE INDEX IF NOT EXISTS "products_province_city_status_idx" ON "products"("province", "city", "status");
CREATE INDEX IF NOT EXISTS "products_latitude_longitude_idx" ON "products"("latitude", "longitude");

CREATE INDEX IF NOT EXISTS "services_province_city_status_idx" ON "services"("province", "city", "status");
CREATE INDEX IF NOT EXISTS "services_latitude_longitude_idx" ON "services"("latitude", "longitude");
