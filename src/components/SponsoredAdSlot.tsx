import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ExternalLink, Megaphone } from 'lucide-react';
import {
  AdvertisementPlacement,
  fetchPublicAdvertisements,
  isExternalSafeHttpUrl,
  isInternalSafeRoute,
  PublicAdvertisement,
  trackAdvertisementClick,
  trackAdvertisementImpression,
} from '../services/advertisementApi';

interface SponsoredAdSlotProps {
  placement: Exclude<AdvertisementPlacement, 'HOMEPAGE_TOP_CAROUSEL'>;
  targetCategory?: string;
  productCategory?: string;
  serviceCategory?: string;
  city?: string;
  province?: string;
  audience?: string;
  maxAds?: number;
  variant?: 'banner' | 'compact';
  className?: string;
}

export const SponsoredAdSlot: React.FC<SponsoredAdSlotProps> = ({
  placement,
  targetCategory,
  productCategory,
  serviceCategory,
  city,
  province,
  audience,
  maxAds = 1,
  variant = 'banner',
  className = '',
}) => {
  const [ads, setAds] = useState<PublicAdvertisement[]>([]);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const slotRef = useRef<HTMLDivElement | null>(null);
  const trackedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    fetchPublicAdvertisements(
      {
        placement,
        targetCategory,
        productCategory,
        serviceCategory,
        city,
        province,
        audience,
        limit: maxAds,
      },
      controller.signal
    ).then((list) => {
      if (!active || controller.signal.aborted) return;
      setAds(list.slice(0, maxAds));
      setFailedImages({});
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [placement, targetCategory, productCategory, serviceCategory, city, province, audience, maxAds]);

  useEffect(() => {
    if (ads.length === 0) return;
    const el = slotRef.current;
    const logVisibleAds = () => {
      for (const ad of ads) {
        const key = `${ad.id}:${placement}`;
        if (!trackedRef.current.has(key)) {
          trackedRef.current.add(key);
          void trackAdvertisementImpression(ad.id, placement);
        }
      }
    };

    if (!el || typeof IntersectionObserver === 'undefined') {
      logVisibleAds();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          logVisibleAds();
          observer.disconnect();
        }
      },
      { threshold: 0.3 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ads, placement]);

  // Collapse cleanly if there are no active approved ads for this slot
  if (ads.length === 0) {
    return null;
  }

  return (
    <div ref={slotRef} className={`space-y-3 ${className}`}>
      {ads.map((ad) => {
        const isInternal = isInternalSafeRoute(ad.destinationUrl);
        const isExternal = !isInternal && isExternalSafeHttpUrl(ad.destinationUrl);
        const imageBroken = Boolean(failedImages[ad.id]);
        const handleClick = () => {
          void trackAdvertisementClick(ad.id, placement);
        };

        const mediaHeightClass =
          variant === 'compact'
            ? 'md:col-span-4 min-h-[130px] sm:min-h-[145px]'
            : 'md:col-span-5 min-h-[155px] sm:min-h-[185px]';
        const bodySpanClass = variant === 'compact' ? 'md:col-span-8' : 'md:col-span-7';

        return (
          <aside
            key={ad.id}
            aria-label={`Sponsored advertisement: ${ad.title}`}
            className="bg-white rounded-2xl border border-[#EADBC2] overflow-hidden shadow-xs hover:shadow-md transition-shadow"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
              <div className={`${mediaHeightClass} relative bg-[#382619] overflow-hidden`}>
                {!imageBroken ? (
                  <picture className="block w-full h-full">
                    {ad.mobileImageUrl && (
                      <source media="(max-width: 767px)" srcSet={ad.mobileImageUrl} />
                    )}
                    <img
                      src={ad.imageUrl}
                      alt={ad.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={() => setFailedImages((prev) => ({ ...prev, [ad.id]: true }))}
                      className="w-full h-full object-cover"
                    />
                  </picture>
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#593B2A] to-[#3B2518] text-[#F7DC94] p-4 text-center">
                    <Megaphone className="w-7 h-7 text-[#F5B82E] mb-1.5" />
                    <span className="text-xs font-bold line-clamp-2">{ad.title}</span>
                  </div>
                )}
                <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-black/65 text-[#F7DC94] text-[10px] font-bold tracking-wide inline-flex items-center gap-1">
                  <Megaphone className="w-3 h-3 text-[#F5B82E]" />
                  <span>Sponsored</span>
                </span>
              </div>

              <div
                className={`${bodySpanClass} p-4 sm:p-5 flex flex-col justify-between gap-3 bg-gradient-to-br from-white to-[#FFF9ED]`}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-[#8A7158]">
                    <span>Advertisement</span>
                    {ad.advertiserName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#593B2A]">{ad.advertiserName}</span>
                      </>
                    )}
                    {ad.targetCategory && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#9A5D0A]">{ad.targetCategory}</span>
                      </>
                    )}
                  </div>
                  <h3 className="font-display text-base sm:text-lg font-extrabold text-[#382619] leading-snug text-balance">
                    {ad.title}
                  </h3>
                  {(ad.description || ad.fullDescription) && (
                    <p className="text-xs sm:text-sm text-[#6F5643] line-clamp-2 leading-relaxed">
                      {ad.description || ad.fullDescription}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-end">
                  {isInternal ? (
                    <Link
                      to={ad.destinationUrl}
                      onClick={handleClick}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#593B2A] hover:bg-[#3B2518] text-white text-xs font-bold transition-colors whitespace-nowrap"
                    >
                      <span>{ad.ctaText || 'Explore Now'}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#F5B82E]" />
                    </Link>
                  ) : isExternal ? (
                    <a
                      href={ad.destinationUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={handleClick}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#593B2A] hover:bg-[#3B2518] text-white text-xs font-bold transition-colors whitespace-nowrap"
                    >
                      <span>{ad.ctaText || 'Learn More'}</span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#F5B82E]" />
                    </a>
                  ) : null}
                </div>
              </div>
            </div>
          </aside>
        );
      })}
    </div>
  );
};
