import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Megaphone,
  ShieldCheck,
  Store,
  Wrench,
} from 'lucide-react';
import {
  fetchPublicAdvertisements,
  isExternalSafeHttpUrl,
  isInternalSafeRoute,
  PublicAdvertisement,
  trackAdvertisementClick,
  trackAdvertisementImpression,
} from '../services/advertisementApi';

interface AdCarouselProps {
  city?: string;
  province?: string;
  audience?: string;
  onOpenSellerModal?: () => void;
  onOpenProviderModal?: () => void;
}

export const AdCarousel: React.FC<AdCarouselProps> = ({
  city,
  province,
  audience,
  onOpenSellerModal,
  onOpenProviderModal,
}) => {
  const [ads, setAds] = useState<PublicAdvertisement[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const containerRef = useRef<HTMLElement | null>(null);
  const trackedImpressionsRef = useRef<Set<string>>(new Set());
  const hasLoadedOnceRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    if (!hasLoadedOnceRef.current) {
      setLoading(true);
    }
    fetchPublicAdvertisements(
      {
        placement: 'HOMEPAGE_TOP_CAROUSEL',
        city,
        province,
        audience,
        limit: 6,
      },
      controller.signal
    )
      .then((list) => {
        if (!active || controller.signal.aborted) return;
        hasLoadedOnceRef.current = true;
        setAds(list);
        setActiveIndex(0);
        setFailedImages({});
      })
      .finally(() => {
        if (active && !controller.signal.aborted) {
          hasLoadedOnceRef.current = true;
          setLoading(false);
        }
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [city, province, audience]);

  // Track visibility via IntersectionObserver before logging impressions
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setInView(true);
        }
      },
      { threshold: 0.35 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ads.length]);

  // Log deduplicated impression for the visible active ad
  useEffect(() => {
    if (!inView || ads.length === 0) return;
    const current = ads[activeIndex];
    if (!current) return;
    if (trackedImpressionsRef.current.has(current.id)) return;
    trackedImpressionsRef.current.add(current.id);
    void trackAdvertisementImpression(current.id, 'HOMEPAGE_TOP_CAROUSEL');
  }, [inView, ads, activeIndex]);

  // Auto-advance carousel smoothly when >1 ads and not hovered/paused
  useEffect(() => {
    if (ads.length <= 1 || paused) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % ads.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [ads.length, paused]);

  const handlePrev = useCallback(() => {
    setActiveIndex((prev) => (prev - 1 + ads.length) % ads.length);
  }, [ads.length]);

  const handleNext = useCallback(() => {
    setActiveIndex((prev) => (prev + 1) % ads.length);
  }, [ads.length]);

  if (loading) {
    return (
      <section
        aria-label="Promotional highlights loading"
        className="rounded-2xl border border-[#EADBC2] bg-white h-40 sm:h-48 animate-pulse"
      />
    );
  }

  // Clean, non-intrusive default LocalMarket highlight banner when 0 active ads exist
  if (ads.length === 0) {
    return (
      <section
        aria-label="LocalMarket Pakistan marketplace highlight"
        className="relative overflow-hidden rounded-2xl border border-[#EADBC2] bg-gradient-to-r from-[#593B2A] via-[#6B4732] to-[#3E281B] text-white shadow-sm"
      >
        <div
          className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-[#F5B82E]/15 blur-2xl pointer-events-none"
          aria-hidden="true"
        />
        <div className="relative px-5 py-5 sm:px-7 sm:py-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#F5B82E]">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>LocalMarket Pakistan</span>
            </div>
            <h2 className="font-display text-lg sm:text-2xl font-extrabold leading-tight text-white">
              Buy, Sell &amp; Hire Trusted Local Experts in Your City
            </h2>
            <p className="text-xs sm:text-sm text-[#F4E6CE] leading-relaxed">
              Post your products, vehicles, or property listings for free, or connect directly with
              neighborhood mechanics, electricians, plumbers, and tech specialists.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenSellerModal}
              className="px-4 py-2.5 rounded-xl bg-[#F5B82E] hover:bg-[#E5A71D] text-[#382619] text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs whitespace-nowrap"
            >
              <Store className="w-4 h-4" />
              <span>Post an Ad</span>
            </button>
            <button
              type="button"
              onClick={onOpenProviderModal}
              className="px-4 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/25 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Wrench className="w-4 h-4 text-[#F5B82E]" />
              <span>List Your Service</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  const activeAd = ads[activeIndex] ?? ads[0];
  const isInternal = isInternalSafeRoute(activeAd.destinationUrl);
  const isExternal = !isInternal && isExternalSafeHttpUrl(activeAd.destinationUrl);
  const imageBroken = Boolean(failedImages[activeAd.id]);

  const handleAdClick = () => {
    void trackAdvertisementClick(activeAd.id, 'HOMEPAGE_TOP_CAROUSEL');
  };

  return (
    <section
      ref={containerRef}
      aria-label="Promotional banner carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="relative rounded-2xl overflow-hidden border border-[#EADBC2] bg-[#2D1D13] shadow-sm group"
    >
      {/* Responsive Banner Aspect Container */}
      <div className="relative w-full min-h-[210px] sm:min-h-[250px] lg:min-h-[280px] flex items-end">
        {!imageBroken ? (
          <picture className="absolute inset-0 w-full h-full">
            {activeAd.mobileImageUrl && (
              <source media="(max-width: 767px)" srcSet={activeAd.mobileImageUrl} />
            )}
            <img
              src={activeAd.imageUrl}
              alt={activeAd.title}
              referrerPolicy="no-referrer"
              onError={() => setFailedImages((prev) => ({ ...prev, [activeAd.id]: true }))}
              className="w-full h-full object-cover object-center transition-opacity duration-300 motion-reduce:transition-none"
              loading="eager"
            />
          </picture>
        ) : (
          <div
            className="absolute inset-0 bg-gradient-to-br from-[#593B2A] via-[#6B4732] to-[#2F1D12]"
            aria-hidden="true"
          />
        )}

        {/* Measured Contrast Scrim */}
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#20130B]/92 via-[#2F1D12]/72 to-[#20130B]/25"
          aria-hidden="true"
        />

        {/* Top-left Sponsored Disclosure */}
        <div className="absolute top-3 left-4 sm:left-6 z-10 flex items-center gap-2 text-[11px] font-bold text-[#F7DC94]">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-black/60 border border-white/15">
            <Megaphone className="w-3 h-3 text-[#F5B82E]" />
            <span>Sponsored</span>
          </span>
          {activeAd.advertiserName && (
            <span className="text-[#F5E9D4]/90 drop-shadow-xs">
              by {activeAd.advertiserName}
            </span>
          )}
        </div>

        {/* Slide Content */}
        <div className="relative z-10 w-full px-5 py-6 sm:px-8 sm:py-8 lg:px-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="max-w-xl space-y-2 pt-6 sm:pt-2">
            <h2 className="font-display text-xl sm:text-2xl lg:text-3xl font-extrabold text-white leading-tight text-balance drop-shadow-xs">
              {activeAd.title}
            </h2>
            {activeAd.description && (
              <p className="text-xs sm:text-sm text-[#F5E9D4] line-clamp-2 leading-relaxed">
                {activeAd.description}
              </p>
            )}
          </div>

          <div className="shrink-0">
            {isInternal ? (
              <Link
                to={activeAd.destinationUrl}
                onClick={handleAdClick}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F5B82E] hover:bg-[#E5A71D] text-[#382619] text-xs sm:text-sm font-extrabold shadow-md transition-colors whitespace-nowrap"
              >
                <span>{activeAd.ctaText || 'Explore Now'}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : isExternal ? (
              <a
                href={activeAd.destinationUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleAdClick}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F5B82E] hover:bg-[#E5A71D] text-[#382619] text-xs sm:text-sm font-extrabold shadow-md transition-colors whitespace-nowrap"
              >
                <span>{activeAd.ctaText || 'Learn More'}</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            ) : null}
          </div>
        </div>

        {/* Carousel Arrows */}
        {ads.length > 1 && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous promotional banner"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/45 hover:bg-black/70 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next promotional banner"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/45 hover:bg-black/70 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}
      </div>

      {/* Pagination Dots */}
      {ads.length > 1 && (
        <div
          className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5"
          role="tablist"
          aria-label="Banner slides"
        >
          {ads.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={idx === activeIndex}
              aria-label={`View banner ${idx + 1}: ${item.title}`}
              onClick={() => setActiveIndex(idx)}
              className={`h-2 rounded-full transition-all cursor-pointer ${
                idx === activeIndex
                  ? 'w-6 bg-[#F5B82E]'
                  : 'w-2 bg-white/50 hover:bg-white/80'
              }`}
            />
          ))}
        </div>
      )}
    </section>
  );
};
