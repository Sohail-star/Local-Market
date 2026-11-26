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
  maxAds?: number;
  className?: string;
}

export const SponsoredAdSlot: React.FC<SponsoredAdSlotProps> = ({
  placement,
  targetCategory,
  maxAds = 1,
  className = '',
}) => {
  const [ads, setAds] = useState<PublicAdvertisement[]>([]);
  const slotRef = useRef<HTMLDivElement | null>(null);
  const trackedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let mounted = true;
    fetchPublicAdvertisements({ placement, targetCategory }).then((list) => {
      if (!mounted) return;
      setAds(list.slice(0, maxAds));
    });
    return () => {
      mounted = false;
    };
  }, [placement, targetCategory, maxAds]);

  useEffect(() => {
    if (ads.length === 0) return;
    const el = slotRef.current;
    const logVisibleAds = () => {
      for (const ad of ads) {
        if (!trackedRef.current.has(ad.id)) {
          trackedRef.current.add(ad.id);
          void trackAdvertisementImpression(ad.id);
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
  }, [ads]);

  // Collapse cleanly if there are no active approved ads for this slot
  if (ads.length === 0) {
    return null;
  }

  return (
    <div ref={slotRef} className={`space-y-3 ${className}`}>
      {ads.map((ad) => {
        const isInternal = isInternalSafeRoute(ad.destinationUrl);
        const isExternal = !isInternal && isExternalSafeHttpUrl(ad.destinationUrl);
        const handleClick = () => {
          void trackAdvertisementClick(ad.id);
        };

        return (
          <aside
            key={ad.id}
            aria-label={`Sponsored advertisement: ${ad.title}`}
            className="bg-white rounded-2xl border border-[#EADBC2] overflow-hidden shadow-xs hover:shadow-md transition-shadow"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
              <div className="md:col-span-5 relative min-h-[150px] sm:min-h-[175px] bg-[#382619]">
                <img
                  src={ad.imageUrl}
                  alt={ad.title}
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
                <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-black/65 text-[#F7DC94] text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1">
                  <Megaphone className="w-3 h-3 text-[#F5B82E]" />
                  <span>Sponsored</span>
                </span>
              </div>

              <div className="md:col-span-7 p-4 sm:p-5 flex flex-col justify-between gap-3 bg-gradient-to-br from-white to-[#FFF9ED]">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#8A7158]">
                      Advertisement
                    </span>
                    {ad.targetCategory && (
                      <span className="text-[11px] font-semibold text-[#593B2A]">
                        {ad.targetCategory}
                      </span>
                    )}
                  </div>
                  <h3 className="font-display text-base sm:text-lg font-extrabold text-[#382619] leading-snug">
                    {ad.title}
                  </h3>
                  {ad.description && (
                    <p className="text-xs sm:text-sm text-[#6F5643] line-clamp-2 leading-relaxed">
                      {ad.description}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-end">
                  {isInternal ? (
                    <Link
                      to={ad.destinationUrl}
                      onClick={handleClick}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#593B2A] hover:bg-[#3B2518] text-white text-xs font-bold transition-colors"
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
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#593B2A] hover:bg-[#3B2518] text-white text-xs font-bold transition-colors"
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
