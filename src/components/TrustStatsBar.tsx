import React from 'react';
import { ShieldCheck } from 'lucide-react';

interface TrustStatsBarProps {
  dynamicListingCount?: number;
}

export const TrustStatsBar: React.FC<TrustStatsBarProps> = () => {
  return (
    <section
      aria-label="Marketplace highlights"
      className="bg-[#FFF4DC] border border-[#EADBC2] rounded-2xl px-4 py-4 shadow-xs"
    >
      <div className="flex items-center justify-between mb-3 px-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#593B2A]">
          Marketplace Highlights
        </span>
      </div>
      <div className="flex flex-wrap gap-3">
        <div className="bg-white border border-[#EADBC2] rounded-xl flex items-center gap-3 p-3">
          <div className="w-10 h-10 rounded-xl bg-[#FFF9ED] border border-[#EADBC2] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6 text-[#593B2A]" />
          </div>
          <div className="leading-tight min-w-0">
            <div className="font-display text-sm font-extrabold text-[#382619] truncate">
              Verified
            </div>
            <div className="text-xs font-medium text-[#6F5643] truncate">Local Profiles</div>
          </div>
        </div>
      </div>
    </section>
  );
};

