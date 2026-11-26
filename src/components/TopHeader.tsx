import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, Globe, Heart, Settings, User as UserIcon } from 'lucide-react';
import type { LikeAppCopy } from '../i18n/likeAppCopy';
import {
  APP_LANGUAGES,
  normalizeNotificationMessage,
  type LanguageCode,
  type LikeUser,
  type UserNotification,
} from '../utils/likeAppCore';

export type ActiveTab = 'home' | 'chat' | 'wallet' | 'calls' | 'profile' | 'admin';

interface TopHeaderProps {
  copy: LikeAppCopy;
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  unreadChatCount?: number;
  currentUser: LikeUser | null;
  onOpenAuth: () => void;
  onOpenSettings: () => void;
  onNavigateFromNotification?: (notification: UserNotification) => void;
}

export function TopHeader({
  copy,
  language,
  onLanguageChange,
  activeTab,
  onSelectTab,
  unreadChatCount = 0,
  currentUser,
  onOpenAuth,
  onOpenSettings,
  onNavigateFromNotification,
}: TopHeaderProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  // Strict 5-Tab Navigation: Home | Chat | Wallet | Calls | Profile
  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'home', label: copy.nav.home },
    { id: 'chat', label: copy.nav.chat },
    { id: 'wallet', label: copy.nav.wallet },
    { id: 'calls', label: copy.nav.calls },
    { id: 'profile', label: copy.nav.profile },
  ];

  // Bell = System Alerts only (exclude chat alerts; chat unread lives exclusively on Chat tab)
  const alertNotifications = currentUser
    ? currentUser.notifications.filter((n) => n.type !== 'chat')
    : [];
  const unreadAlertCount = alertNotifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!notifOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node)
      ) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [notifOpen]);

  const markNotificationsRead = async (notificationId?: string) => {
    if (!currentUser) return;
    if (!notificationId && unreadAlertCount === 0) return;
    await fetch('/api/users/notifications/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: currentUser.id, notificationId }),
    });
  };

  return (
    <header className="sticky top-0 z-40 bg-gradient-to-r from-[#0082FB] via-[#5F45FA] to-[#A033FF] text-white shadow-md shadow-[#0082FB]/15">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-1.5 px-3 sm:h-16 sm:gap-2 sm:px-6">
        {/* Left: LIKE — Talk & Feel Better */}
        <button
          type="button"
          aria-label="LIKE — Talk & Feel Better"
          onClick={() => onSelectTab('home')}
          className="flex items-center gap-1.5 text-left cursor-pointer focus-visible:outline-none shrink-0 sm:gap-2"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur-xs sm:h-9 sm:w-9">
            <Heart className="h-4 w-4 fill-white text-white sm:h-5 sm:w-5" aria-hidden="true" />
          </div>
          <div className="flex flex-col leading-none">
            <span className="text-[15px] font-black tracking-tight text-white sm:text-lg">
              {copy.brand}
            </span>
            <span className="mt-0.5 text-[8.5px] font-bold tracking-wide text-white/85 sm:text-[10px] whitespace-nowrap">
              Talk &amp; Feel Better
            </span>
          </div>
        </button>

        {/* Center Desktop: 5 Tabs Only (Home | Chat | Wallet | Calls | Profile) */}
        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            const showChatBadge = item.id === 'chat' && unreadChatCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`nav-tab-${item.id}`}
                onClick={() => onSelectTab(item.id)}
                className={`relative inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-[#0082FB] shadow-sm'
                    : 'text-white/90 hover:bg-white/15 hover:text-white'
                }`}
              >
                <span>{item.label}</span>
                {showChatBadge && (
                  <span
                    data-testid="chat-tab-unread-badge"
                    className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-black text-white tabular-nums"
                  >
                    {unreadChatCount > 99 ? '99+' : unreadChatCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: 12-Language switcher, Bell icon (Alerts only), Settings icon, Login */}
        <div className="flex items-center gap-1 shrink-0 sm:gap-2">
          <div className="relative flex items-center">
            <Globe
              className="pointer-events-none absolute left-1.5 h-3.5 w-3.5 text-white/90 sm:left-2"
              aria-hidden="true"
            />
            <select
              data-testid="header-language-select"
              aria-label="Select Language"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as LanguageCode)}
              className="min-h-[32px] max-w-[68px] rounded-xl bg-white/20 pl-6 pr-1 py-1 text-[11px] font-extrabold text-white outline-none hover:bg-white/25 cursor-pointer sm:min-h-[34px] sm:max-w-[134px] sm:pl-7 sm:pr-2 sm:text-xs"
            >
              {APP_LANGUAGES.map((lang) => (
                <option
                  key={lang.code}
                  value={lang.code}
                  className="bg-white text-slate-900 font-bold"
                >
                  {lang.nativeLabel}
                </option>
              ))}
            </select>
          </div>

          <div ref={popoverRef} className="relative">
            <button
              type="button"
              data-testid="header-bell-btn"
              aria-label="Notifications"
              onClick={() => {
                if (!currentUser) {
                  onOpenAuth();
                  return;
                }
                setNotifOpen((prev) => !prev);
              }}
              className="relative inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/15 text-white hover:bg-white/25 cursor-pointer sm:h-9 sm:w-9"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadAlertCount > 0 && (
                <span
                  data-testid="bell-unread-dot"
                  className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-black text-white tabular-nums shadow-xs ring-2 ring-white/80"
                >
                  {unreadAlertCount}
                </span>
              )}
            </button>

            {notifOpen && currentUser && (
              <div
                data-testid="header-notifications-popover"
                className="absolute right-0 mt-2 w-72 overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-xl sm:w-80"
              >
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <span className="text-xs font-extrabold text-slate-900">
                    {copy.profile.notificationsTitle}
                  </span>
                  {unreadAlertCount > 0 && (
                    <button
                      type="button"
                      onClick={() => void markNotificationsRead()}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0082FB] hover:underline cursor-pointer"
                    >
                      <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Mark read</span>
                    </button>
                  )}
                </div>

                <div className="max-h-72 overflow-y-auto p-2 space-y-1">
                  {alertNotifications.length === 0 ? (
                    <p className="py-6 text-center text-xs font-medium text-slate-500">
                      No notifications yet
                    </p>
                  ) : (
                    alertNotifications.slice(0, 12).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        data-testid={`notification-item-${n.id}`}
                        onClick={() => {
                          setNotifOpen(false);
                          void markNotificationsRead(n.id);
                          onNavigateFromNotification?.(n);
                        }}
                        className={`w-full rounded-xl px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                          n.read
                            ? 'text-slate-600 hover:bg-slate-50'
                            : 'bg-[#0082FB]/8 font-semibold text-slate-900 hover:bg-[#0082FB]/15'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-slate-900 truncate">
                            {n.title}
                          </span>
                          {!n.read && (
                            <span className="h-2 w-2 shrink-0 rounded-full bg-rose-500" />
                          )}
                        </div>
                        <p className="mt-0.5 text-slate-600">
                          {normalizeNotificationMessage(n.message)}
                        </p>
                        <p className="mt-0.5 text-[10px] text-slate-400">
                          {new Date(n.createdAtMs).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            data-testid="header-settings-btn"
            aria-label="Settings"
            onClick={() => {
              if (!currentUser) {
                onOpenAuth();
                return;
              }
              onOpenSettings();
            }}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/15 text-white hover:bg-white/25 cursor-pointer sm:h-9 sm:w-9"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
          </button>

          {!currentUser && (
            <button
              type="button"
              data-testid="navbar-login-btn"
              onClick={onOpenAuth}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-white px-2 py-1 text-[11px] font-extrabold text-[#0082FB] whitespace-nowrap shrink-0 shadow-xs hover:bg-slate-50 cursor-pointer sm:min-h-[36px] sm:gap-1.5 sm:px-3.5 sm:py-1.5 sm:text-xs"
            >
              <UserIcon className="hidden h-3.5 w-3.5 sm:inline-block" aria-hidden="true" />
              <span>{copy.nav.signIn}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
