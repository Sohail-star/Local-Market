import React from 'react';
import { ArrowRight, PlusCircle, Wrench } from 'lucide-react';
import { ServiceItem } from '../types/marketplace';
import { ServiceCard } from './ServiceCard';

interface PopularServicesProps {
  services: ServiceItem[];
  totalCount: number;
  totalDatabaseServicesCount?: number;
  loading?: boolean;
  showAll: boolean;
  onToggleShowAll: () => void;
  favoriteServiceIds?: string[];
  onToggleFavoriteService?: (id: string) => void;
  onContactService: (service: ServiceItem) => void;
  onResetFilters: () => void;
  onOpenProviderModal?: () => void;
}

export const PopularServices: React.FC<PopularServicesProps> = ({
  services,
  totalCount,
  totalDatabaseServicesCount,
  loading = false,
  showAll,
  onToggleShowAll,
  favoriteServiceIds = [],
  onToggleFavoriteService,
  onContactService,
  onResetFilters,
  onOpenProviderModal,
}) => {
  const displayedServices = showAll ? services : services.slice(0, 6);
  const databaseHasNoServices =
    typeof totalDatabaseServicesCount === 'number'
      ? totalDatabaseServicesCount === 0
      : services.length === 0;

  return (
    <section
      id="popular-services"
      className="bg-white rounded-2xl border border-[#EADBC2] p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-[#FFF4D6] flex items-center justify-center">
            <Wrench className="w-4 h-4 text-[#593B2A]" />
          </div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#382619]">
            Popular Services
          </h2>
          <span className="text-xs font-medium text-[#6F5643] tabular-nums">
            ({services.length} {services.length === 1 ? 'provider' : 'providers'})
          </span>
        </div>

        {totalCount > 6 && (
          <button
            type="button"
            onClick={onToggleShowAll}
            className="text-sm font-semibold text-[#382619] hover:text-[#B57506] flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{showAll ? 'Show Less' : 'View All'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {loading && databaseHasNoServices ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {[0, 1].map((slot) => (
            <div
              key={slot}
              className="rounded-xl border border-[#EADBC2] bg-[#FFF9ED] p-4 animate-pulse space-y-3"
            >
              <div className="h-32 rounded-lg bg-[#F0E2C8]" />
              <div className="h-4 w-3/4 rounded bg-[#F0E2C8]" />
              <div className="h-3.5 w-1/2 rounded bg-[#F0E2C8]" />
            </div>
          ))}
        </div>
      ) : displayedServices.length === 0 ? (
        databaseHasNoServices ? (
          <div className="rounded-xl border border-dashed border-[#DFC9A6] bg-[#FFF9ED] py-10 px-4 text-center">
            <Wrench className="w-9 h-9 text-[#B89B78] mx-auto mb-2.5" />
            <p className="text-sm font-bold text-[#382619]">
              No services listed yet — Be the first to offer a service!
            </p>
            <p className="text-xs text-[#6F5643] mt-1 max-w-md mx-auto">
              All services displayed here come directly from verified local providers on LocalMarket.
            </p>
            {onOpenProviderModal && (
              <button
                type="button"
                onClick={onOpenProviderModal}
                className="mt-4 px-4 py-2.5 rounded-lg bg-[#F5B82E] hover:bg-[#E5A71D] text-[#382619] text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Register a Service</span>
              </button>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-[#DFC9A6] bg-[#FFF9ED] py-8 px-4 text-center">
            <Wrench className="w-8 h-8 text-[#B89B78] mx-auto mb-2" />
            <p className="text-sm font-bold text-[#382619]">No matching services found</p>
            <button
              type="button"
              onClick={onResetFilters}
              className="mt-3 px-4 py-2 rounded-lg bg-[#F5B82E] text-[#382619] text-xs font-bold hover:bg-[#E5A71D] transition-colors cursor-pointer"
            >
              Show All Services
            </button>
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {displayedServices.map((service) => (
            <ServiceCard
              key={service.id}
              service={service}
              isFavorite={favoriteServiceIds.includes(service.id)}
              onToggleFavorite={onToggleFavoriteService}
              onContactService={onContactService}
            />
          ))}
        </div>
      )}
    </section>
  );
};

