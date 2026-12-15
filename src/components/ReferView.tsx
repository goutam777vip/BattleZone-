import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Copy,
  Gift,
  LogIn,
  Share2,
  TicketCheck,
  Users,
} from 'lucide-react';
import {
  claimReferralCode,
  ensureMyReferralCode,
  fetchReferralDashboard,
} from '../lib/battlezoneService';
import type { BattlezoneUser, Referral } from '../types/battlezone';

interface ReferViewProps {
  user: BattlezoneUser | null;
  initialRefCode?: string;
  onSignIn: () => void;
}

export function ReferView({ user, initialRefCode = '', onSignIn }: ReferViewProps) {
  const [myCode, setMyCode] = useState('');
  const [myClaim, setMyClaim] = useState<Referral | null>(null);
  const [invitedUsers, setInvitedUsers] = useState<Referral[]>([]);
  const [loading, setLoading] = useState(false);

  const [codeInput, setCodeInput] = useState(initialRefCode);
  const [submitting, setSubmitting] = useState(false);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    if (initialRefCode && !codeInput) {
      setCodeInput(initialRefCode);
    }
  }, [initialRefCode, codeInput]);

  const loadDashboard = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [code, dash] = await Promise.all([
        ensureMyReferralCode(user),
        fetchReferralDashboard(user.uid),
      ]);
      setMyCode(code);
      setMyClaim(dash.myClaim);
      setInvitedUsers(dash.invitedUsers);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const stats = useMemo(() => {
    const credited = invitedUsers.filter((r) => r.status === 'credited');
    const pending = invitedUsers.filter((r) => r.status === 'pending');
    return {
      totalCount: invitedUsers.length,
      pendingRupees: pending.reduce((sum, r) => sum + r.rewardAmount, 0),
      creditedRupees: credited.reduce((sum, r) => sum + r.rewardAmount, 0),
    };
  }, [invitedUsers]);

  const inviteUrl =
    typeof window !== 'undefined' && myCode
      ? `${window.location.origin}/?ref=${myCode}`
      : '';

  const whatsappHref = myCode
    ? `https://wa.me/?text=${encodeURIComponent(
        `Join me on Battlezone Free Fire Tournaments! Use my referral code ${myCode} after signing in: ${inviteUrl}`,
      )}`
    : '#';

  async function handleCopy(text: string, type: 'code' | 'link') {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopiedType(type);
    setTimeout(() => setCopiedType(null), 2000);
  }

  async function handleApplyCode(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setFeedback(null);
    setSubmitting(true);
    try {
      await claimReferralCode(user, codeInput);
      setFeedback({
        ok: true,
        msg: 'Referral code applied! Your inviter will receive ₹20 Deposit Cash once approved by Battlezone staff.',
      });
      await loadDashboard();
    } catch (err) {
      setFeedback({
        ok: false,
        msg: err instanceof Error ? err.message : 'Could not apply referral code.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  if (!user) {
    return (
      <div className="bg-[#121620] border border-white/[0.08] rounded-2xl p-8 sm:p-10 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-[#FF5A1F]/15 text-[#FF5A1F] flex items-center justify-center mx-auto">
          <Gift className="w-6 h-6" />
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
          Refer Friends &amp; Earn ₹20 Per Squadmate
        </h1>
        <p className="text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
          Sign in with Google to unlock your unique Battlezone referral code, share invite links on WhatsApp, and collect Deposit Cash rewards for every verified friend.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF5A1F] hover:bg-[#e84e17] text-white text-sm font-semibold transition-colors cursor-pointer"
        >
          <LogIn className="w-4 h-4" />
          Sign In to Get Your Code
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
          Refer &amp; Earn
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Invite Free Fire players to Battlezone and earn ₹20 Deposit Cash for every verified friend.
        </p>
      </div>

      {/* Invite Code & Share Panel */}
      <section className="bg-[#121620] border border-white/[0.08] rounded-2xl overflow-hidden">
        <div className="p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="text-xs font-semibold text-[#FF8A5B] uppercase tracking-wider">
              ₹20 Deposit Bonus Per Referral
            </div>
            <h2 className="font-display text-3xl font-bold text-white">
              Share your Battlezone squad code
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Send your invite code to friends joining daily Free Fire rooms. Once they apply your code, Battlezone staff verifies and credits ₹20 directly to your Deposit wallet.
            </p>
          </div>

          <div className="w-full lg:w-auto lg:min-w-[340px] p-4 rounded-2xl bg-[#090B10] border border-white/10 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] text-slate-400">Your Referral Code</div>
                <div className="font-mono-num text-2xl font-extrabold tracking-widest text-white mt-0.5">
                  {loading ? 'LOADING...' : myCode || '—'}
                </div>
              </div>
              <button
                type="button"
                disabled={!myCode}
                onClick={() => handleCopy(myCode, 'code')}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-[#FF8A5B]" />
                {copiedType === 'code' ? 'Copied!' : 'Copy Code'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={!inviteUrl}
                onClick={() => handleCopy(inviteUrl, 'link')}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-slate-100 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                {copiedType === 'link' ? 'Link Copied' : 'Copy Invite Link'}
              </button>
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#FF5A1F] hover:bg-[#e84e17] text-xs font-semibold text-white transition-colors whitespace-nowrap"
              >
                Share on WhatsApp
              </a>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 divide-x divide-white/[0.08] border-t border-white/[0.08] bg-[#0E121B]">
          <div className="p-4 sm:px-6">
            <div className="text-xs text-slate-400">Friends Referred</div>
            <div className="font-display text-2xl font-bold text-white tabular-nums mt-0.5">
              {stats.totalCount}
            </div>
          </div>
          <div className="p-4 sm:px-6">
            <div className="text-xs text-slate-400">Pending Bonus</div>
            <div className="font-display text-2xl font-bold text-[#FF8A5B] tabular-nums mt-0.5">
              ₹{stats.pendingRupees.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="p-4 sm:px-6">
            <div className="text-xs text-slate-400">Credited Earned</div>
            <div className="font-display text-2xl font-bold text-emerald-400 tabular-nums mt-0.5">
              ₹{stats.creditedRupees.toLocaleString('en-IN')}
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Apply Friend's Referral Code + How It Works */}
        <div className="lg:col-span-5 space-y-5">
          <section className="bg-[#121620] border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                <TicketCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-2xl font-bold text-white">
                  Apply Friend&rsquo;s Code
                </h2>
                <p className="text-xs text-slate-400">One-time referral activation per account</p>
              </div>
            </div>

            {myClaim ? (
              <div className="p-4 rounded-xl bg-[#090B10] border border-emerald-500/25 space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Referral Code Applied: {myClaim.code}</span>
                </div>
                <p className="text-xs text-slate-400">
                  Reward status:{' '}
                  <span className="text-white font-semibold capitalize">{myClaim.status}</span> (₹
                  {myClaim.rewardAmount} bonus to inviter)
                </p>
              </div>
            ) : (
              <form onSubmit={handleApplyCode} className="space-y-3">
                <div className="space-y-1.5">
                  <label htmlFor="ref-code-input" className="block text-xs font-medium text-slate-300">
                    Enter Friend&rsquo;s Referral Code
                  </label>
                  <input
                    id="ref-code-input"
                    type="text"
                    required
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                    placeholder="e.g. BZ7K9P2A"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono-num uppercase text-white placeholder:text-slate-500 focus:outline-none focus:border-[#FF5A1F]"
                  />
                </div>

                {feedback && (
                  <div
                    className={`p-3 rounded-xl text-xs border ${
                      feedback.ok
                        ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                        : 'bg-red-500/10 border-red-500/25 text-red-300'
                    }`}
                  >
                    {feedback.msg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[44px] rounded-xl bg-[#FF5A1F] hover:bg-[#e84e17] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {submitting ? 'Applying Code...' : 'Apply Referral Code'}
                </button>
              </form>
            )}
          </section>

          <section className="bg-[#121620] border border-white/[0.08] rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-xl font-bold text-white">How It Works</h3>
            <ol className="space-y-2.5 text-xs text-slate-300">
              <li className="p-3 rounded-xl bg-[#090B10] border border-white/[0.06]">
                <span className="font-semibold text-white">1. Share your code:</span> Copy your{' '}
                <span className="font-mono-num text-[#FF8A5B]">{myCode || 'BZ...'}</span> code or WhatsApp link.
              </li>
              <li className="p-3 rounded-xl bg-[#090B10] border border-white/[0.06]">
                <span className="font-semibold text-white">2. Friend signs in &amp; applies:</span> Your friend signs in with Google and enters your code here.
              </li>
              <li className="p-3 rounded-xl bg-[#090B10] border border-white/[0.06]">
                <span className="font-semibold text-white">3. Collect ₹20 bonus:</span> Battlezone wallet staff verifies and credits ₹20 directly to your Deposit Cash.
              </li>
            </ol>
          </section>
        </div>

        {/* Invited Squad History */}
        <section className="lg:col-span-7 bg-[#121620] border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-[#FF5A1F]" />
              Your Referral History ({invitedUsers.length})
            </h2>
          </div>

          {loading ? (
            <p className="text-xs text-slate-400">Loading referrals...</p>
          ) : invitedUsers.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <Gift className="w-8 h-8 text-slate-500 mx-auto" />
              <p className="text-sm font-medium text-white">No referrals claimed yet</p>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                Share your invite link with your Free Fire squadmates to start earning ₹20 Deposit Cash bonuses.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#090B10] overflow-hidden">
              {invitedUsers.map((item) => (
                <div
                  key={item.id}
                  className="p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">
                      {item.userName}
                    </div>
                    <div className="text-xs font-mono-num text-slate-400">
                      Code {item.code}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-num text-base font-bold text-emerald-400">
                      +₹{item.rewardAmount}
                    </div>
                    <div
                      className={`text-[11px] font-semibold capitalize ${
                        item.status === 'credited' ? 'text-emerald-400' : 'text-[#FF8A5B]'
                      }`}
                    >
                      {item.status === 'credited' ? 'Credited to Wallet' : 'Pending Approval'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
