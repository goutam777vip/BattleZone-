import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Gamepad2,
  Hash,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { updateUserProfile } from '../lib/battlezoneService';
import { MEDIA_ASSETS } from '../lib/mediaAssets';
import {
  type AdminRole,
  type BattlezoneUser,
  isPlayerMatchProfileComplete,
  ROLE_META,
  VALIDATION,
} from '../types/battlezone';

interface ProfileViewProps {
  user: BattlezoneUser | null;
  staffRole: AdminRole | null;
  onSignIn: () => void;
  onProfileSaved: () => Promise<void>;
}

export function ProfileView({
  user,
  staffRole,
  onSignIn,
  onProfileSaved,
}: ProfileViewProps) {
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [ffIgn, setFfIgn] = useState(user?.ffIgn || '');
  const [ffUid, setFfUid] = useState(user?.ffUid || '');
  const [upiId, setUpiId] = useState(user?.upiId || '');
  const [paytmNumber, setPaytmNumber] = useState(user?.paytmNumber || '');

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [copiedUserId, setCopiedUserId] = useState(false);

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName || '');
    setFfIgn(user.ffIgn || '');
    setFfUid(user.ffUid || '');
    setUpiId(user.upiId || '');
    setPaytmNumber(user.paytmNumber || '');
  }, [user]);

  if (!user) {
    return (
      <div className="bg-[#121620] border border-white/[0.08] rounded-2xl p-8 text-center space-y-4 max-w-lg mx-auto">
        <UserIcon className="w-9 h-9 text-[#FF5A1F] mx-auto" />
        <h2 className="font-display text-3xl font-bold text-white">Player Profile</h2>
        <p className="text-sm text-slate-400">
          Sign in to receive your Battlezone User ID and complete your Real Free Fire ID and payout accounts before playing.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FF5A1F] hover:bg-[#e84e17] text-white text-sm font-semibold transition-colors cursor-pointer"
        >
          Sign In with Google
        </button>
      </div>
    );
  }

  const profileStatus = isPlayerMatchProfileComplete(user);

  async function handleCopyUserId() {
    if (!user?.userCode) return;
    await navigator.clipboard.writeText(user.userCode);
    setCopiedUserId(true);
    setTimeout(() => setCopiedUserId(false), 2000);
  }

  async function handleSaveAll(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setFeedback(null);

    const cleanName = displayName.trim();
    const cleanIgn = ffIgn.trim();
    const cleanUid = ffUid.replace(/[^0-9]/g, '');
    const cleanUpi = upiId.trim();
    const cleanPaytm = paytmNumber.replace(/[^0-9]/g, '').slice(0, VALIDATION.PAYTM_MAX);

    if (cleanName.length < 2) {
      setFeedback({ ok: false, msg: 'Display Name is required (at least 2 characters).' });
      return;
    }
    if (cleanIgn.length < VALIDATION.FF_IGN_MIN) {
      setFeedback({
        ok: false,
        msg: 'Real Free Fire In-Game Name (IGN) is compulsory (at least 2 characters).',
      });
      return;
    }
    if (cleanUid.length < VALIDATION.FF_UID_MIN || !VALIDATION.FF_UID_REGEX.test(cleanUid)) {
      setFeedback({
        ok: false,
        msg: 'Real Free Fire numeric UID is compulsory (5 to 20 digits).',
      });
      return;
    }
    if (cleanUpi.length < 5 || !cleanUpi.includes('@')) {
      setFeedback({
        ok: false,
        msg: 'Valid Default UPI ID (e.g. yourname@okicici) is compulsory before playing matches.',
      });
      return;
    }
    if (cleanPaytm.length < 10) {
      setFeedback({
        ok: false,
        msg: 'Valid 10-digit Paytm Number is compulsory before playing matches.',
      });
      return;
    }

    setSaving(true);
    try {
      await updateUserProfile(user.uid, {
        displayName: cleanName,
        ffIgn: cleanIgn,
        ffUid: cleanUid,
        upiId: cleanUpi,
        paytmNumber: cleanPaytm,
      });
      await onProfileSaved();
      setFeedback({
        ok: true,
        msg: 'Real Free Fire ID, Account & Payout details saved. You are ready to join matches!',
      });
    } catch (err) {
      setFeedback({
        ok: false,
        msg: err instanceof Error ? err.message : 'Could not save profile details.',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <img
            src={user.photoURL || MEDIA_ASSETS.avatarCommander}
            alt={user.displayName}
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-2xl object-cover border border-white/10 shrink-0"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-3xl font-bold text-white truncate">
                {user.ffIgn || user.displayName}
              </h1>
              {staffRole && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF8A5B]">
                  <ShieldCheck className="w-4 h-4" />
                  {ROLE_META[staffRole].label}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 truncate">{user.email}</p>
          </div>
        </div>

        {/* Random Battlezone User ID Card */}
        <div className="flex items-center justify-between gap-4 px-4 py-3 rounded-2xl bg-[#121620] border border-white/[0.08] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#FF5A1F]/15 text-[#FF5A1F] flex items-center justify-center shrink-0">
              <Hash className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Battlezone User ID</div>
              <div className="font-mono-num text-base font-bold tracking-wider text-white">
                {user.userCode || 'Generating...'}
              </div>
            </div>
          </div>
          <button
            type="button"
            disabled={!user.userCode}
            onClick={handleCopyUserId}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5 text-[#FF8A5B]" />
            {copiedUserId ? 'Copied' : 'Copy ID'}
          </button>
        </div>
      </div>

      {/* Career Stats */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-[#121620] border border-white/[0.08] rounded-2xl p-4 sm:p-5">
          <div className="text-xs text-slate-400">Matches Joined</div>
          <div className="font-display text-3xl font-extrabold text-white tabular-nums mt-1">
            {user.matchesPlayed}
          </div>
        </div>
        <div className="bg-[#121620] border border-white/[0.08] rounded-2xl p-4 sm:p-5">
          <div className="text-xs text-slate-400">Confirmed Kills</div>
          <div className="font-display text-3xl font-extrabold text-white tabular-nums mt-1">
            {user.totalKills}
          </div>
        </div>
        <div className="bg-[#121620] border border-white/[0.08] rounded-2xl p-4 sm:p-5">
          <div className="text-xs text-slate-400">Total Cash Won</div>
          <div className="font-display text-3xl font-extrabold text-emerald-400 tabular-nums mt-1">
            ₹{user.totalWinnings.toLocaleString('en-IN')}
          </div>
        </div>
      </div>

      {/* Combined Real Free Fire ID + Account & Payout Details Form */}
      <form
        onSubmit={handleSaveAll}
        className="bg-[#121620] border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-6 max-w-3xl"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FF5A1F]/15 text-[#FF5A1F] flex items-center justify-center shrink-0">
              <Gamepad2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-bold text-white">
                Real Free Fire ID, Account &amp; Payout Details
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                All fields below are compulsory before joining any Battlezone tournament match.
              </p>
            </div>
          </div>

          <span
            className={`text-xs font-semibold shrink-0 ${
              profileStatus.complete ? 'text-emerald-400' : 'text-[#FF8A5B]'
            }`}
          >
            {profileStatus.complete ? 'Match Ready' : 'Compulsory Setup'}
          </span>
        </div>

        {!profileStatus.complete && (
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-2.5 text-xs text-amber-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Complete all required fields (<span className="font-semibold">{profileStatus.missing.join(', ')}</span>) to unlock match registration.
            </span>
          </div>
        )}

        {/* Section 1: Real Free Fire ID */}
        <div className="space-y-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#FF8A5B]">
            1. Real Free Fire ID (Required)
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="prof-ign" className="block text-xs font-medium text-slate-300">
                Real Free Fire In-Game Name (IGN) *
              </label>
              <input
                id="prof-ign"
                type="text"
                required
                minLength={VALIDATION.FF_IGN_MIN}
                maxLength={VALIDATION.FF_IGN_MAX}
                value={ffIgn}
                onChange={(e) => setFfIgn(e.target.value)}
                placeholder="e.g. BZ_VIPER"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF5A1F]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prof-uid" className="block text-xs font-medium text-slate-300">
                Real Free Fire Numeric UID *
              </label>
              <input
                id="prof-uid"
                type="text"
                required
                inputMode="numeric"
                minLength={VALIDATION.FF_UID_MIN}
                maxLength={VALIDATION.FF_UID_MAX}
                value={ffUid}
                onChange={(e) => setFfUid(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="e.g. 1948275630"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono-num text-white focus:outline-none focus:border-[#FF5A1F]"
              />
            </div>
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed">
            Open Free Fire &rarr; tap your profile avatar top-left &rarr; copy your numeric UID (5–20 digits). Keep this separate from your Battlezone User ID (<span className="font-mono-num text-slate-300">{user.userCode || 'BZ-...'}</span>).
          </p>
        </div>

        {/* Section 2: Account & Payout Details */}
        <div className="pt-5 border-t border-white/[0.08] space-y-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
            2. Account &amp; Payout Details (Required)
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="prof-name" className="block text-xs font-medium text-slate-300">
                Display Name *
              </label>
              <input
                id="prof-name"
                type="text"
                required
                maxLength={VALIDATION.DISPLAY_NAME_MAX}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF5A1F]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prof-upi" className="block text-xs font-medium text-slate-300">
                Default UPI ID (for payouts) *
              </label>
              <input
                id="prof-upi"
                type="text"
                required
                maxLength={VALIDATION.UPI_ID_MAX}
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="yourname@okicici"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono-num text-white focus:outline-none focus:border-[#FF5A1F]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prof-paytm" className="block text-xs font-medium text-slate-300">
                Paytm Number (10 digits) *
              </label>
              <input
                id="prof-paytm"
                type="tel"
                required
                inputMode="numeric"
                minLength={10}
                maxLength={VALIDATION.PAYTM_MAX}
                value={paytmNumber}
                onChange={(e) => setPaytmNumber(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="9876543210"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono-num text-white focus:outline-none focus:border-[#FF5A1F]"
              />
            </div>
          </div>
        </div>

        {feedback && (
          <div
            className={`p-3 rounded-xl border flex items-center gap-2 text-xs ${
              feedback.ok
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                : 'bg-red-500/10 border-red-500/25 text-red-300'
            }`}
          >
            {feedback.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.msg}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl bg-[#FF5A1F] hover:bg-[#e84e17] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
        >
          {saving ? 'Saving Profile...' : 'Save Free Fire ID & Payout Details'}
        </button>
      </form>
    </div>
  );
}
