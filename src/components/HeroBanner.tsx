import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Clock,
  MapPin,
  Navigation,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { ALL_CATEGORY_GROUPS } from '../data/categories';
import { CITIES, CITY_NEIGHBORHOODS, HERO_IMAGE, POPULAR_SEARCH_TAGS } from '../data/marketplaceData';
import { CityName } from '../types/marketplace';
import { SmartImage } from './SmartImage';

interface HeroBannerProps {
  searchQuery: string;
  onSearchQueryChange: (val: string) => void;
  selectedCity: CityName;
  onSelectCity: (city: CityName) => void;
  selectedArea: string;
  onSelectArea: (area: string) => void;
  onSubmitSearch: (e?: React.FormEvent) => void;
  onSelectPopularTag: (tag: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
}

const RECENT_SEARCHES_KEY = 'lm_recent_searches_v1';
const MAX_RECENT_SEARCHES = 6;

const EXTRA_SUGGESTION_KEYWORDS = [
  'Mobiles & Electronics',
  'Vehicles',
  'Property for Sale',
  'Property for Rent',
  'Furniture & Home Decor',
  'Jobs',
  'Animals',
  'Fashion & Accessories',
  'Tilers',
  'Painters',
  'Carpenters',
  'Cleaning Services',
  'Web Development',
  'Graphic Design',
  'Mobile App Development',
  'Computer Repair',
  'IT Support',
  'Digital Marketing',
];

function loadRecentSearches(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

function persistRecentSearches(items: string[]): void {
  try {
    window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(items.slice(0, MAX_RECENT_SEARCHES)));
  } catch {
    // Ignore storage quota errors
  }
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
  searchQuery,
  onSearchQueryChange,
  selectedCity,
  onSelectCity,
  selectedArea,
  onSelectArea,
  onSubmitSearch,
  onSelectPopularTag,
  searchInputRef,
}) => {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => loadRecentSearches());
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  const availableAreas =
    selectedCity !== 'All Cities' ? CITY_NEIGHBORHOODS[selectedCity] ?? [] : [];

  const suggestionPool = useMemo(() => {
    const catNames = ALL_CATEGORY_GROUPS.flatMap((g) => g.items.map((i) => i.name));
    return Array.from(new Set([...POPULAR_SEARCH_TAGS, ...EXTRA_SUGGESTION_KEYWORDS, ...catNames]));
  }, []);

  const liveSuggestions = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    if (!term) return suggestionPool.slice(0, 6);
    return suggestionPool
      .filter((item) => item.toLowerCase().includes(term))
      .slice(0, 6);
  }, [searchQuery, suggestionPool]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const saveRecentTerm = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((t) => t.toLowerCase() !== clean.toLowerCase())].slice(
        0,
        MAX_RECENT_SEARCHES
      );
      persistRecentSearches(next);
      return next;
    });
  };

  const removeRecentTerm = (term: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter((t) => t !== term);
      persistRecentSearches(next);
      return next;
    });
  };

  const clearAllRecent = () => {
    setRecentSearches([]);
    persistRecentSearches([]);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      saveRecentTerm(searchQuery.trim());
    }
    setDropdownOpen(false);
    onSubmitSearch(e);
  };

  const handlePickSuggestion = (term: string) => {
    saveRecentTerm(term);
    setDropdownOpen(false);
    onSelectPopularTag(term);
  };

  return (
    <section className="relative rounded-2xl shadow-md border border-[#EADBC2] bg-[#382619]">
      {/* Background Photo */}
      <div className="absolute inset-0 rounded-2xl overflow-hidden">
        <SmartImage
          src={HERO_IMAGE}
          alt="Historic Peshawar architecture and local merchant holding shopping bags"
          className="w-full h-full object-cover object-center sm:object-[65%_center]"
          fallbackLabel="LocalMarket Pakistan"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#24160D]/92 via-[#382619]/78 to-[#24160D]/30 lg:to-transparent"
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#24160D]/75 via-transparent to-transparent lg:hidden"
          aria-hidden="true"
        />
      </div>

      {/* Foreground Content */}
      <div className="relative z-10 px-5 py-7 sm:px-8 sm:py-9 lg:px-10 lg:py-11 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="max-w-3xl w-full">
          <div className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight leading-none text-white">
            Local<span className="text-[#F5B82E]">Market</span>
          </div>
          <h1 className="mt-2 text-lg sm:text-3xl font-bold text-white leading-snug text-balance">
            Your Local Marketplace in Pakistan
          </h1>
          <p className="mt-1 text-xs sm:text-base font-medium text-[#F7DC94]">
            Buy Products, Explore Vehicles &amp; Property, and Hire Trusted Local Services
          </p>

          {/* Advanced Search Interface: Keyword + Live Suggestions + Recent Searches + City + Area */}
          <div ref={searchBoxRef} className="relative mt-5">
            <form
              onSubmit={handleFormSubmit}
              className="bg-white rounded-xl p-1.5 shadow-lg border border-white/20 flex flex-col md:flex-row items-stretch md:items-center gap-1.5"
              role="search"
            >
              <div className="flex items-center flex-1 min-w-0 px-3 py-2">
                <Search className="w-4 h-4 text-[#593B2A] shrink-0 mr-2" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onFocus={() => setDropdownOpen(true)}
                  onChange={(e) => {
                    onSearchQueryChange(e.target.value);
                    setDropdownOpen(true);
                  }}
                  placeholder="Search mobiles, cars, property, mechanic, plumber, web dev..."
                  aria-label="Search for products, services, or categories"
                  aria-expanded={dropdownOpen}
                  autoComplete="off"
                  className="w-full text-sm text-[#382619] placeholder-[#8A7158] bg-transparent focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      onSearchQueryChange('');
                      searchInputRef.current?.focus();
                    }}
                    className="p-1 text-[#8A7158] hover:text-[#382619] cursor-pointer"
                    aria-label="Clear search query"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="hidden md:block h-7 w-px bg-[#E6D7BE]" aria-hidden="true" />

              <div className="grid grid-cols-2 md:flex items-center gap-1.5 border-t md:border-t-0 border-[#F0E5D1] pt-1.5 md:pt-0">
                {/* City Selector */}
                <div className="relative flex items-center px-2.5 py-2 md:w-36 bg-[#FFF9ED] md:bg-transparent rounded-lg">
                  <MapPin className="w-4 h-4 text-[#593B2A] shrink-0 mr-1.5" />
                  <select
                    value={selectedCity}
                    onChange={(e) => {
                      onSelectCity(e.target.value as CityName);
                      onSelectArea('All Areas');
                    }}
                    aria-label="Select city"
                    className="w-full appearance-none bg-transparent text-xs sm:text-sm font-semibold text-[#382619] pr-5 focus:outline-none cursor-pointer"
                  >
                    {CITIES.map((city) => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[#593B2A] pointer-events-none absolute right-2" />
                </div>

                <div className="hidden md:block h-7 w-px bg-[#E6D7BE]" aria-hidden="true" />

                {/* Area Selector */}
                <div className="relative flex items-center px-2.5 py-2 md:w-44 bg-[#FFF9ED] md:bg-transparent rounded-lg">
                  <Navigation className="w-3.5 h-3.5 text-[#593B2A] shrink-0 mr-1.5" />
                  <select
                    value={selectedArea}
                    onChange={(e) => onSelectArea(e.target.value)}
                    aria-label="Select neighborhood area"
                    disabled={selectedCity === 'All Cities'}
                    className="w-full appearance-none bg-transparent text-xs sm:text-sm font-medium text-[#382619] pr-5 focus:outline-none cursor-pointer disabled:opacity-50"
                  >
                    <option value="All Areas">All Areas</option>
                    {availableAreas.map((area) => (
                      <option key={area} value={area}>
                        {area}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[#593B2A] pointer-events-none absolute right-2" />
                </div>
              </div>

              <button
                type="submit"
                className="bg-[#F5B82E] hover:bg-[#E5A71D] text-[#382619] font-bold text-sm px-6 py-2.5 rounded-lg flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
              >
                <Search className="w-4 h-4 stroke-[2.5]" />
                <span>Search</span>
              </button>
            </form>

            {/* Live Search Suggestions & Recent Searches Dropdown */}
            {dropdownOpen && (
              <div className="absolute left-0 right-0 top-full mt-2 bg-white rounded-xl border border-[#EADBC2] shadow-xl z-40 p-3 space-y-3 text-left">
                {recentSearches.length > 0 && (
                  <div>
                    <div className="flex items-center justify-between px-1 mb-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#6F5643] inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-[#C98A09]" />
                        <span>Recent Searches</span>
                      </span>
                      <button
                        type="button"
                        onClick={clearAllRecent}
                        className="text-[11px] font-semibold text-[#8A7158] hover:text-[#B42318] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Clear</span>
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {recentSearches.map((term) => (
                        <div
                          key={term}
                          className="inline-flex items-center rounded-lg border border-[#EADBC2] bg-[#FFF9ED] text-xs font-semibold text-[#382619]"
                        >
                          <button
                            type="button"
                            onClick={() => handlePickSuggestion(term)}
                            className="px-2.5 py-1 hover:text-[#9A5D0A] cursor-pointer"
                          >
                            {term}
                          </button>
                          <button
                            type="button"
                            onClick={() => removeRecentTerm(term)}
                            aria-label={`Remove ${term} from recent searches`}
                            className="pr-2 py-1 text-[#8A7158] hover:text-[#B42318] cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between px-1 mb-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#6F5643] inline-flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-[#C98A09]" />
                      <span>
                        {searchQuery.trim() ? 'Matching Categories & Keywords' : 'Popular Suggestions'}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setDropdownOpen(false)}
                      className="text-[11px] font-semibold text-[#8A7158] hover:text-[#382619] cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                  {liveSuggestions.length === 0 ? (
                    <p className="text-xs text-[#6F5643] px-2 py-1.5">
                      Press Enter or click Search to search &ldquo;{searchQuery.trim()}&rdquo; across
                      all listings.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                      {liveSuggestions.map((item) => (
                        <button
                          key={item}
                          type="button"
                          onClick={() => handlePickSuggestion(item)}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#FFF9ED] text-xs font-semibold text-[#382619] flex items-center gap-2 cursor-pointer"
                        >
                          <Search className="w-3.5 h-3.5 text-[#C98A09] shrink-0" />
                          <span className="truncate">{item}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Popular Quick Suggestions */}
          <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-[#FFF9ED] mr-1">Popular:</span>
            {POPULAR_SEARCH_TAGS.map((tag) => {
              const isActive = searchQuery.toLowerCase() === tag.toLowerCase();
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => handlePickSuggestion(tag)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-[#F5B82E] text-[#382619]'
                      : 'bg-white/95 hover:bg-[#F5B82E] text-[#382619]'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Editorial Callout Badge */}
        <div className="hidden lg:flex flex-col items-end justify-start self-start shrink-0">
          <div className="bg-white/95 text-[#382619] px-4 py-2.5 rounded-xl shadow-md border border-[#EADBC2] -rotate-2">
            <p className="font-display text-lg font-extrabold leading-tight text-center text-[#593B2A]">
              Shop Local,
              <br />
              Support Local!
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
