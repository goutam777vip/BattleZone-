import { useState, type FormEvent } from 'react';
import { AlertCircle, ShieldCheck, UserCheck, Wallet, X } from 'lucide-react';
import { joinTournamentAtomic } from '../lib/battlezoneService';
import {
  type BattlezoneUser,
  isPlayerMatchProfileComplete,
  type Tournament,
  VALIDATION,
} from '../types/battlezone';

interface JoinMatchModalProps {
  tournament: Tournament;
  user: BattlezoneUser;
  onClose: () => void;
  onSuccess: () => void;
  onGoToWallet: () => void;
  onGoToProfile: () => void;
}

export function JoinMatchModal({
  tournament,
  user,
  onClose,
  onSuccess,
  onGoToWallet,
  onGoToProfile,
}: JoinMatchModalProps) {
  const [ffIgn, setFfIgn] = useState(user.ffIgn || '');
  const [ffUid, setFfUid] = useState(user.ffUid || '');
  const [teamName, setTeamName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const totalBalance = user.depositBalance + user.winningBalance;
  const hasBalance = totalBalance >= tournament.entryFee;
  const profileCheck = isPlayerMatchProfileComplete(user);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    if (!profileCheck.complete) {
      setError(
        `Complete your Profile (${profileCheck.missing.join(', ')}) before joining any match.`,
      );
      return;
    }

    const cleanIgn = ffIgn.trim();
    const cleanUid = ffUid.replace(/[^0-9]/g, '');

    if (cleanIgn.length < VALIDATION.FF_IGN_MIN) {
      setError('Enter your exact Free Fire In-Game Name (min 2 characters).');
      return;
    }
    if (cleanUid.length < VALIDATION.FF_UID_MIN) {
      setError('Enter your numeric Free Fire UID (min 5 digits).');
      return;
    }
    if (!hasBalance) {
      setError(`Insufficient balance. You need ₹${tournament.entryFee - totalBalance} more.`);
      return;
    }

    setSubmitting(true);
    try {
      await joinTournamentAtomic(user, tournament, {
        ffIgn: cleanIgn,
        ffUid: cleanUid,
        teamName: tournament.mode === 'Solo' ? '' : teamName.trim() || `${cleanIgn} Squad`,
      });
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join tournament.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-lg bg-[#121620] border border-white/10 rounded-t-3xl sm:rounded-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#FF8A5B]">
              {tournament.map} · {tournament.mode} · {tournament.startTime}
            </p>
            <h3 className="font-display text-2xl font-bold text-white mt-0.5">
              {tournament.title}
            </h3>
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

        <div className="flex items-center justify-between p-4 rounded-xl bg-[#090B10] border border-white/[0.08]">
          <div className="flex items-center gap-3">
            <Wallet className="w-5 h-5 text-emerald-400" />
            <div>
              <div className="text-xs text-slate-400">Your Battlezone Wallet</div>
              <div className="font-mono-num text-base font-bold text-white">
                ₹{totalBalance.toLocaleString('en-IN')}
              </div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-slate-400">Entry Fee</div>
            <div className="font-mono-num text-base font-bold text-[#FF8A5B]">
              {tournament.entryFee === 0 ? 'Free' : `₹${tournament.entryFee}`}
            </div>
          </div>
        </div>

        {!profileCheck.complete ? (
          <div className="p-5 rounded-xl bg-[#090B10] border border-[#FF5A1F]/40 space-y-4">
            <div className="flex items-start gap-3">
              <UserCheck className="w-5 h-5 text-[#FF5A1F] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="text-sm font-semibold text-white">
                  Compulsory Profile Setup Required
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Save your Real Free Fire ID, Account &amp; Payout details in Profile before playing any match.
                </p>
                <p className="text-xs font-medium text-[#FF8A5B]">
                  Missing: {profileCheck.missing.join(', ')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onGoToProfile}
              className="w-full min-h-[44px] rounded-xl bg-[#FF5A1F] hover:bg-[#e84e17] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Complete Profile &amp; Payout Details
            </button>
          </div>
        ) : (
          <>
            {!hasBalance && (
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-between gap-3">
                <div className="text-xs text-amber-200">
                  Need ₹{tournament.entryFee - totalBalance} more to join this room.
                </div>
                <button
                  type="button"
                  onClick={onGoToWallet}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#FF5A1F] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Add Cash via UPI
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="join-ff-ign" className="block text-xs font-medium text-slate-300">
                  Free Fire In-Game Name (IGN)
                </label>
                <input
                  id="join-ff-ign"
                  type="text"
                  required
                  maxLength={VALIDATION.FF_IGN_MAX}
                  value={ffIgn}
                  onChange={(e) => setFfIgn(e.target.value)}
                  placeholder="e.g. BZ_SHADOW_OP"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#FF5A1F]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="join-ff-uid" className="block text-xs font-medium text-slate-300">
                  Free Fire Numeric UID
                </label>
                <input
                  id="join-ff-uid"
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={VALIDATION.FF_UID_MAX}
                  value={ffUid}
                  onChange={(e) => setFfUid(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="e.g. 1948275630"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono-num text-white placeholder:text-slate-500 focus:outline-none focus:border-[#FF5A1F]"
                />
              </div>

              {tournament.mode !== 'Solo' && (
                <div className="space-y-1.5">
                  <label htmlFor="join-team" className="block text-xs font-medium text-slate-300">
                    Squad / Team Name
                  </label>
                  <input
                    id="join-team"
                    type="text"
                    maxLength={VALIDATION.TEAM_NAME_MAX}
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="e.g. Team Phoenix"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#FF5A1F]"
                  />
                </div>
              )}

              {error && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 flex items-center gap-2 text-xs text-red-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex items-center gap-2 text-xs text-slate-400">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Custom Room ID &amp; Password appear in My Matches once published by Admin.</span>
              </div>

              <button
                type="submit"
                disabled={submitting || !hasBalance}
                className="w-full min-h-[48px] rounded-xl bg-[#FF5A1F] hover:bg-[#e84e17] disabled:bg-white/10 disabled:text-slate-500 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {submitting
                  ? 'Booking Slot...'
                  : `Confirm Entry (${tournament.entryFee === 0 ? 'Free' : `₹${tournament.entryFee}`})`}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
