import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Home,
  LayoutList,
  MessageSquare,
  Plus,
  Store,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { UserAccount } from '../types/marketplace';

interface MobileBottomNavProps {
  user: UserAccount | null;
  unreadMessagesCount: number;
  onOpenSellerModal: () => void;
  onOpenProviderModal: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  user,
  unreadMessagesCount,
  onOpenSellerModal,
  onOpenProviderModal,
}) => {
  const location = useLocation();
  const [sellSheetOpen, setSellSheetOpen] = useState(false);

  const isHome = location.pathname === '/';
  const isChats = location.pathname.startsWith('/messages');
  const isMyAds = location.pathname.startsWith('/dashboard/seller');
  const isAccount =
    location.pathname === '/dashboard' ||
    location.pathname.startsWith('/dashboard/profile') ||
    location.pathname.startsWith('/dashboard/customer') ||
    location.pathname === '/login';

  return (
    <>
      {/* Quick Post Sheet triggered by center Sell (+) button */}
      {sellSheetOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-end"
          onClick={() => setSellSheetOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Choose what to post"
        >
          <div
            className="w-full bg-white rounded-t-2xl border-t border-[#EADBC2] p-5 pb-8 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-base font-extrabold text-[#382619]">
                  Post on LocalMarket
                </h2>
                <p className="text-xs text-[#6F5643]">
                  Choose whether you want to sell an item or list a local service
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSellSheetOpen(false)}
                className="w-8 h-8 rounded-full bg-[#FFF9ED] border border-[#EADBC2] flex items-center justify-center text-[#593B2A] cursor-pointer"
                aria-label="Close post options"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setSellSheetOpen(false);
                  onOpenSellerModal();
                }}
                className="w-full rounded-xl bg-[#593B2A] hover:bg-[#3B2518] text-white p-3.5 flex items-center gap-3 text-left cursor-pointer"
              >
                <div className="w-10 h-10 rounded-xl bg-white/12 flex items-center justify-center shrink-0">
                  <Store className="w-5 h-5 text-[#F5B82E]" />
                </div>
                <div>
                  <span className="block text-sm font-bold">Sell a Product</span>
                  <span className="block text-[11px] text-[#E6D0AC]">
                    Mobiles, vehicles, property, furniture &amp; more
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSellSheetOpen(false);
                  onOpenProviderModal();
                }}
                className="w-full rounded-xl bg-[#F5B82E] hover:bg-[#E5A71D] text-[#382619] p-3.5 flex items-center gap-3 text-left cursor-pointer"
              >
                <div className="w-10 h-10 rounded-xl bg-[#593B2A]/12 flex items-center justify-center shrink-0">
                  <Wrench className="w-5 h-5 text-[#382619]" />
                </div>
                <div>
                  <span className="block text-sm font-bold">Offer a Service</span>
                  <span className="block text-[11px] text-[#593B2A]">
                    Mechanic, electrician, plumber, tech &amp; home help
                  </span>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fixed Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/98 backdrop-blur-md border-t border-[#EADBC2] shadow-[0_-4px_16px_rgba(56,38,25,0.08)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 items-end h-16 max-w-lg mx-auto px-1">
          <Link
            to="/"
            className={`flex flex-col items-center justify-center h-full gap-0.5 text-[11px] font-semibold transition-colors ${
              isHome ? 'text-[#593B2A]' : 'text-[#8A7158]'
            }`}
          >
            <Home
              className={`w-5 h-5 ${isHome ? 'text-[#593B2A] stroke-[2.4]' : 'text-[#8A7158]'}`}
            />
            <span>Home</span>
          </Link>

          <Link
            to={user ? '/messages' : '/login'}
            className={`relative flex flex-col items-center justify-center h-full gap-0.5 text-[11px] font-semibold transition-colors ${
              isChats ? 'text-[#593B2A]' : 'text-[#8A7158]'
            }`}
          >
            <div className="relative">
              <MessageSquare
                className={`w-5 h-5 ${isChats ? 'text-[#593B2A] stroke-[2.4]' : 'text-[#8A7158]'}`}
              />
              {unreadMessagesCount > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#D92D20] text-white text-[9px] font-extrabold flex items-center justify-center tabular-nums">
                  {unreadMessagesCount > 99 ? '99+' : unreadMessagesCount}
                </span>
              )}
            </div>
            <span>Chats</span>
          </Link>

          {/* Center Prominent Circular Sell Button */}
          <div className="flex flex-col items-center justify-end h-full pb-1.5">
            <button
              type="button"
              onClick={() => setSellSheetOpen(true)}
              aria-label="Sell or Post a Listing"
              className="-mt-6 w-13 h-13 rounded-full bg-gradient-to-br from-[#F5B82E] to-[#E59E0F] text-[#382619] border-4 border-white shadow-lg shadow-[#593B2A]/25 flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
            >
              <Plus className="w-6 h-6 stroke-[2.8]" />
            </button>
            <span className="text-[11px] font-extrabold text-[#382619] mt-0.5 leading-none">
              Sell
            </span>
          </div>

          <Link
            to={user ? '/dashboard/seller' : '/login'}
            className={`flex flex-col items-center justify-center h-full gap-0.5 text-[11px] font-semibold transition-colors ${
              isMyAds ? 'text-[#593B2A]' : 'text-[#8A7158]'
            }`}
          >
            <LayoutList
              className={`w-5 h-5 ${isMyAds ? 'text-[#593B2A] stroke-[2.4]' : 'text-[#8A7158]'}`}
            />
            <span>My Ads</span>
          </Link>

          <Link
            to={user ? '/dashboard' : '/login'}
            className={`flex flex-col items-center justify-center h-full gap-0.5 text-[11px] font-semibold transition-colors ${
              isAccount ? 'text-[#593B2A]' : 'text-[#8A7158]'
            }`}
          >
            <User
              className={`w-5 h-5 ${isAccount ? 'text-[#593B2A] stroke-[2.4]' : 'text-[#8A7158]'}`}
            />
            <span>Account</span>
          </Link>
        </div>
      </nav>
    </>
  );
};
