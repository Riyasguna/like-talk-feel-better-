import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Ban,
  Flag,
  Gift,
  Headphones,
  MessageCircle,
  Send,
  ShieldAlert,
  Wallet,
  X,
} from 'lucide-react';
import type { LikeAppCopy } from '../i18n/likeAppCopy';
import {
  CHAT_FREE_MESSAGE_LIMIT,
  CHAT_PAID_MESSAGE_PRICE_RS,
  PAID_CHAT_OVER_NOTICE,
  PHONE_BLOCK_POPUP_MESSAGE,
  WALLET_LOW_CHAT_MESSAGE,
  WALLET_LOW_GIFT_MESSAGE,
  validateMessageSafety,
} from '../utils/chatAndSafety';
import { syncChatDoc, recordChatEarningDoc } from '../utils/firebaseData';
import {
  VIRTUAL_GIFTS,
  formatRs,
  type ChatEarningRecord,
  type DirectChatMessage,
  type DirectChatRecord,
  type LikeAppState,
  type LikeUser,
  type ListenerApplication,
} from '../utils/likeAppCore';

export interface ChatTypingEvent {
  type: 'chat:typing';
  chatId: string;
  fromUserId: string;
  toUserId: string;
  isTyping: boolean;
}

interface ChatModalProps {
  open: boolean;
  copy: LikeAppCopy;
  currentUser: LikeUser;
  userAccount: LikeUser;
  listener: ListenerApplication;
  listenerUserOnline?: boolean;
  chat: DirectChatRecord | null;
  onClose: () => void;
  onOpenWallet: () => void;
  onStartCall: (listener: ListenerApplication, callType: 'audio' | 'video') => void;
  onOpenReport: (reportedId: string, reportedName: string) => void;
  onBlockPeer: (targetUserId: string, targetName: string) => Promise<void>;
  onStateSynced: (state: LikeAppState) => void;
  sendChatTyping?: (msg: Omit<ChatTypingEvent, 'type'>) => void;
  subscribeChatTyping?: (handler: (msg: ChatTypingEvent) => void) => () => void;
}

export function ChatModal({
  open,
  copy,
  currentUser,
  userAccount,
  listener,
  listenerUserOnline = true,
  chat,
  onClose,
  onOpenWallet,
  onStartCall,
  onOpenReport,
  onBlockPeer,
  onStateSynced,
  sendChatTyping,
  subscribeChatTyping,
}: ChatModalProps) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [giftSheetOpen, setGiftSheetOpen] = useState(false);
  const [giftError, setGiftError] = useState<string | null>(null);
  const [safetyPopupMsg, setSafetyPopupMsg] = useState<string | null>(null);
  const [lowBalanceOpen, setLowBalanceOpen] = useState(false);
  const [blockConfirmOpen, setBlockConfirmOpen] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [overNoticeAcked, setOverNoticeAcked] = useState(false);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const typingStopTimerRef = useRef<number | null>(null);
  const lastTypingEmitRef = useRef<number>(0);

  const isListenerSender = currentUser.id === listener.userId;
  const freeUsed = chat?.freeChatCount ?? 0;
  const freeLeft = Math.max(0, CHAT_FREE_MESSAGE_LIMIT - freeUsed);
  const messages = chat?.messages ?? [];
  const chatId = chat?.id || `${userAccount.id}__${listener.id}`;
  const partnerUserId = isListenerSender ? userAccount.id : listener.userId;
  const partnerName = isListenerSender ? userAccount.name : listener.fullName;
  const partnerPhoto = isListenerSender
    ? userAccount.photoUrl || ''
    : listener.profilePhotoUrl;
  const isPartnerOnline = isListenerSender
    ? userAccount.isOnline === true
    : Boolean(listener.isLive && listenerUserOnline);

  // Mark thread read on open & when incoming messages arrive while modal is open
  useEffect(() => {
    if (!open || !chat?.id) return;
    const myUnread = isListenerSender
      ? chat.unreadByListener ?? 0
      : chat.unreadByUser ?? 0;
    if (myUnread <= 0) return;

    void fetch('/api/chats/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chatId: chat.id, readerUserId: currentUser.id }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { state?: LikeAppState } | null) => {
        if (d?.state) onStateSynced(d.state);
      })
      .catch(() => {});
  }, [
    open,
    chat?.id,
    chat?.unreadByUser,
    chat?.unreadByListener,
    isListenerSender,
    currentUser.id,
    onStateSynced,
  ]);

  // Show "Free messages over. Rs.1.50 per message will be deducted" ONCE per chat
  const overNoticeKey = `like_chat_paid_notice_seen_${chatId}`;
  const alreadySawOverNotice = (() => {
    if (overNoticeAcked) return true;
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem(overNoticeKey) === '1';
    } catch {
      return false;
    }
  })();
  const showPaidOverNoticeOnce =
    !isListenerSender &&
    freeLeft === 0 &&
    (chat?.paidChatCount ?? 0) === 0 &&
    !alreadySawOverNotice;

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, messages.length, partnerTyping]);

  // Listen for live WebSocket typing status from partner
  useEffect(() => {
    if (!open || !subscribeChatTyping) {
      setPartnerTyping(false);
      return;
    }
    let clearTimer: number | null = null;
    const unsub = subscribeChatTyping((ev) => {
      if (ev.chatId !== chatId || ev.fromUserId !== partnerUserId) return;
      setPartnerTyping(ev.isTyping);
      if (clearTimer !== null) window.clearTimeout(clearTimer);
      if (ev.isTyping) {
        clearTimer = window.setTimeout(() => setPartnerTyping(false), 3000);
      }
    });
    return () => {
      unsub();
      if (clearTimer !== null) window.clearTimeout(clearTimer);
      setPartnerTyping(false);
    };
  }, [open, chatId, partnerUserId, subscribeChatTyping]);

  // Clear typing signal on close/unmount
  useEffect(() => {
    return () => {
      if (typingStopTimerRef.current !== null) {
        window.clearTimeout(typingStopTimerRef.current);
      }
    };
  }, []);

  if (!open) return null;

  const emitTyping = (isTyping: boolean) => {
    if (!sendChatTyping) return;
    sendChatTyping({
      chatId,
      fromUserId: currentUser.id,
      toUserId: partnerUserId,
      isTyping,
    });
  };

  const handleDraftChange = (val: string) => {
    setDraft(val);
    setErrorBanner(null);
    const now = Date.now();
    if (val.trim()) {
      if (now - lastTypingEmitRef.current > 750) {
        lastTypingEmitRef.current = now;
        emitTyping(true);
      }
      if (typingStopTimerRef.current !== null) {
        window.clearTimeout(typingStopTimerRef.current);
      }
      typingStopTimerRef.current = window.setTimeout(() => {
        emitTyping(false);
      }, 1800);
    } else {
      emitTyping(false);
    }
  };

  const sendToServer = async (textToSend: string) => {
    if (sending) return;
    setSending(true);
    setErrorBanner(null);
    emitTyping(false);
    try {
      const res = await fetch('/api/chats/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderId: currentUser.id,
          userId: userAccount.id,
          listenerId: listener.id,
          text: textToSend,
          confirmPaid: true,
        }),
      });
      const data = (await res.json()) as {
        code?: string;
        error?: string;
        chat?: DirectChatRecord;
        message?: DirectChatMessage;
        earning?: ChatEarningRecord | null;
        state?: LikeAppState;
      };

      if (!res.ok) {
        if (data.code === 'SAFETY_BLOCKED') {
          setSafetyPopupMsg(data.error || PHONE_BLOCK_POPUP_MESSAGE);
          return;
        }
        if (data.code === 'INSUFFICIENT_BALANCE') {
          if (userAccount.balanceRs <= 0) {
            setLowBalanceOpen(true);
          } else {
            setErrorBanner(copy.chat.walletLowChatError || WALLET_LOW_CHAT_MESSAGE);
          }
          return;
        }
        setErrorBanner(data.error || 'Could not send message.');
        return;
      }

      if (freeLeft === 0 && !isListenerSender) {
        setOverNoticeAcked(true);
        try {
          window.localStorage.setItem(overNoticeKey, '1');
        } catch {
          // Ignore storage quota error
        }
      }

      setDraft('');
      setLowBalanceOpen(false);
      if (data.state) {
        onStateSynced(data.state);
      }
      if (data.chat && data.message) {
        void syncChatDoc({
          chatId: data.chat.id,
          userId: data.chat.userId,
          listenerId: data.chat.listenerId,
          listenerUserId: data.chat.listenerUserId,
          freeChatCount: data.chat.freeChatCount,
          paidChatCount: data.chat.paidChatCount,
          messageId: data.message.id,
          senderId: data.message.senderId,
          senderRole: data.message.senderRole,
          text: data.message.text,
          isFree: data.message.isFree,
          priceRs: data.message.priceRs,
        });
      }
      if (data.earning) {
        void recordChatEarningDoc({
          earningId: data.earning.id,
          chatId: data.earning.chatId,
          userId: data.earning.userId,
          listenerId: data.earning.listenerId,
          messageId: data.earning.messageId,
          amountRs: data.earning.amountRs,
          listenerEarnedRs: data.earning.listenerEarnedRs,
          adminCommissionRs: data.earning.adminCommissionRs,
          listenerPercent: data.earning.listenerPercent,
          adminPercent: data.earning.adminPercent,
        });
      }
    } catch {
      setErrorBanner('Network error while sending message.');
    } finally {
      setSending(false);
    }
  };

  const handleSendGift = async (giftId: string, priceRs: number) => {
    if (sending) return;
    setGiftError(null);

    if (currentUser.id === listener.userId) {
      setGiftError('You cannot send a gift to yourself.');
      return;
    }

    if (currentUser.balanceRs < priceRs) {
      setGiftError(copy.chat.walletLowGiftError || WALLET_LOW_GIFT_MESSAGE);
      return;
    }

    setSending(true);
    try {
      const res = await fetch('/api/chats/gift', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderId: currentUser.id,
          userId: userAccount.id,
          listenerId: listener.id,
          giftId,
        }),
      });
      const data = (await res.json()) as {
        code?: string;
        error?: string;
        chat?: DirectChatRecord;
        message?: DirectChatMessage;
        earning?: ChatEarningRecord | null;
        state?: LikeAppState;
      };
      if (!res.ok) {
        setGiftError(data.error || copy.chat.walletLowGiftError || WALLET_LOW_GIFT_MESSAGE);
        return;
      }
      setGiftSheetOpen(false);
      if (data.state) {
        onStateSynced(data.state);
      }
      if (data.chat && data.message) {
        void syncChatDoc({
          chatId: data.chat.id,
          userId: data.chat.userId,
          listenerId: data.chat.listenerId,
          listenerUserId: data.chat.listenerUserId,
          freeChatCount: data.chat.freeChatCount,
          paidChatCount: data.chat.paidChatCount,
          messageId: data.message.id,
          senderId: data.message.senderId,
          senderRole: data.message.senderRole,
          text: data.message.text,
          isFree: false,
          priceRs: data.message.priceRs,
        });
      }
      if (data.earning) {
        void recordChatEarningDoc({
          earningId: data.earning.id,
          chatId: data.earning.chatId,
          userId: data.earning.userId,
          listenerId: data.earning.listenerId,
          messageId: data.earning.messageId,
          amountRs: data.earning.amountRs,
          listenerEarnedRs: data.earning.listenerEarnedRs,
          adminCommissionRs: data.earning.adminCommissionRs,
          listenerPercent: data.earning.listenerPercent,
          adminPercent: data.earning.adminPercent,
        });
      }
    } catch {
      setGiftError('Network error sending gift.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;

    // Check number & keyword block BEFORE sending and BEFORE deducting wallet
    const safety = validateMessageSafety(trimmed);
    if (!safety.allowed) {
      setSafetyPopupMsg(safety.popupMessage || PHONE_BLOCK_POPUP_MESSAGE);
      return;
    }

    // Paid chat check (auto-deduct ₹1.50/msg with NO confirmation popup!)
    if (!isListenerSender && freeLeft <= 0) {
      if (userAccount.balanceRs <= 0) {
        setLowBalanceOpen(true);
        return;
      }
      if (userAccount.balanceRs < CHAT_PAID_MESSAGE_PRICE_RS) {
        // e.g. Rs.0.50 left after Rs.2 -> Rs.1.50 message
        setErrorBanner(copy.chat.walletLowChatError || WALLET_LOW_CHAT_MESSAGE);
        return;
      }
    }

    void sendToServer(trimmed);
  };

  return (
    <div
      data-testid="chat-modal"
      role="dialog"
      aria-modal="true"
      aria-label={`Chat with ${partnerName}`}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/65 p-0 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div className="relative flex h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:h-[650px] sm:rounded-3xl">
        {/* Top Bar: Partner Photo + Name + Green Dot Online */}
        <div className="bg-gradient-to-r from-[#0F172A] via-[#1B124A] to-[#2B1055] px-4 py-3.5 text-white">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-3">
              <div className="relative shrink-0">
                {partnerPhoto ? (
                  <img
                    src={partnerPhoto}
                    alt={partnerName}
                    className="h-10 w-10 rounded-xl border border-white/20 object-cover"
                  />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#0082FB] to-[#A033FF] text-xs font-black text-white">
                    {partnerName.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <span
                  data-testid="chat-header-online-dot"
                  className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#1B124A] ${
                    isPartnerOnline ? 'bg-emerald-500' : 'bg-slate-400'
                  }`}
                />
              </div>

              <div className="min-w-0">
                <h2 className="truncate text-sm font-extrabold text-white">
                  {partnerName}
                </h2>
                <p
                  data-testid="chat-header-status"
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300"
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isPartnerOnline ? 'bg-emerald-400' : 'bg-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span className={isPartnerOnline ? 'text-emerald-300' : 'text-slate-300'}>
                    {isPartnerOnline ? copy.home.onlineBadge : copy.home.offline}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                data-testid="chat-report-btn"
                onClick={() => onOpenReport(partnerUserId, partnerName)}
                title="Report"
                aria-label={`Report ${partnerName}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-amber-300 hover:bg-white/20 cursor-pointer"
              >
                <Flag className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                data-testid="chat-block-btn"
                onClick={() => setBlockConfirmOpen(true)}
                title="Block"
                aria-label={`Block ${partnerName}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-rose-300 hover:bg-white/20 cursor-pointer"
              >
                <Ban className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                data-testid="chat-close-btn"
                onClick={() => {
                  emitTyping(false);
                  onClose();
                }}
                aria-label="Close chat"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 text-white hover:bg-white/25 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Status Strip: Free Left + Rs.1.50/msg */}
          <div
            data-testid="chat-pricing-bar"
            className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-bold tabular-nums"
          >
            <span data-testid="chat-free-left" className="text-emerald-300">
              {copy.chat.freeLeftLabel}: {freeLeft}/{CHAT_FREE_MESSAGE_LIMIT}
            </span>
            <span data-testid="chat-wallet-balance" className="text-blue-200">
              {copy.chat.walletBalanceLabel}: ₹{formatRs(userAccount.balanceRs)}
            </span>
            <span data-testid="chat-price-per-msg" className="text-purple-200">
              ₹1.50/msg
            </span>
          </div>
        </div>

        {/* One-time notice when Free messages finish */}
        {showPaidOverNoticeOnce && (
          <div
            data-testid="chat-paid-over-notice"
            className="flex items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-[11px] font-bold text-amber-800"
          >
            <span>{copy.chat.freeMessagesOverNotice || PAID_CHAT_OVER_NOTICE}</span>
            <button
              type="button"
              onClick={() => {
                setOverNoticeAcked(true);
                try {
                  window.localStorage.setItem(overNoticeKey, '1');
                } catch {
                  // Ignore
                }
              }}
              className="text-amber-700 hover:text-amber-900 cursor-pointer"
              aria-label="Dismiss notice"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Message List (Left: White, Right: Blue-Purple) */}
        <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center px-4">
              <MessageCircle className="h-10 w-10 text-[#0082FB]" aria-hidden="true" />
              <p className="mt-3 text-sm font-extrabold text-slate-900">
                {partnerName}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {copy.chat.tabSubtitle}
              </p>
            </div>
          ) : (
            messages.map((m) => {
              const isMine = m.senderId === currentUser.id;
              const isGift = m.kind === 'gift';
              return (
                <div
                  key={m.id}
                  data-testid={`chat-msg-${m.id}`}
                  className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs shadow-xs ${
                      isMine
                        ? 'bg-gradient-to-r from-[#0082FB] to-[#A033FF] text-white'
                        : 'border border-slate-200 bg-white text-slate-900'
                    }`}
                  >
                    {isGift ? (
                      <div className="flex items-center gap-2.5">
                        <span className="text-2xl leading-none" aria-hidden="true">
                          {m.giftEmoji || '🎁'}
                        </span>
                        <div>
                          <p className="font-extrabold">
                            {m.giftName || 'Gift'} · {m.giftCoins ?? m.priceRs} {copy.chat.coinsLabel}
                          </p>
                          <p className={`text-[10px] font-semibold ${isMine ? 'text-white/80' : 'text-slate-500'}`}>
                            ₹{formatRs(m.priceRs)}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <p className="whitespace-pre-wrap break-words font-medium leading-relaxed">
                        {m.text}
                      </p>
                    )}

                    <div className="mt-1 flex items-center justify-end gap-1.5 text-[10px] font-extrabold">
                      {!isGift &&
                        (m.isFree ? (
                          freeLeft > 0 && m.senderRole === 'user' ? (
                            <span
                              data-testid="chat-msg-free-label"
                              className="rounded bg-emerald-500 px-1.5 py-0.5 text-[9px] font-black text-white"
                            >
                              {copy.chat.freeTag}
                            </span>
                          ) : null
                        ) : (
                          <span
                            data-testid="chat-msg-paid-label"
                            className={`rounded px-1.5 py-0.5 text-[9px] font-black ${
                              isMine
                                ? 'bg-white/20 text-white'
                                : 'bg-purple-100 text-[#A033FF]'
                            }`}
                          >
                            ₹{formatRs(m.priceRs || CHAT_PAID_MESSAGE_PRICE_RS)}
                          </span>
                        ))}
                      <span className={isMine ? 'text-white/75' : 'text-slate-400'}>
                        {new Date(m.timestampMs).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}

          {/* Live 3-dot Typing Indicator */}
          {partnerTyping && (
            <div
              data-testid="chat-typing-indicator"
              className="flex items-start"
            >
              <div className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 shadow-xs">
                <span>
                  {partnerName} {copy.chat.isTyping}
                </span>
                <span className="inline-flex items-center gap-1" aria-hidden="true">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#0082FB] [animation-delay:0ms]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#6344F5] [animation-delay:150ms]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#A033FF] [animation-delay:300ms]" />
                </span>
              </div>
            </div>
          )}

          <div ref={listEndRef} />
        </div>

        {/* Inline Error / Low-Balance Warning (for > ₹0 & < ₹1.50 edge case) */}
        {errorBanner && (
          <div
            data-testid="chat-error-banner"
            className="flex items-center justify-between gap-2 border-t border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700"
          >
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenWallet();
              }}
              className="shrink-0 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-extrabold text-white cursor-pointer"
            >
              {copy.chat.rechargeBtn}
            </button>
          </div>
        )}

        {/* Inline Gift Bottom Sheet (NO popup dialog) */}
        {giftSheetOpen && (
          <div
            data-testid="chat-gift-bottom-sheet"
            className="border-t border-slate-200 bg-white px-4 py-3 shadow-lg"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-extrabold text-slate-900">
                {copy.chat.giftsTitle}
              </p>
              <button
                type="button"
                onClick={() => {
                  setGiftSheetOpen(false);
                  setGiftError(null);
                }}
                aria-label="Close gifts"
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {giftError && (
              <div
                data-testid="chat-gift-error"
                className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-bold text-rose-700"
              >
                <span>{giftError}</span>
                <button
                  type="button"
                  onClick={() => {
                    setGiftSheetOpen(false);
                    onClose();
                    onOpenWallet();
                  }}
                  className="rounded-lg bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold text-white cursor-pointer"
                >
                  {copy.chat.rechargeBtn}
                </button>
              </div>
            )}

            <div className="mt-2.5 grid grid-cols-5 gap-2">
              {VIRTUAL_GIFTS.map((gift) => (
                <button
                  key={gift.id}
                  type="button"
                  data-testid={`gift-option-${gift.id}`}
                  disabled={sending}
                  onClick={() => void handleSendGift(gift.id, gift.priceRs)}
                  className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 px-1.5 py-2.5 text-center transition-colors hover:border-[#A033FF]/50 hover:bg-[#A033FF]/5 cursor-pointer disabled:opacity-50"
                >
                  <span className="text-2xl leading-none" aria-hidden="true">
                    {gift.emoji}
                  </span>
                  <span className="mt-1.5 text-[11px] font-extrabold text-slate-900 truncate max-w-full">
                    {gift.nameEn}
                  </span>
                  <span className="mt-0.5 text-[10px] font-black text-[#A033FF] tabular-nums">
                    ₹{gift.coins}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Composer + Gift Button + Small Wallet Balance Directly Below */}
        <div className="border-t border-slate-200 bg-white px-3 pt-2.5 pb-2">
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <button
              type="button"
              data-testid="chat-gift-btn"
              onClick={() => {
                setGiftError(null);
                setGiftSheetOpen((prev) => !prev);
              }}
              aria-label={copy.chat.sendGift}
              title={copy.chat.sendGift}
              className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                giftSheetOpen
                  ? 'border-[#A033FF] bg-[#A033FF]/10 text-[#A033FF]'
                  : 'border-slate-200 bg-slate-50 text-[#A033FF] hover:bg-slate-100'
              }`}
            >
              <Gift className="h-5 w-5" aria-hidden="true" />
            </button>

            <input
              type="text"
              data-testid="chat-message-input"
              value={draft}
              onChange={(e) => handleDraftChange(e.target.value)}
              placeholder={copy.chat.inputPlaceholder}
              className="h-11 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-[#0082FB] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              data-testid="chat-send-btn"
              disabled={sending || !draft.trim()}
              aria-label="Send message"
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-4 text-xs font-extrabold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>

          {/* Small Wallet Balance directly below typing box */}
          <div className="mt-1.5 flex items-center justify-between px-1 text-[11px] font-bold text-slate-500 tabular-nums">
            <span data-testid="chat-footer-wallet-balance">
              {copy.chat.walletBalanceLabel}: ₹{formatRs(currentUser.balanceRs)}
            </span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenWallet();
              }}
              className="font-extrabold text-[#0082FB] hover:underline cursor-pointer"
            >
              + {copy.chat.rechargeBtn}
            </button>
          </div>
        </div>
      </div>

      {/* Safety Number Block Popup */}
      {safetyPopupMsg && (
        <div
          data-testid="chat-safety-block-popup"
          role="alertdialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/70 p-4"
        >
          <div className="w-full max-w-sm rounded-3xl border border-rose-200 bg-white p-5 text-center shadow-2xl space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <h3 className="text-base font-black text-slate-900">Safety Notice</h3>
            <p className="text-xs font-semibold leading-relaxed text-slate-700">
              {safetyPopupMsg}
            </p>
            <button
              type="button"
              data-testid="chat-safety-popup-ok"
              onClick={() => setSafetyPopupMsg(null)}
              className="min-h-[42px] w-full rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] text-xs font-extrabold text-white cursor-pointer"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {/* Popup ONLY when Wallet Balance == 0 */}
      {lowBalanceOpen && (
        <div
          data-testid="chat-recharge-or-call-popup"
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/70 p-4"
        >
          <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-5 text-center shadow-2xl space-y-4">
            <h3 className="text-lg font-black text-slate-900">
              {copy.chat.lowBalancePopupTitle}
            </h3>
            <p className="text-xs text-slate-600">
              {copy.chat.lowBalancePopupBody}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="chat-popup-recharge-btn"
                onClick={() => {
                  setLowBalanceOpen(false);
                  onClose();
                  onOpenWallet();
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] text-xs font-extrabold text-white cursor-pointer"
              >
                <Wallet className="h-4 w-4" aria-hidden="true" />
                <span>{copy.chat.rechargeBtn}</span>
              </button>
              <button
                type="button"
                data-testid="chat-popup-call-btn"
                onClick={() => {
                  setLowBalanceOpen(false);
                  onClose();
                  onStartCall(listener, 'audio');
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#0082FB]/30 bg-[#0082FB]/10 text-xs font-extrabold text-[#0082FB] cursor-pointer"
              >
                <Headphones className="h-4 w-4" aria-hidden="true" />
                <span>{copy.chat.callBtn}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => setLowBalanceOpen(false)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Block Confirm Popup */}
      {blockConfirmOpen && (
        <div
          data-testid="chat-block-confirm-popup"
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/70 p-4"
        >
          <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-5 text-center shadow-2xl space-y-4">
            <h3 className="text-base font-black text-slate-900">
              Block {partnerName}?
            </h3>
            <p className="text-xs text-slate-600">
              You will no longer see calls or chat messages from {partnerName}. No notification is sent to them.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setBlockConfirmOpen(false)}
                className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 text-xs font-extrabold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="chat-confirm-block-btn"
                onClick={async () => {
                  setBlockConfirmOpen(false);
                  await onBlockPeer(partnerUserId, partnerName);
                  onClose();
                }}
                className="min-h-[42px] rounded-xl bg-rose-600 text-xs font-extrabold text-white cursor-pointer"
              >
                Block
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
