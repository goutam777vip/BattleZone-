import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  HelpCircle,
  Info,
  LogIn,
  MessageCircle,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  fetchMySupportRequests,
  markSupportChatRead,
  sendSupportChatMessage,
  submitSupportRequest,
  subscribeMySupportChatThread,
  subscribeSupportChatMessages,
} from '../lib/battlezoneService';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  type AssignableRole,
  type BattlezoneUser,
  ROLE_META,
  type SupportChatMessage,
  type SupportChatThread,
  type SupportRequest,
  type SupportTopic,
} from '../types/battlezone';

export type InfoModalType = 'support' | 'about' | 'buy-admin';

interface SupportInfoModalProps {
  type: InfoModalType;
  user: BattlezoneUser | null;
  onSignIn: () => void;
  onClose: () => void;
}

const ADMIN_PLANS: { role: AssignableRole; tagline: string }[] = [
  { role: 'user_admin', tagline: 'Player wallets, UPI/Paytm approvals & referral credits' },
  { role: 'admin', tagline: 'Create daily matches, Room ID/Pass & distribute prizes' },
  { role: 'manager', tagline: 'Full match, room, result & wallet operations' },
  { role: 'co_owner', tagline: 'Full operations + merchant gateway control' },
];

const QUICK_CHAT_PROMPTS = [
  'Deposit UTR verification help',
  'Need Room ID & Password details',
  'Withdrawal status check',
  'I want to buy Admin Panel access',
];

function formatChatTime(ts: { toDate?: () => Date } | undefined | null): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Just now';
  return ts.toDate().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function SupportInfoModal({ type, user, onSignIn, onClose }: SupportInfoModalProps) {
  const [supportTab, setSupportTab] = useState<'chat' | 'ticket'>(
    type === 'buy-admin' ? 'ticket' : 'chat',
  );
  const [topic, setTopic] = useState<SupportTopic>(
    type === 'buy-admin' ? 'buy_admin_panel' : 'payment_help',
  );
  const [requestedRole, setRequestedRole] = useState<AssignableRole>('user_admin');
  const [contactPhone, setContactPhone] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [myRequests, setMyRequests] = useState<SupportRequest[]>([]);

  // Live Chat state
  const [chatThread, setChatThread] = useState<SupportChatThread | null>(null);
  const [chatMessages, setChatMessages] = useState<SupportChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTopic(type === 'buy-admin' ? 'buy_admin_panel' : 'payment_help');
    setSupportTab(type === 'buy-admin' ? 'ticket' : 'chat');
    setFeedback(null);
    setChatError(null);
  }, [type]);

  const loadMyRequests = useCallback(async () => {
    if (!user || type === 'about') return;
    try {
      const list = await fetchMySupportRequests(user.uid);
      setMyRequests(list);
    } catch {
      // Ignore silent list fetch issues
    }
  }, [user, type]);

  useEffect(() => {
    void loadMyRequests();
  }, [loadMyRequests]);

  // Real-time Live Chat listeners when Live Chat tab is open
  const userUid = user?.uid;
  useEffect(() => {
    if (!userUid || type === 'about' || supportTab !== 'chat') return;

    const unsubThread = subscribeMySupportChatThread(
      userUid,
      (thread) => {
        setChatThread(thread);
        if (thread?.unreadByUser) {
          void markSupportChatRead(userUid, 'user');
        }
      },
      (err) => {
        setChatError(err.message);
      },
    );

    const unsubMsgs = subscribeSupportChatMessages(
      userUid,
      (msgs) => {
        setChatMessages(msgs);
        setChatError(null);
      },
      (err) => {
        setChatError(err.message);
      },
    );

    return () => {
      unsubThread();
      unsubMsgs();
    };
  }, [userUid, type, supportTab]);

  useEffect(() => {
    if (supportTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages, supportTab]);

  async function handleSendChat(e: FormEvent) {
    e.preventDefault();
    if (!user || !chatInput.trim()) return;
    setChatError(null);
    setSendingChat(true);
    try {
      await sendSupportChatMessage({
        threadUid: user.uid,
        senderUser: user,
        senderRole: 'user',
        text: chatInput,
      });
      setChatInput('');
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not send message.');
    } finally {
      setSendingChat(false);
    }
  }

  async function handleSubmitTicket(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setFeedback(null);
    setSubmitting(true);
    try {
      await submitSupportRequest(user, {
        contactPhone,
        topic: type === 'buy-admin' ? 'buy_admin_panel' : topic,
        requestedRole:
          type === 'buy-admin' || topic === 'buy_admin_panel' ? requestedRole : 'none',
        message,
      });
      setMessage('');
      setFeedback({
        ok: true,
        msg: 'Request sent to Battlezone Support & Owner! We will contact you shortly.',
      });
      await loadMyRequests();
    } catch (err) {
      setFeedback({
        ok: false,
        msg: err instanceof Error ? err.message : 'Could not send request.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-xl bg-[#121620] border border-white/10 rounded-t-3xl sm:rounded-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#FF5A1F]/15 text-[#FF5A1F] flex items-center justify-center shrink-0">
              {type === 'support' ? (
                <HelpCircle className="w-5 h-5" />
              ) : type === 'about' ? (
                <Info className="w-5 h-5" />
              ) : (
                <ShieldCheck className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3 className="font-display text-2xl font-bold text-white">
                {type === 'support'
                  ? 'Help & Support'
                  : type === 'about'
                    ? 'About Battlezone'
                    : 'Get Admin & User Admin Panel'}
              </h3>
              <p className="text-xs text-slate-400">
                {type === 'support'
                  ? 'Live chat with Battlezone support for rooms, UPI deposits, payouts, or Admin Panel access'
                  : type === 'about'
                    ? 'Free Fire Daily Cash Tournaments for Android'
                    : 'Purchase or request activation through Battlezone Help & Support'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {(type === 'support' || type === 'buy-admin') && (
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#090B10] border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setSupportTab('chat')}
              className={`flex-1 min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                supportTab === 'chat'
                  ? 'bg-[#FF5A1F] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <MessageCircle className="w-4 h-4" />
              Live Chat
            </button>
            <button
              type="button"
              onClick={() => setSupportTab('ticket')}
              className={`flex-1 min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                supportTab === 'ticket'
                  ? 'bg-[#FF5A1F] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <MessageSquarePlus className="w-4 h-4" />
              {type === 'buy-admin' ? 'Admin Panel Request' : 'Support Ticket'}
            </button>
          </div>
        )}

        {type === 'buy-admin' && supportTab === 'ticket' && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[#090B10] border border-[#FF5A1F]/30 space-y-2 text-xs text-slate-300 leading-relaxed">
              <div className="text-sm font-semibold text-white">
                Buy or Activate Your Admin Panel via Help &amp; Support
              </div>
              <p>
                User Admin, Admin, Manager, and Co-Owner panels are activated only after talking with Battlezone Help &amp; Support and Owner verification. Use{' '}
                <span className="font-semibold text-white">Live Chat</span> above, email{' '}
                <span className="font-mono-num text-[#FF8A5B]">{ADMIN_BOOTSTRAP_EMAIL}</span>, or submit your request below.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {ADMIN_PLANS.map((plan) => (
                <button
                  key={plan.role}
                  type="button"
                  onClick={() => setRequestedRole(plan.role)}
                  className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    requestedRole === plan.role
                      ? 'bg-[#FF5A1F]/12 border-[#FF5A1F] text-white'
                      : 'bg-[#090B10] border-white/[0.08] text-slate-300 hover:border-white/20'
                  }`}
                >
                  <div className="font-display text-lg font-bold text-white">
                    {ROLE_META[plan.role].label} Panel
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                    {plan.tagline}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {type === 'support' && (
          <div className="p-3.5 rounded-xl bg-[#090B10] border border-white/[0.08] space-y-1">
            <div className="font-semibold text-white text-xs">UPI, Paytm &amp; Custom Rooms</div>
            <p className="text-xs text-slate-400 leading-relaxed">
              UTR deposits verify in 5–15 minutes. Room ID &amp; Password unlock 15 minutes before match start inside My Matches. Direct Owner/Support Email:{' '}
              <span className="font-mono-num text-[#FF8A5B]">{ADMIN_BOOTSTRAP_EMAIL}</span>.
            </p>
          </div>
        )}

        {(type === 'support' || type === 'buy-admin') && supportTab === 'chat' && (
          <div className="space-y-3">
            {!user ? (
              <div className="p-4 rounded-xl bg-[#090B10] border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-slate-300">
                  Sign in with Google to start a real-time Live Chat with Battlezone Support.
                </p>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#FF5A1F] hover:bg-[#e84e17] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  Sign In
                </button>
              </div>
            ) : (
              <div className="rounded-2xl bg-[#090B10] border border-white/[0.08] overflow-hidden flex flex-col">
                <div className="px-4 py-2.5 border-b border-white/[0.08] flex items-center justify-between gap-2 bg-[#0E121B]">
                  <div className="text-xs font-semibold text-white">
                    Live Support Desk · {user.userCode || user.ffIgn || user.displayName}
                  </div>
                  <div className="text-[11px] font-semibold text-emerald-400 capitalize">
                    {chatThread?.status === 'resolved' ? 'Resolved' : 'Live Sync Active'}
                  </div>
                </div>

                <div className="h-64 overflow-y-auto p-4 space-y-3">
                  {chatMessages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center space-y-3">
                      <MessageCircle className="w-7 h-7 text-slate-500" />
                      <div className="space-y-1">
                        <div className="text-xs font-semibold text-white">
                          Start Live Chat with Battlezone Support
                        </div>
                        <p className="text-[11px] text-slate-400 max-w-xs">
                          Messages sync directly to the Owner &amp; Support Admin console in real time.
                        </p>
                      </div>
                      <div className="flex flex-wrap justify-center gap-1.5">
                        {QUICK_CHAT_PROMPTS.map((prompt) => (
                          <button
                            key={prompt}
                            type="button"
                            onClick={() => setChatInput(prompt)}
                            className="px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-[11px] text-slate-200 cursor-pointer"
                          >
                            {prompt}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    chatMessages.map((msg) => {
                      const isUserMsg = msg.senderRole === 'user';
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isUserMsg ? 'items-end' : 'items-start'}`}
                        >
                          <div className="text-[10px] text-slate-400 mb-1 px-1">
                            {isUserMsg ? 'You' : msg.senderName || 'Battlezone Support'} ·{' '}
                            {formatChatTime(msg.createdAt)}
                          </div>
                          <div
                            className={`max-w-[82%] px-3.5 py-2 rounded-2xl text-xs leading-relaxed break-words ${
                              isUserMsg
                                ? 'bg-[#FF5A1F] text-white rounded-br-sm'
                                : 'bg-[#171D2B] border border-white/10 text-slate-100 rounded-bl-sm'
                            }`}
                          >
                            {msg.text}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={chatEndRef} />
                </div>

                {chatError && (
                  <div className="px-4 py-2 bg-red-500/10 border-t border-red-500/20 text-[11px] text-red-300">
                    {chatError}
                  </div>
                )}

                <form
                  onSubmit={handleSendChat}
                  className="p-3 border-t border-white/[0.08] bg-[#0E121B] flex items-center gap-2"
                >
                  <input
                    type="text"
                    maxLength={500}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Type your message to Support..."
                    className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#121620] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#FF5A1F]"
                  />
                  <button
                    type="submit"
                    disabled={sendingChat || !chatInput.trim()}
                    aria-label="Send live chat message"
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FF5A1F] hover:bg-[#e84e17] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{sendingChat ? 'Sending' : 'Send'}</span>
                  </button>
                </form>
              </div>
            )}
          </div>
        )}

        {(type === 'support' || type === 'buy-admin') && supportTab === 'ticket' && (
          <div className="space-y-4">
            {!user ? (
              <div className="p-4 rounded-xl bg-[#090B10] border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-slate-300">
                  Sign in with Google to message Help &amp; Support or request User Admin Panel access.
                </p>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#FF5A1F] hover:bg-[#e84e17] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  Sign In
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleSubmitTicket}
                className="p-4 rounded-xl bg-[#090B10] border border-white/[0.08] space-y-3"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <MessageSquarePlus className="w-4 h-4 text-[#FF5A1F]" />
                  <span>
                    {type === 'buy-admin'
                      ? 'Send Admin Panel Purchase / Activation Request'
                      : 'Submit Support Ticket'}
                  </span>
                </div>

                {type === 'support' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="support-topic" className="block text-[11px] text-slate-400">
                        Topic
                      </label>
                      <select
                        id="support-topic"
                        value={topic}
                        onChange={(e) => setTopic(e.target.value as SupportTopic)}
                        className="w-full min-h-[40px] px-3 rounded-xl bg-[#121620] border border-white/10 text-xs text-white"
                      >
                        <option value="payment_help">UPI / Paytm Payment Help</option>
                        <option value="match_issue">Match / Room Issue</option>
                        <option value="buy_admin_panel">Buy / Request Admin Panel</option>
                        <option value="other">Other Support</option>
                      </select>
                    </div>
                    {topic === 'buy_admin_panel' && (
                      <div className="space-y-1">
                        <label htmlFor="support-role" className="block text-[11px] text-slate-400">
                          Panel Type
                        </label>
                        <select
                          id="support-role"
                          value={requestedRole}
                          onChange={(e) => setRequestedRole(e.target.value as AssignableRole)}
                          className="w-full min-h-[40px] px-3 rounded-xl bg-[#121620] border border-white/10 text-xs text-white"
                        >
                          {ADMIN_PLANS.map((p) => (
                            <option key={p.role} value={p.role}>
                              {ROLE_META[p.role].label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-1">
                  <label htmlFor="support-phone" className="block text-[11px] text-slate-400">
                    WhatsApp / Phone Number (for fast reply)
                  </label>
                  <input
                    id="support-phone"
                    type="text"
                    required
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="10-digit WhatsApp or Paytm number"
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#121620] border border-white/10 text-xs font-mono-num text-white"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="support-msg" className="block text-[11px] text-slate-400">
                    Message
                  </label>
                  <textarea
                    id="support-msg"
                    required
                    rows={3}
                    maxLength={400}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={
                      type === 'buy-admin' || topic === 'buy_admin_panel'
                        ? `Hi Owner, I want to buy/activate the ${ROLE_META[requestedRole].label} Panel for my Battlezone account.`
                        : 'Describe your payment UTR, tournament issue, or question...'
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#121620] border border-white/10 text-xs text-white placeholder:text-slate-500 resize-none focus:outline-none focus:border-[#FF5A1F]"
                  />
                </div>

                {feedback && (
                  <div
                    className={`p-3 rounded-xl text-xs border flex items-center gap-2 ${
                      feedback.ok
                        ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                        : 'bg-red-500/10 border-red-500/25 text-red-300'
                    }`}
                  >
                    {feedback.ok && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                    <span>{feedback.msg}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[44px] rounded-xl bg-[#FF5A1F] hover:bg-[#e84e17] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {submitting
                    ? 'Sending Request...'
                    : type === 'buy-admin' || topic === 'buy_admin_panel'
                      ? `Submit ${ROLE_META[requestedRole].label} Request`
                      : 'Send Support Request'}
                </button>
              </form>
            )}

            {user && myRequests.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-300">
                  Your Recent Requests ({myRequests.length})
                </div>
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {myRequests.map((req) => (
                    <div
                      key={req.id}
                      className="p-3 rounded-xl bg-[#090B10] border border-white/[0.06] flex items-start justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-white">
                          {req.topic === 'buy_admin_panel' && req.requestedRole !== 'none'
                            ? `Buy ${ROLE_META[req.requestedRole].label} Panel`
                            : req.topic.replace(/_/g, ' ')}
                        </div>
                        <div className="text-slate-400 truncate mt-0.5">{req.message}</div>
                      </div>
                      <span
                        className={`text-[11px] font-semibold capitalize shrink-0 ${
                          req.status === 'resolved' ? 'text-emerald-400' : 'text-[#FF8A5B]'
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {type === 'about' && (
          <div className="space-y-4 text-sm text-slate-300 leading-relaxed">
            <p>
              <strong className="text-white">Battlezone</strong> is an Android-first Free Fire esports tournament platform built for competitive mobile players across India.
            </p>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-[#090B10] border border-white/[0.08]">
                <div className="text-slate-400">Supported Formats</div>
                <div className="font-semibold text-white mt-1">
                  Solo, Duo, Squad &amp; Clash Squad
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#090B10] border border-white/[0.08]">
                <div className="text-slate-400">Payment Gateways</div>
                <div className="font-semibold text-emerald-400 mt-1">
                  Verified UPI &amp; Paytm
                </div>
              </div>
            </div>
            <p className="text-xs text-slate-400">
              Every custom room enforces strict anti-emulator and anti-hack checks with transparent per-kill and rank prize distribution directly into player wallets.
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[44px] rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white text-sm font-semibold cursor-pointer"
        >
          Close
        </button>
      </div>
    </div>
  );
}
