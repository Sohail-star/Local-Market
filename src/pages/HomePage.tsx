import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Building2, Car, MapPin, ShoppingBag, Wrench } from 'lucide-react';
import { AdCarousel } from '../components/AdCarousel';
import { CategoryQuickStrip } from '../components/CategoryQuickStrip';
import { FeaturedProducts } from '../components/FeaturedProducts';
import { HeroBanner } from '../components/HeroBanner';
import { BuyerLocationBar } from '../components/maps/BuyerLocationBar';
import { PopularServices } from '../components/PopularServices';
import { ProductCard } from '../components/ProductCard';
import { PromoBanners } from '../components/PromoBanners';
import { SidebarTrustPanel } from '../components/SidebarTrustPanel';
import { SponsoredAdSlot } from '../components/SponsoredAdSlot';
import { TrustStatsBar } from '../components/TrustStatsBar';
import { getProvinceForCity } from '../data/locations';
import { deriveVisitorAudiences } from '../services/advertisementApi';
import {
  BuyerPreferredLocation,
  CategoryFilterId,
  CityName,
  Product,
  ServiceItem,
  UserAccount,
} from '../types/marketplace';
import { getCityCenterCoords, haversineKm } from '../utils/locationUtils';

interface HomePageProps {
  products: Product[];
  loadingProducts?: boolean;
  onRefreshProducts?: () => Promise<void> | void;
  services: ServiceItem[];
  loadingServices?: boolean;
  selectedCity: CityName;
  onSelectCity: (city: CityName) => void;
  selectedArea: string;
  onSelectArea: (area: string) => void;
  searchQuery: string;
  onSearchQueryChange: (val: string) => void;
  favoriteIds: string[];
  favoriteServiceIds: string[];
  onToggleFavorite: (id: string) => void;
  onToggleFavoriteService: (id: string) => void;
  onAddToCart: (product: Product) => void;
  onContactService: (service: ServiceItem) => void;
  onOpenSellerModal: () => void;
  onOpenProviderModal: () => void;
  onOpenContactSupport: () => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  user?: UserAccount | null;
  buyerLocation?: BuyerPreferredLocation | null;
  onChangeBuyerLocation?: (loc: BuyerPreferredLocation | null) => void;
}

type HomeVerticalTab = 'all' | 'buy-sell' | 'vehicles' | 'property' | 'services';

export const HomePage: React.FC<HomePageProps> = ({
  products,
  loadingProducts = false,
  onRefreshProducts,
  services,
  loadingServices = false,
  selectedCity,
  onSelectCity,
  selectedArea,
  onSelectArea,
  searchQuery,
  onSearchQueryChange,
  favoriteIds,
  favoriteServiceIds,
  onToggleFavorite,
  onToggleFavoriteService,
  onAddToCart,
  onContactService,
  onOpenSellerModal,
  onOpenProviderModal,
  onOpenContactSupport,
  searchInputRef,
  user,
  buyerLocation = null,
  onChangeBuyerLocation,
}) => {
  const navigate = useNavigate();
  const [activeCategory, setActiveCategory] = useState<CategoryFilterId>('all');
  const [activeVertical, setActiveVertical] = useState<HomeVerticalTab>('all');
  const [showAllProducts, setShowAllProducts] = useState(false);
  const [showAllServices, setShowAllServices] = useState(false);
  const contentAnchorRef = useRef<HTMLDivElement | null>(null);
  const visitorProvince = getProvinceForCity(selectedCity);
  const visitorAudience = deriveVisitorAudiences(user);

  useEffect(() => {
    void onRefreshProducts?.();
  }, [onRefreshProducts]);

  const handleBuyerLocationUpdate = (loc: BuyerPreferredLocation | null) => {
    onChangeBuyerLocation?.(loc);
    if (loc) {
      onSelectCity('All Cities');
      onSelectArea('All Areas');
    }
  };

  const withinBuyerRadius = (item: { distanceKm?: number | null; city: string }) => {
    if (!buyerLocation || typeof buyerLocation.radiusKm !== 'number' || buyerLocation.radiusKm <= 0) {
      return true;
    }
    if (typeof item.distanceKm === 'number') {
      return item.distanceKm <= buyerLocation.radiusKm;
    }
    const cityCenter = getCityCenterCoords(item.city);
    const approxDist = haversineKm(
      buyerLocation.latitude,
      buyerLocation.longitude,
      cityCenter.lat,
      cityCenter.lng
    );
    return item.city === buyerLocation.city || approxDist <= buyerLocation.radiusKm;
  };

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const isServiceOnly =
      activeVertical === 'services' ||
      (activeCategory !== 'all' && activeCategory !== 'products');
    if (isServiceOnly) return [];

    const matched = products.filter((item) => {
      const cityMatch = selectedCity === 'All Cities' || item.city === selectedCity;
      const areaMatch = selectedArea === 'All Areas' || item.area === selectedArea;
      const verticalMatch =
        activeVertical === 'all' ||
        activeVertical === 'buy-sell' ||
        (activeVertical === 'vehicles' && item.category.toLowerCase() === 'vehicles') ||
        (activeVertical === 'property' && item.category.toLowerCase() === 'property');
      const queryMatch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.sellerName.toLowerCase().includes(q) ||
        item.area.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q);
      return cityMatch && areaMatch && verticalMatch && queryMatch && withinBuyerRadius(item);
    });

    if (buyerLocation) {
      return [...matched].sort((a, b) => {
        const da = typeof a.distanceKm === 'number' ? a.distanceKm : Number.POSITIVE_INFINITY;
        const db = typeof b.distanceKm === 'number' ? b.distanceKm : Number.POSITIVE_INFINITY;
        return da - db;
      });
    }
    return matched;
  }, [products, selectedCity, selectedArea, searchQuery, activeCategory, activeVertical, buyerLocation]);

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (
      activeCategory === 'products' ||
      activeVertical === 'buy-sell' ||
      activeVertical === 'vehicles' ||
      activeVertical === 'property'
    ) {
      return [];
    }

    const matched = services.filter((srv) => {
      const cityMatch = selectedCity === 'All Cities' || srv.city === selectedCity;
      const areaMatch = selectedArea === 'All Areas' || srv.area === selectedArea;
      const catMatch =
        activeCategory === 'all' || srv.categoryKey === activeCategory;
      const queryMatch =
        !q ||
        srv.title.toLowerCase().includes(q) ||
        srv.categoryName.toLowerCase().includes(q) ||
        srv.providerName.toLowerCase().includes(q) ||
        srv.area.toLowerCase().includes(q) ||
        srv.description.toLowerCase().includes(q);
      return cityMatch && areaMatch && catMatch && queryMatch && withinBuyerRadius(srv);
    });

    if (buyerLocation) {
      return [...matched].sort((a, b) => {
        const da = typeof a.distanceKm === 'number' ? a.distanceKm : Number.POSITIVE_INFINITY;
        const db = typeof b.distanceKm === 'number' ? b.distanceKm : Number.POSITIVE_INFINITY;
        return da - db;
      });
    }
    return matched;
  }, [services, selectedCity, selectedArea, searchQuery, activeCategory, activeVertical, buyerLocation]);

  const featuredVehicles = useMemo(
    () =>
      products
        .filter((p) => p.category.toLowerCase() === 'vehicles')
        .slice(0, 4),
    [products]
  );

  const propertyListings = useMemo(
    () =>
      products
        .filter((p) => p.category.toLowerCase() === 'property')
        .slice(0, 4),
    [products]
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    activeCategory !== 'all' ||
    activeVertical !== 'all' ||
    selectedCity !== 'Peshawar' ||
    selectedArea !== 'All Areas';

  const handleResetFilters = () => {
    onSearchQueryChange('');
    setActiveCategory('all');
    setActiveVertical('all');
    onSelectCity('All Cities');
    onSelectArea('All Areas');
    setShowAllProducts(false);
    setShowAllServices(false);
  };

  const handleSelectCategory = (cat: CategoryFilterId) => {
    setActiveCategory(cat);
    if (cat === 'products') {
      setActiveVertical('buy-sell');
      setShowAllProducts(true);
    } else if (cat !== 'all') {
      setActiveVertical('services');
      setShowAllServices(true);
    }
    contentAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSubmitSearch = (e?: React.FormEvent) => {
    e?.preventDefault();
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (selectedCity !== 'All Cities') params.set('city', selectedCity);
    if (selectedArea !== 'All Areas') params.set('area', selectedArea);
    navigate(`/search?${params.toString()}`);
  };

  const handleSelectPopularTag = (tag: string) => {
    onSearchQueryChange(tag);
    onSelectCity('All Cities');
    onSelectArea('All Areas');
    setActiveCategory('all');
    setActiveVertical('all');
    setShowAllProducts(true);
    setShowAllServices(true);
    contentAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      <HeroBanner
        searchQuery={searchQuery}
        onSearchQueryChange={onSearchQueryChange}
        selectedCity={selectedCity}
        onSelectCity={onSelectCity}
        selectedArea={selectedArea}
        onSelectArea={onSelectArea}
        onSubmitSearch={handleSubmitSearch}
        onSelectPopularTag={handleSelectPopularTag}
        searchInputRef={searchInputRef}
      />

      {/* Dynamic Database-Driven Promotional Banner Carousel directly below Search */}
      <AdCarousel
        city={selectedCity}
        province={visitorProvince}
        audience={visitorAudience}
        onOpenSellerModal={onOpenSellerModal}
        onOpenProviderModal={onOpenProviderModal}
      />

      {/* Expanded Categorized Icon Grid (Marketplace · Home Services · Tech Services) */}
      <CategoryQuickStrip
        activeCategory={activeCategory}
        onSelectCategory={handleSelectCategory}
        onOpenSellerModal={onOpenSellerModal}
        onOpenProviderModal={onOpenProviderModal}
      />

      {/* Quick Marketplace Feed Filter Bar */}
      <section
        aria-label="Filter homepage marketplace listings"
        className="bg-white rounded-2xl border border-[#EADBC2] px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {(
            [
              { id: 'all', label: 'All Nearby', icon: MapPin },
              { id: 'buy-sell', label: 'Buy & Sell', icon: ShoppingBag },
              { id: 'vehicles', label: 'Vehicles', icon: Car },
              { id: 'property', label: 'Property', icon: Building2 },
              { id: 'services', label: 'Services', icon: Wrench },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const selected = activeVertical === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveVertical(tab.id);
                  setActiveCategory('all');
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                  selected
                    ? 'bg-[#593B2A] text-white'
                    : 'bg-[#FFF9ED] text-[#593B2A] hover:bg-[#FFF1D6]'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${selected ? 'text-[#F5B82E]' : 'text-[#C98A09]'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <p className="text-xs font-semibold text-[#6F5643] tabular-nums">
          {buyerLocation
            ? `Near ${buyerLocation.label}${buyerLocation.radiusKm ? ` (${buyerLocation.radiusKm} km)` : ''}`
            : `Showing ${selectedCity === 'All Cities' ? 'All Pakistan' : selectedCity}${selectedArea !== 'All Areas' ? ` · ${selectedArea}` : ''}`}
        </p>
      </section>

      {onChangeBuyerLocation && (
        <BuyerLocationBar
          buyerLocation={buyerLocation}
          onChangeBuyerLocation={handleBuyerLocationUpdate}
          compact={true}
        />
      )}

      <div
        ref={contentAnchorRef}
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch scroll-mt-24"
      >
        <div className="lg:col-span-9 space-y-5">
          {activeVertical !== 'services' &&
            (activeCategory === 'all' || activeCategory === 'products') && (
              <FeaturedProducts
                products={filteredProducts}
                totalCount={filteredProducts.length}
                totalDatabaseProductsCount={products.length}
                loading={loadingProducts}
                showAll={showAllProducts}
                onToggleShowAll={() => setShowAllProducts((s) => !s)}
                favoriteIds={favoriteIds}
                onToggleFavorite={onToggleFavorite}
                onAddToCart={onAddToCart}
                hasActiveFilters={hasActiveFilters}
                onResetFilters={handleResetFilters}
                onOpenSellerModal={onOpenSellerModal}
              />
            )}

          {/* Homepage Promotional Section Sponsored Placement */}
          <SponsoredAdSlot
            placement="HOMEPAGE_PROMO_SECTION"
            city={selectedCity}
            province={visitorProvince}
            audience={visitorAudience}
            maxAds={1}
          />

          {/* Featured Vehicles Spotlight (Real DB listings only) */}
          {activeVertical === 'all' && featuredVehicles.length > 0 && (
            <section className="bg-white rounded-2xl border border-[#EADBC2] p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Car className="w-5 h-5 text-[#593B2A]" />
                  <h2 className="font-display text-lg font-extrabold text-[#382619]">
                    Featured Vehicles
                  </h2>
                </div>
                <Link
                  to="/categories/vehicles"
                  className="text-xs font-bold text-[#593B2A] hover:text-[#9A5D0A] inline-flex items-center gap-1"
                >
                  <span>View All Vehicles</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {featuredVehicles.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    isFavorite={favoriteIds.includes(product.id)}
                    onToggleFavorite={onToggleFavorite}
                    onAddToCart={onAddToCart}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Property Listings Spotlight (Real DB listings only) */}
          {activeVertical === 'all' && propertyListings.length > 0 && (
            <section className="bg-white rounded-2xl border border-[#EADBC2] p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-[#593B2A]" />
                  <h2 className="font-display text-lg font-extrabold text-[#382619]">
                    Property Listings
                  </h2>
                </div>
                <Link
                  to="/categories/property"
                  className="text-xs font-bold text-[#593B2A] hover:text-[#9A5D0A] inline-flex items-center gap-1"
                >
                  <span>View All Property</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {propertyListings.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    isFavorite={favoriteIds.includes(product.id)}
                    onToggleFavorite={onToggleFavorite}
                    onAddToCart={onAddToCart}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Sponsored Advertisement Between Product & Service Sections */}
          <SponsoredAdSlot
            placement="HOMEPAGE_BETWEEN_PRODUCTS"
            city={selectedCity}
            province={visitorProvince}
            audience={visitorAudience}
            variant="compact"
            maxAds={1}
          />

          {activeCategory !== 'products' &&
            activeVertical !== 'buy-sell' &&
            activeVertical !== 'vehicles' &&
            activeVertical !== 'property' && (
              <PopularServices
                services={filteredServices}
                totalCount={filteredServices.length}
                totalDatabaseServicesCount={services.length}
                loading={loadingServices}
                showAll={showAllServices}
                onToggleShowAll={() => setShowAllServices((s) => !s)}
                favoriteServiceIds={favoriteServiceIds}
                onToggleFavoriteService={onToggleFavoriteService}
                onContactService={onContactService}
                onResetFilters={handleResetFilters}
                onOpenProviderModal={onOpenProviderModal}
              />
            )}
        </div>

        <div className="lg:col-span-3">
          <SidebarTrustPanel onOpenContact={onOpenContactSupport} />
        </div>
      </div>

      {/* Seller & Service Provider Promotional Sections */}
      <PromoBanners
        onOpenSellerModal={onOpenSellerModal}
        onOpenProviderModal={onOpenProviderModal}
      />

      {/* Marketplace Trust & Highlights Section */}
      <TrustStatsBar dynamicListingCount={products.length + services.length} />
    </>
  );
};
