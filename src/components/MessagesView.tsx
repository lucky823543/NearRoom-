import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  CheckCheck,
  ExternalLink,
  MessageSquare,
  Phone,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {useLanguage} from '../i18n/LanguageContext';
import {ChatMessage, ChatThread, FIELD_LIMITS, RoomListing, UserProfile} from '../types';

interface MessagesViewProps {
  userProfile: UserProfile | null;
  chats: ChatThread[];
  rooms?: RoomListing[];
  activeChatId: string | null;
  messages: ChatMessage[];
  onSelectChat: (chatId: string | null) => void;
  onOpenRoom?: (room: RoomListing) => void;
  onSendMessage: (chatId: string, text: string) => Promise<void>;
  onRequireAuth: () => void;
}

const QUICK_PROMPTS = [
  'Is this room still available for immediate move-in?',
  'Are WiFi and power backup included in the rent?',
  'Can I schedule a visit today or tomorrow?',
  'What is the lock-in period and deposit refund rule?',
];

const AVATAR_TONES = [
  'bg-teal-600 text-white',
  'bg-emerald-600 text-white',
  'bg-cyan-700 text-white',
  'bg-indigo-600 text-white',
  'bg-amber-600 text-white',
  'bg-rose-600 text-white',
];

function parseTimestamp(ts: unknown): Date | null {
  if (!ts) return null;
  if (ts instanceof Date) return Number.isNaN(ts.getTime()) ? null : ts;
  if (typeof ts === 'object' && ts !== null) {
    const maybe = ts as {toDate?: () => Date; seconds?: number};
    if (typeof maybe.toDate === 'function') {
      const d = maybe.toDate();
      return Number.isNaN(d.getTime()) ? null : d;
    }
    if (typeof maybe.seconds === 'number') {
      const d = new Date(maybe.seconds * 1000);
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }
  if (typeof ts === 'string' || typeof ts === 'number') {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function formatMessageTime(ts: unknown): string {
  const d = parseTimestamp(ts);
  if (!d) return 'Just now';
  return d.toLocaleTimeString('en-IN', {hour: 'numeric', minute: '2-digit'});
}

function getDayKey(ts: unknown): string {
  const d = parseTimestamp(ts);
  if (!d) return 'today';
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function formatDayChip(ts: unknown): string {
  const d = parseTimestamp(ts);
  if (!d) return 'Today';
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  const yestKey = `${yest.getFullYear()}-${yest.getMonth()}-${yest.getDate()}`;
  const targetKey = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  if (targetKey === todayKey) return 'Today';
  if (targetKey === yestKey) return 'Yesterday';
  return d.toLocaleDateString('en-IN', {day: 'numeric', month: 'short', year: 'numeric'});
}

function formatThreadTime(ts: unknown): string {
  const d = parseTimestamp(ts);
  if (!d) return '';
  const chip = formatDayChip(ts);
  if (chip === 'Today') {
    return d.toLocaleTimeString('en-IN', {hour: 'numeric', minute: '2-digit'});
  }
  if (chip === 'Yesterday') return 'Yesterday';
  return d.toLocaleDateString('en-IN', {day: 'numeric', month: 'short'});
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'NR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getAvatarTone(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash + name.charCodeAt(i)) % AVATAR_TONES.length;
  }
  return AVATAR_TONES[hash];
}

export const MessagesView: React.FC<MessagesViewProps> = ({
  userProfile,
  chats,
  rooms = [],
  activeChatId,
  messages,
  onSelectChat,
  onOpenRoom,
  onSendMessage,
  onRequireAuth,
}) => {
  const {t} = useLanguage();
  const [draft, setDraft] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showQuickReplies, setShowQuickReplies] = useState(false);
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const activeChat = useMemo(
    () => (activeChatId ? chats.find((c) => c.id === activeChatId) || null : null),
    [chats, activeChatId]
  );

  const activeRoom = useMemo(() => {
    if (!activeChat) return null;
    return rooms.find((r) => r.id === activeChat.roomId) || null;
  }, [activeChat, rooms]);

  const filteredChats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter((chat) => {
      const otherParty =
        userProfile && chat.tenantId === userProfile.uid ? chat.ownerName : chat.tenantName;
      return `${otherParty} ${chat.roomTitle} ${chat.lastMessage}`.toLowerCase().includes(q);
    });
  }, [chats, searchQuery, userProfile]);

  useEffect(() => {
    if (!activeChat) return;
    messagesEndRef.current?.scrollIntoView({behavior: 'smooth', block: 'end'});
  }, [activeChat?.id, messages.length]);

  if (!userProfile) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3 shadow-sm">
        <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400 flex items-center justify-center mx-auto">
          <MessageSquare className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Direct Owner &amp; Tenant Messaging
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
          Sign in to chat 1-on-1 with verified property owners across India, schedule room visits, and finalize rent terms privately.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="px-5 py-2.5 text-xs font-semibold rounded-xl bg-[#00897B] text-white hover:bg-[#00796B] transition-colors"
        >
          {t('signIn')}
        </button>
      </div>
    );
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim().slice(0, FIELD_LIMITS.CHAT_MESSAGE_MAX);
    if (!activeChat || !text || sending) return;
    setSending(true);
    setDraft('');
    setShowQuickReplies(false);
    try {
      await onSendMessage(activeChat.id, text);
      inputRef.current?.focus();
    } catch {
      setDraft(text);
    } finally {
      setSending(false);
    }
  };

  const activeOtherParty = activeChat
    ? activeChat.tenantId === userProfile.uid
      ? activeChat.ownerName
      : activeChat.tenantName
    : '';
  const activeOtherRole = activeChat
    ? activeChat.tenantId === userProfile.uid
      ? 'Property Owner'
      : 'Renter Inquiry'
    : '';
  const cleanPhoneHref =
    activeRoom?.ownerPhone && activeChat?.tenantId === userProfile.uid
      ? `tel:${activeRoom.ownerPhone.replace(/\s+/g, '')}`
      : null;

  return (
    <div className="rounded-2xl border border-teal-900/10 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm shadow-teal-950/5 grid grid-cols-1 md:grid-cols-12 h-[calc(100dvh-11.5rem)] min-h-[480px] max-h-[760px]">
      {/* Inbox List: full screen on mobile when no chat is selected; left column on md+ */}
      <aside
        className={`${
          activeChat ? 'hidden md:flex' : 'flex'
        } md:col-span-4 md:border-r border-slate-200 dark:border-slate-800 flex-col h-full min-h-0 bg-white dark:bg-slate-900`}
      >
        <div className="px-4 pt-4 pb-3 border-b border-slate-100 dark:border-slate-800 space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#1E293B] dark:text-slate-100">
                {t('navMessages')}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Tap a person to open 1-on-1 chat
              </p>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/60 text-[11px] font-semibold font-mono tabular-nums text-[#00897B] dark:text-teal-300">
              {chats.length}
            </span>
          </div>

          {chats.length > 0 && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name or room..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-2 focus:outline-[#00897B]"
              />
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
          {chats.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <MessageSquare className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                No conversations yet
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Open any room listing and tap &ldquo;Chat with Owner&rdquo; to start a direct 1-on-1 conversation.
              </p>
            </div>
          ) : filteredChats.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              No chats matching &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : (
            filteredChats.map((chat) => {
              const otherParty =
                chat.tenantId === userProfile.uid ? chat.ownerName : chat.tenantName;
              const roleLabel = chat.tenantId === userProfile.uid ? 'Owner' : 'Renter';
              const isActive = activeChat?.id === chat.id;
              const timeLabel = formatThreadTime(chat.lastMessageAt);

              return (
                <button
                  key={chat.id}
                  type="button"
                  onClick={() => onSelectChat(chat.id)}
                  className={`w-full text-left px-4 py-3.5 flex items-start gap-3 transition-colors ${
                    isActive
                      ? 'bg-teal-50/80 dark:bg-teal-950/40'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 active:bg-slate-100 dark:active:bg-slate-800'
                  }`}
                >
                  <div className="relative shrink-0">
                    <div
                      className={`w-11 h-11 rounded-full flex items-center justify-center text-xs font-bold shadow-xs ${getAvatarTone(
                        otherParty
                      )}`}
                    >
                      {getInitials(otherParty)}
                    </div>
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#1E293B] dark:text-slate-100 truncate">
                        {otherParty}
                      </span>
                      <span className="text-[10px] font-medium text-slate-400 shrink-0">
                        {timeLabel || roleLabel}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="text-[10px] font-semibold text-[#00897B] dark:text-teal-400 shrink-0">
                        {roleLabel}
                      </span>
                      <span className="text-[10px] text-slate-300 dark:text-slate-600">•</span>
                      <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
                        {chat.roomTitle}
                      </p>
                    </div>

                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-1">
                      {chat.lastMessage}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Focused 1-on-1 Chat Room: full screen on mobile when selected; right pane on md+ */}
      <section
        className={`${
          activeChat ? 'flex' : 'hidden md:flex'
        } md:col-span-8 flex-col h-full min-h-0`}
      >
        {activeChat ? (
          <>
            {/* Top 1-on-1 Chat Header */}
            <div className="px-3 sm:px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelectChat(null)}
                    aria-label="Back to all conversations"
                    className="md:hidden p-1.5 -ml-1 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>

                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${getAvatarTone(
                      activeOtherParty
                    )}`}
                  >
                    {getInitials(activeOtherParty)}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-sm sm:text-base font-bold text-[#1E293B] dark:text-slate-100 truncate">
                        {activeOtherParty}
                      </h3>
                      {activeRoom?.verified && (
                        <ShieldCheck className="w-3.5 h-3.5 text-[#00897B] dark:text-teal-400 shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {activeOtherRole}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {cleanPhoneHref && (
                    <a
                      href={cleanPhoneHref}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#00897B] dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Call</span>
                    </a>
                  )}
                  {activeRoom && onOpenRoom && (
                    <button
                      type="button"
                      onClick={() => onOpenRoom(activeRoom)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <span>Room</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              {/* Property Context Strip */}
              <div className="flex items-center justify-between gap-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 px-3 py-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  {activeRoom?.photoUrls?.[0] && (
                    <img
                      src={activeRoom.photoUrls[0]}
                      alt={activeChat.roomTitle}
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 rounded-lg object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#1E293B] dark:text-slate-100 truncate">
                      {activeChat.roomTitle}
                    </p>
                    {activeRoom && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {activeRoom.area} · {activeRoom.roomType}
                      </p>
                    )}
                  </div>
                </div>
                {activeRoom && (
                  <span className="font-mono tabular-nums text-xs font-bold text-[#00897B] dark:text-teal-400 shrink-0">
                    ₹{activeRoom.monthlyRent.toLocaleString('en-IN')}{t('perMonth')}
                  </span>
                )}
              </div>
            </div>

            {/* Conversation Stream */}
            <div className="flex-1 overflow-y-auto px-3.5 sm:px-5 py-4 space-y-2.5 bg-[#EFF5F4] dark:bg-slate-950/75 min-h-0">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8 space-y-2.5">
                  <div className="rounded-xl bg-white/90 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-4 py-3 max-w-xs shadow-xs space-y-1">
                    <p className="text-xs font-semibold text-[#1E293B] dark:text-slate-100">
                      Private 1-on-1 Chat with {activeOtherParty}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      Say hello or tap a quick question below to ask about room availability, visit timings, or deposit terms.
                    </p>
                  </div>
                </div>
              ) : (
                messages.map((msg, idx) => {
                  const mine = msg.senderId === userProfile.uid;
                  const currentDay = getDayKey(msg.createdAt);
                  const prevDay = idx > 0 ? getDayKey(messages[idx - 1].createdAt) : null;
                  const showDayDivider = idx === 0 || currentDay !== prevDay;
                  const prevSameSender =
                    idx > 0 &&
                    messages[idx - 1].senderId === msg.senderId &&
                    currentDay === prevDay;

                  return (
                    <React.Fragment key={msg.id}>
                      {showDayDivider && (
                        <div className="flex justify-center py-1.5">
                          <span className="px-3 py-0.5 rounded-full bg-white/90 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700 text-[10px] font-semibold text-slate-500 dark:text-slate-300 shadow-2xs">
                            {formatDayChip(msg.createdAt)}
                          </span>
                        </div>
                      )}

                      <div
                        className={`flex flex-col ${mine ? 'items-end' : 'items-start'} ${
                          prevSameSender ? 'mt-0.5' : 'mt-2'
                        }`}
                      >
                        <div
                          className={`max-w-[82%] sm:max-w-[72%] px-3.5 py-2 text-sm leading-relaxed shadow-xs ${
                            mine
                              ? 'bg-[#00897B] text-white rounded-2xl rounded-br-sm'
                              : 'bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-[#1E293B] dark:text-slate-100 rounded-2xl rounded-bl-sm'
                          }`}
                        >
                          {!mine && !prevSameSender && (
                            <p className="text-[10px] font-semibold text-[#00897B] dark:text-teal-400 mb-0.5">
                              {msg.senderName}
                            </p>
                          )}
                          <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                          <div
                            className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                              mine ? 'text-teal-100/90' : 'text-slate-400 dark:text-slate-400'
                            }`}
                          >
                            <span>{formatMessageTime(msg.createdAt)}</span>
                            {mine && <CheckCheck className="w-3.5 h-3.5" />}
                          </div>
                        </div>
                      </div>
                    </React.Fragment>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Composer & Quick Questions */}
            <div className="border-t border-slate-200 dark:border-slate-800 px-3 sm:px-4 py-3 space-y-2.5 bg-white dark:bg-slate-900 shrink-0">
              {(messages.length === 0 || showQuickReplies) && (
                <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => {
                        setDraft(prompt);
                        inputRef.current?.focus();
                      }}
                      className="px-2.5 py-1 text-[11px] rounded-full border border-teal-200 dark:border-slate-700 bg-teal-50/50 dark:bg-slate-800 text-[#1E293B] dark:text-slate-200 hover:bg-teal-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}

              <form onSubmit={(e) => void handleSend(e)} className="flex items-center gap-2">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowQuickReplies((prev) => !prev)}
                    aria-label="Toggle quick questions"
                    title="Quick questions"
                    className={`p-2.5 rounded-full border shrink-0 transition-colors ${
                      showQuickReplies
                        ? 'border-[#00897B] bg-teal-50 text-[#00897B] dark:bg-teal-950/50 dark:text-teal-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-[#00897B] dark:text-slate-400'
                    }`}
                  >
                    <Sparkles className="w-4 h-4" />
                  </button>
                )}

                <input
                  ref={inputRef}
                  type="text"
                  maxLength={FIELD_LIMITS.CHAT_MESSAGE_MAX}
                  placeholder={`Message ${activeOtherParty}...`}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  className="flex-1 rounded-full border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-2 focus:outline-[#00897B]"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  aria-label="Send message"
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#00897B] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#00796B] disabled:opacity-45 transition-colors shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2.5 bg-[#EFF5F4]/60 dark:bg-slate-950/50">
            <div className="w-12 h-12 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-[#00897B] dark:text-teal-400 shadow-xs">
              <MessageSquare className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-[#1E293B] dark:text-slate-100">
              Select a conversation
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">
              Choose one person from your inbox to view messages and chat privately 1-on-1.
            </p>
          </div>
        )}
      </section>
    </div>
  );
};
