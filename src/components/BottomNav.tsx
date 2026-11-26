import { Home, MessageCircle, Phone, User as UserIcon, Wallet } from 'lucide-react';
import type { LikeAppCopy } from '../i18n/likeAppCopy';
import type { ActiveTab } from './TopHeader';

interface BottomNavProps {
  copy: LikeAppCopy;
  activeTab: ActiveTab;
  unreadChatCount?: number;
  onSelectTab: (tab: ActiveTab) => void;
}

export function BottomNav({
  copy,
  activeTab,
  unreadChatCount = 0,
  onSelectTab,
}: BottomNavProps) {
  // Strict 5-Tab Navigation: Home | Chat | Wallet | Calls | Profile
  const items: Array<{ id: ActiveTab; label: string; Icon: typeof Home }> = [
    { id: 'home', label: copy.nav.home, Icon: Home },
    { id: 'chat', label: copy.nav.chat, Icon: MessageCircle },
    { id: 'wallet', label: copy.nav.wallet, Icon: Wallet },
    { id: 'calls', label: copy.nav.calls, Icon: Phone },
    { id: 'profile', label: copy.nav.profile, Icon: UserIcon },
  ];

  return (
    <nav
      aria-label="Mobile Navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden"
    >
      <div className="mx-auto grid h-[60px] max-w-md grid-cols-5">
        {items.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          const showBadge = id === 'chat' && unreadChatCount > 0;
          return (
            <button
              key={id}
              type="button"
              data-testid={`mobile-tab-${id}`}
              onClick={() => onSelectTab(id)}
              className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 px-0.5 text-[9.5px] font-bold transition-colors cursor-pointer sm:text-[10.5px] ${
                active ? 'text-[#0082FB]' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <div className="relative">
                <Icon
                  className={`h-5 w-5 ${active ? 'text-[#A033FF]' : ''}`}
                  aria-hidden="true"
                />
                {showBadge && (
                  <span
                    data-testid="mobile-chat-unread-badge"
                    className="absolute -top-1.5 -right-2.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-black text-white tabular-nums ring-2 ring-white"
                  >
                    {unreadChatCount > 99 ? '99+' : unreadChatCount}
                  </span>
                )}
              </div>
              <span className="leading-tight whitespace-nowrap">{label}</span>
              {active && (
                <span className="absolute top-0 h-0.5 w-8 rounded-b-full bg-gradient-to-r from-[#0082FB] to-[#A033FF]" />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
