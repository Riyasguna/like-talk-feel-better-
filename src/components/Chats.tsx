import { MessageCircle } from 'lucide-react';
import type { LikeAppCopy } from '../i18n/likeAppCopy';
import {
  getUniqueOnlineListeners,
  type DirectChatRecord,
  type LanguageCode,
  type LikeUser,
  type ListenerApplication,
} from '../utils/likeAppCore';

interface ChatsProps {
  copy: LikeAppCopy;
  language: LanguageCode;
  currentUser: LikeUser | null;
  users: LikeUser[];
  listeners: ListenerApplication[];
  chats: DirectChatRecord[];
  onOpenChat: (listener: ListenerApplication, existingChat?: DirectChatRecord) => void;
  onOpenAuth: () => void;
}

export function Chats({
  copy,
  language,
  currentUser,
  users,
  listeners,
  chats,
  onOpenChat,
  onOpenAuth,
}: ChatsProps) {
  if (!currentUser) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0082FB]/10 text-[#0082FB]">
          <MessageCircle className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="text-lg font-black text-slate-900">{copy.chat.tabTitle}</h1>
        <p className="text-xs text-slate-500">{copy.chat.tabSubtitle}</p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-6 text-xs font-extrabold text-white cursor-pointer"
        >
          {copy.nav.signIn}
        </button>
      </div>
    );
  }

  const userById = new Map(users.map((u) => [u.id, u]));
  const listenerById = new Map(listeners.map((l) => [l.id, l]));
  const myChats = chats
    .filter(
      (c) =>
        c.userId === currentUser.id || c.listenerUserId === currentUser.id,
    )
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs);

  const onlineSameLangHosts = getUniqueOnlineListeners(
    listeners,
    users,
    currentUser.id,
    Date.now(),
    language,
  );

  return (
    <div data-testid="chats-tab-view" className="space-y-5">
      {/* Dark Blue-Purple Banner */}
      <section className="rounded-3xl bg-gradient-to-br from-[#0F172A] via-[#1B124A] to-[#2B1055] p-5 text-white shadow-lg sm:p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-white">
            <MessageCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-black text-white">{copy.chat.tabTitle}</h1>
            <p className="mt-0.5 text-xs font-medium text-blue-200">
              {copy.chat.tabSubtitle}
            </p>
          </div>
        </div>
      </section>

      {/* Active Conversations */}
      <section className="space-y-3">
        <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-600">
          {copy.chat.conversationsHeading}
        </h2>

        {myChats.length === 0 ? (
          <div
            data-testid="chats-empty-state"
            className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs font-semibold text-slate-500"
          >
            {copy.chat.noChatsYet}
          </div>
        ) : (
          <div className="space-y-2.5">
            {myChats.map((chat) => {
              const listener = listenerById.get(chat.listenerId);
              if (!listener) return null;
              const isViewerListener = chat.listenerUserId === currentUser.id;
              const partnerUser = isViewerListener
                ? userById.get(chat.userId)
                : userById.get(chat.listenerUserId);
              const partnerName = isViewerListener
                ? partnerUser?.name || 'User'
                : listener.fullName;
              const partnerPhoto = isViewerListener
                ? partnerUser?.photoUrl || ''
                : listener.profilePhotoUrl;
              const isPartnerOnline = isViewerListener
                ? partnerUser?.isOnline === true
                : Boolean(listener.isLive && partnerUser?.isOnline === true);
              const unread = isViewerListener
                ? chat.unreadByListener ?? 0
                : chat.unreadByUser ?? 0;
              const lastMsg = chat.messages[chat.messages.length - 1];

              return (
                <button
                  key={chat.id}
                  type="button"
                  data-testid={`chat-thread-${chat.id}`}
                  onClick={() => onOpenChat(listener, chat)}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-xs transition-colors hover:border-[#0082FB]/40 cursor-pointer"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="relative shrink-0">
                      {partnerPhoto ? (
                        <img
                          src={partnerPhoto}
                          alt={partnerName}
                          className="h-12 w-12 rounded-2xl border border-slate-200 object-cover"
                        />
                      ) : (
                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0082FB] to-[#A033FF] text-sm font-black text-white">
                          {partnerName.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white ${
                          isPartnerOnline ? 'bg-emerald-500' : 'bg-slate-400'
                        }`}
                      />
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-extrabold text-slate-900">
                          {partnerName}
                        </p>
                        <span
                          className={`text-[10px] font-bold ${
                            isPartnerOnline ? 'text-emerald-600' : 'text-slate-400'
                          }`}
                        >
                          {isPartnerOnline ? copy.home.onlineBadge : copy.home.offline}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {lastMsg?.text || copy.chat.startChat}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1">
                    {lastMsg && (
                      <span className="text-[10px] font-semibold text-slate-400 tabular-nums">
                        {new Date(lastMsg.timestampMs).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    )}
                    {unread > 0 && (
                      <span
                        data-testid={`chat-thread-unread-${chat.id}`}
                        className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1.5 text-[10px] font-black text-white tabular-nums"
                      >
                        {unread}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Quick Start Chat with Same-Language Online Hosts */}
      {onlineSameLangHosts.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-600">
            {copy.chat.onlineHostsHeading}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {onlineSameLangHosts.map((host) => (
              <div
                key={host.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="relative shrink-0">
                    {host.profilePhotoUrl ? (
                      <img
                        src={host.profilePhotoUrl}
                        alt={host.fullName}
                        className="h-11 w-11 rounded-xl border border-slate-200 object-cover"
                      />
                    ) : (
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#0082FB] to-[#A033FF] text-xs font-black text-white">
                        {host.fullName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-500" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold text-slate-900">
                      {host.fullName}
                    </p>
                    <p className="truncate text-[11px] font-semibold text-emerald-600">
                      ● {copy.home.onlineBadge} · {host.language}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  data-testid={`chats-tab-start-${host.id}`}
                  onClick={() => onOpenChat(host)}
                  className="shrink-0 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-3.5 py-2 text-xs font-extrabold text-white cursor-pointer"
                >
                  {copy.chat.messageHost}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
