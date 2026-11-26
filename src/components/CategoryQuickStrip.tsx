import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Briefcase,
  Building2,
  Car,
  ChevronRight,
  Code2,
  Droplets,
  Hammer,
  Headphones,
  Home,
  KeyRound,
  Laptop,
  LayoutGrid,
  LucideIcon,
  Megaphone,
  MoreHorizontal,
  Paintbrush,
  Palette,
  PawPrint,
  Shirt,
  Smartphone,
  Sofa,
  Sparkles,
  Store,
  TabletSmartphone,
  Wrench,
  Zap,
} from 'lucide-react';
import { CategoryFilterId } from '../types/marketplace';

interface CategoryQuickStripProps {
  activeCategory: CategoryFilterId;
  onSelectCategory: (cat: CategoryFilterId) => void;
  onOpenSellerModal: () => void;
  onOpenProviderModal: () => void;
}

type CategoryGroupTab = 'marketplace' | 'home-services' | 'tech-services';

interface CategoryVisualTheme {
  iconBg: string;
  iconBgHover: string;
  iconBorder: string;
  iconColor: string;
}

interface EnhancedCategoryCard {
  id: string;
  title: string;
  subtitle: string;
  Icon: LucideIcon;
  theme: CategoryVisualTheme;
  to?: string;
  filterKey?: CategoryFilterId;
}

const MARKETPLACE_CATEGORIES: EnhancedCategoryCard[] = [
  {
    id: 'cat-mobiles-electronics',
    title: 'Mobiles & Electronics',
    subtitle: 'Phones & gadgets',
    Icon: Smartphone,
    to: '/categories/mobiles',
    theme: {
      iconBg: 'bg-amber-50',
      iconBgHover: 'group-hover:bg-amber-100',
      iconBorder: 'border-amber-200/80',
      iconColor: 'text-amber-700',
    },
  },
  {
    id: 'cat-vehicles',
    title: 'Vehicles',
    subtitle: 'Cars & bikes',
    Icon: Car,
    to: '/categories/vehicles',
    theme: {
      iconBg: 'bg-blue-50',
      iconBgHover: 'group-hover:bg-blue-100',
      iconBorder: 'border-blue-200/80',
      iconColor: 'text-blue-600',
    },
  },
  {
    id: 'cat-property-sale',
    title: 'Property for Sale',
    subtitle: 'Homes & plots',
    Icon: Home,
    to: '/categories/property',
    theme: {
      iconBg: 'bg-emerald-50',
      iconBgHover: 'group-hover:bg-emerald-100',
      iconBorder: 'border-emerald-200/80',
      iconColor: 'text-emerald-600',
    },
  },
  {
    id: 'cat-property-rent',
    title: 'Property for Rent',
    subtitle: 'Flats & shops',
    Icon: KeyRound,
    to: '/search?q=rent&type=products',
    theme: {
      iconBg: 'bg-teal-50',
      iconBgHover: 'group-hover:bg-teal-100',
      iconBorder: 'border-teal-200/80',
      iconColor: 'text-teal-600',
    },
  },
  {
    id: 'cat-furniture',
    title: 'Furniture & Decor',
    subtitle: 'Home & office',
    Icon: Sofa,
    to: '/categories/furniture',
    theme: {
      iconBg: 'bg-orange-50',
      iconBgHover: 'group-hover:bg-orange-100',
      iconBorder: 'border-orange-200/80',
      iconColor: 'text-orange-600',
    },
  },
  {
    id: 'cat-jobs',
    title: 'Jobs',
    subtitle: 'Local openings',
    Icon: Briefcase,
    to: '/search?q=jobs',
    theme: {
      iconBg: 'bg-indigo-50',
      iconBgHover: 'group-hover:bg-indigo-100',
      iconBorder: 'border-indigo-200/80',
      iconColor: 'text-indigo-600',
    },
  },
  {
    id: 'cat-animals',
    title: 'Animals',
    subtitle: 'Pets & livestock',
    Icon: PawPrint,
    to: '/search?q=animals',
    theme: {
      iconBg: 'bg-lime-50',
      iconBgHover: 'group-hover:bg-lime-100',
      iconBorder: 'border-lime-200/80',
      iconColor: 'text-lime-700',
    },
  },
  {
    id: 'cat-fashion',
    title: 'Fashion & Wear',
    subtitle: 'Clothing & gear',
    Icon: Shirt,
    to: '/categories/fashion',
    theme: {
      iconBg: 'bg-pink-50',
      iconBgHover: 'group-hover:bg-pink-100',
      iconBorder: 'border-pink-200/80',
      iconColor: 'text-pink-600',
    },
  },
];

const HOME_SERVICE_CATEGORIES: EnhancedCategoryCard[] = [
  {
    id: 'srv-mechanics',
    title: 'Mechanics',
    subtitle: 'Auto & engine',
    Icon: Wrench,
    filterKey: 'mechanic',
    to: '/categories/mechanic',
    theme: {
      iconBg: 'bg-blue-50',
      iconBgHover: 'group-hover:bg-blue-100',
      iconBorder: 'border-blue-200/80',
      iconColor: 'text-blue-600',
    },
  },
  {
    id: 'srv-electricians',
    title: 'Electricians',
    subtitle: 'Wiring & UPS',
    Icon: Zap,
    filterKey: 'electrician',
    to: '/categories/electrician',
    theme: {
      iconBg: 'bg-yellow-50',
      iconBgHover: 'group-hover:bg-yellow-100',
      iconBorder: 'border-yellow-200/85',
      iconColor: 'text-amber-600',
    },
  },
  {
    id: 'srv-plumbers',
    title: 'Plumbers',
    subtitle: 'Pipes & geysers',
    Icon: Droplets,
    filterKey: 'plumber',
    to: '/categories/plumber',
    theme: {
      iconBg: 'bg-sky-50',
      iconBgHover: 'group-hover:bg-sky-100',
      iconBorder: 'border-sky-200/80',
      iconColor: 'text-sky-600',
    },
  },
  {
    id: 'srv-tilers',
    title: 'Tilers',
    subtitle: 'Tile & masonry',
    Icon: Building2,
    to: '/categories/construction',
    theme: {
      iconBg: 'bg-stone-100',
      iconBgHover: 'group-hover:bg-stone-200',
      iconBorder: 'border-stone-200',
      iconColor: 'text-stone-700',
    },
  },
  {
    id: 'srv-painters',
    title: 'Painters',
    subtitle: 'Interior & wall',
    Icon: Paintbrush,
    to: '/categories/painter',
    theme: {
      iconBg: 'bg-rose-50',
      iconBgHover: 'group-hover:bg-rose-100',
      iconBorder: 'border-rose-200/80',
      iconColor: 'text-rose-600',
    },
  },
  {
    id: 'srv-carpenters',
    title: 'Carpenters',
    subtitle: 'Wood & doors',
    Icon: Hammer,
    to: '/categories/carpenter',
    theme: {
      iconBg: 'bg-orange-50',
      iconBgHover: 'group-hover:bg-orange-100',
      iconBorder: 'border-orange-200/80',
      iconColor: 'text-orange-700',
    },
  },
  {
    id: 'srv-cleaning',
    title: 'Cleaning Services',
    subtitle: 'Home & tanks',
    Icon: Sparkles,
    to: '/categories/cleaning',
    theme: {
      iconBg: 'bg-emerald-50',
      iconBgHover: 'group-hover:bg-emerald-100',
      iconBorder: 'border-emerald-200/80',
      iconColor: 'text-emerald-600',
    },
  },
  {
    id: 'srv-other-home',
    title: 'Other Home',
    subtitle: 'All home help',
    Icon: MoreHorizontal,
    filterKey: 'home-services',
    to: '/categories#home-services',
    theme: {
      iconBg: 'bg-purple-50',
      iconBgHover: 'group-hover:bg-purple-100',
      iconBorder: 'border-purple-200/80',
      iconColor: 'text-purple-600',
    },
  },
];

const TECH_SERVICE_CATEGORIES: EnhancedCategoryCard[] = [
  {
    id: 'tech-web-dev',
    title: 'Web Development',
    subtitle: 'Sites & stores',
    Icon: Code2,
    to: '/categories/web-developer',
    theme: {
      iconBg: 'bg-indigo-50',
      iconBgHover: 'group-hover:bg-indigo-100',
      iconBorder: 'border-indigo-200/80',
      iconColor: 'text-indigo-600',
    },
  },
  {
    id: 'tech-graphic-design',
    title: 'Graphic Design',
    subtitle: 'Logos & print',
    Icon: Palette,
    to: '/categories/graphic-designer',
    theme: {
      iconBg: 'bg-fuchsia-50',
      iconBgHover: 'group-hover:bg-fuchsia-100',
      iconBorder: 'border-fuchsia-200/80',
      iconColor: 'text-fuchsia-600',
    },
  },
  {
    id: 'tech-mobile-apps',
    title: 'Mobile App Dev',
    subtitle: 'Android & iOS',
    Icon: TabletSmartphone,
    to: '/search?q=mobile+app&type=services',
    theme: {
      iconBg: 'bg-cyan-50',
      iconBgHover: 'group-hover:bg-cyan-100',
      iconBorder: 'border-cyan-200/80',
      iconColor: 'text-cyan-700',
    },
  },
  {
    id: 'tech-computer-repair',
    title: 'Computer Repair',
    subtitle: 'Laptops & PCs',
    Icon: Laptop,
    to: '/categories/computer-repair',
    theme: {
      iconBg: 'bg-blue-50',
      iconBgHover: 'group-hover:bg-blue-100',
      iconBorder: 'border-blue-200/80',
      iconColor: 'text-blue-600',
    },
  },
  {
    id: 'tech-it-support',
    title: 'IT Support',
    subtitle: 'Networks & CCTV',
    Icon: Headphones,
    to: '/search?q=IT+support&type=services',
    theme: {
      iconBg: 'bg-emerald-50',
      iconBgHover: 'group-hover:bg-emerald-100',
      iconBorder: 'border-emerald-200/80',
      iconColor: 'text-emerald-600',
    },
  },
  {
    id: 'tech-digital-marketing',
    title: 'Digital Marketing',
    subtitle: 'Ads & social',
    Icon: Megaphone,
    to: '/search?q=digital+marketing&type=services',
    theme: {
      iconBg: 'bg-amber-50',
      iconBgHover: 'group-hover:bg-amber-100',
      iconBorder: 'border-amber-200/80',
      iconColor: 'text-amber-700',
    },
  },
  {
    id: 'tech-other',
    title: 'Other Tech',
    subtitle: 'All tech pros',
    Icon: LayoutGrid,
    filterKey: 'tech-services',
    to: '/categories#professional-services',
    theme: {
      iconBg: 'bg-violet-50',
      iconBgHover: 'group-hover:bg-violet-100',
      iconBorder: 'border-violet-200/80',
      iconColor: 'text-violet-600',
    },
  },
];

const GROUP_TABS: Array<{ id: CategoryGroupTab; label: string; count: number }> = [
  { id: 'marketplace', label: 'Marketplace', count: MARKETPLACE_CATEGORIES.length },
  { id: 'home-services', label: 'Home Services', count: HOME_SERVICE_CATEGORIES.length },
  { id: 'tech-services', label: 'Tech Services', count: TECH_SERVICE_CATEGORIES.length },
];

export const CategoryQuickStrip: React.FC<CategoryQuickStripProps> = ({
  activeCategory,
  onSelectCategory,
  onOpenSellerModal,
  onOpenProviderModal,
}) => {
  const navigate = useNavigate();
  const [activeGroup, setActiveGroup] = useState<CategoryGroupTab>('marketplace');

  const currentItems =
    activeGroup === 'marketplace'
      ? MARKETPLACE_CATEGORIES
      : activeGroup === 'home-services'
        ? HOME_SERVICE_CATEGORIES
        : TECH_SERVICE_CATEGORIES;

  const handleTileClick = (tile: EnhancedCategoryCard) => {
    if (tile.to) {
      navigate(tile.to);
      return;
    }
    if (tile.filterKey) {
      onSelectCategory(tile.filterKey);
    }
  };

  return (
    <section
      aria-label="Browse marketplace and service categories"
      className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch"
    >
      {/* Expanded Categorized Icon Grid */}
      <div className="lg:col-span-9 bg-white border border-[#EADBC2] rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base sm:text-lg font-extrabold text-[#382619]">
              Browse Categories
            </h2>
            <p className="text-xs text-[#6F5643]">
              Explore local products, vehicles, property, home trades &amp; technology experts
            </p>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2">
            <div
              role="tablist"
              aria-label="Category groups"
              className="inline-flex p-1 rounded-xl bg-[#FFF9ED] border border-[#EADBC2] overflow-x-auto max-w-full"
            >
              {GROUP_TABS.map((tab) => {
                const selected = activeGroup === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveGroup(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                      selected
                        ? 'bg-[#593B2A] text-white shadow-2xs'
                        : 'text-[#593B2A] hover:bg-[#FFF1D6]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <Link
              to="/categories"
              className="hidden sm:inline-flex items-center gap-1 text-xs font-bold text-[#593B2A] hover:text-[#9A5D0A] whitespace-nowrap shrink-0"
            >
              <span>View All</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5">
          {currentItems.map((tile) => {
            const Icon = tile.Icon;
            const isActive = Boolean(tile.filterKey && activeCategory === tile.filterKey);
            return (
              <button
                key={tile.id}
                type="button"
                onClick={() => handleTileClick(tile)}
                className={[
                  'group min-w-0 min-h-[108px] rounded-2xl px-2.5 py-3',
                  'flex flex-col items-center justify-center text-center',
                  'border cursor-pointer select-none',
                  'transition-all duration-200 ease-out motion-reduce:transition-none motion-reduce:transform-none',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B82E]',
                  isActive
                    ? 'bg-[#FFF9ED] border-[#F5B82E] shadow-sm ring-2 ring-[#F5B82E]/30 -translate-y-0.5'
                    : 'bg-[#FFFDF9] border-[#EFE2CB] hover:bg-white hover:border-[#E2C590] hover:shadow-md hover:shadow-[#593B2A]/10 hover:-translate-y-1',
                ].join(' ')}
              >
                <div
                  className={[
                    'w-12 h-12 sm:w-13 sm:h-13 rounded-2xl border flex items-center justify-center mb-2 shrink-0',
                    'transition-all duration-200 ease-out group-hover:shadow-xs',
                    tile.theme.iconBorder,
                    tile.theme.iconBg,
                    tile.theme.iconBgHover,
                  ].join(' ')}
                >
                  <Icon
                    className={`w-6 h-6 transition-transform duration-200 ease-out group-hover:scale-110 motion-reduce:transform-none ${tile.theme.iconColor}`}
                    strokeWidth={1.9}
                    aria-hidden="true"
                  />
                </div>
                <span className="text-[11.5px] font-bold text-[#382619] leading-tight line-clamp-2">
                  {tile.title}
                </span>
                <span className="text-[10px] font-medium text-[#6F5643] leading-tight mt-0.5 truncate max-w-full">
                  {tile.subtitle}
                </span>
              </button>
            );
          })}

          {/* Show All Categories shortcut tile when current tab has < 8 items */}
          {currentItems.length < 8 && (
            <Link
              to="/categories"
              className="group min-w-0 min-h-[108px] rounded-2xl px-2.5 py-3 flex flex-col items-center justify-center text-center border border-[#EFE2CB] bg-[#FFFDF9] hover:bg-white hover:border-[#F5B82E] hover:shadow-md hover:-translate-y-1 transition-all duration-200"
            >
              <div className="w-12 h-12 sm:w-13 sm:h-13 rounded-2xl border border-[#F6D47A] bg-[#FEF3C7]/85 group-hover:bg-[#FDE68A] flex items-center justify-center mb-2 shrink-0">
                <LayoutGrid className="w-6 h-6 text-[#A86400] group-hover:scale-110 transition-transform" />
              </div>
              <span className="text-[11.5px] font-bold text-[#382619] leading-tight">
                All Categories
              </span>
              <span className="text-[10px] font-medium text-[#6F5643] leading-tight mt-0.5">
                Explore directory
              </span>
            </Link>
          )}
        </div>
      </div>

      {/* Right Stacked Onboarding CTAs */}
      <div className="lg:col-span-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
        <button
          type="button"
          onClick={onOpenSellerModal}
          className="w-full bg-[#593B2A] hover:bg-[#3B2518] text-white rounded-2xl px-4 py-4 flex items-center justify-between gap-3 shadow-sm transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
              <Store className="w-5 h-5 text-[#F5B82E]" />
            </div>
            <div className="text-left min-w-0">
              <span className="block text-sm font-bold leading-tight whitespace-nowrap">
                Become a Seller
              </span>
              <span className="block text-[11px] text-[#E6D0AC] truncate">
                List products, vehicles &amp; property
              </span>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#F5B82E] shrink-0" />
        </button>

        <button
          type="button"
          onClick={onOpenProviderModal}
          className="w-full bg-[#F5B82E] hover:bg-[#E5A71D] text-[#382619] rounded-2xl px-4 py-4 flex items-center justify-between gap-3 shadow-sm transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#593B2A]/12 flex items-center justify-center shrink-0">
              <Wrench className="w-5 h-5 text-[#382619]" />
            </div>
            <div className="text-left min-w-0">
              <span className="block text-sm font-bold leading-tight whitespace-nowrap">
                Become a Service Provider
              </span>
              <span className="block text-[11px] text-[#593B2A] truncate">
                Get daily local bookings
              </span>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#382619] shrink-0" />
        </button>
      </div>
    </section>
  );
};
