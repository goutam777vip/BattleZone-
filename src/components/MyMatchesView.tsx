import { KeyRound, Lock, Swords, Trophy } from 'lucide-react';
import { getMapImage } from '../lib/mediaAssets';
import type { BattlezoneUser, Registration, Tournament } from '../types/battlezone';

interface MyMatchesViewProps {
  user: BattlezoneUser | null;
  registrations: Registration[];
  tournaments: Tournament[];
  onSignIn: () => void;
  onBrowseHome: () => void;
  onInspectMatch: (tournament: Tournament, registration: Registration) => void;
}

export function MyMatchesView({
  user,
  registrations,
  tournaments,
  onSignIn,
  onBrowseHome,
  onInspectMatch,
}: MyMatchesViewProps) {
  if (!user) {
    return (
      <div className="bg-[#121620] border border-white/[0.08] rounded-2xl p-8 text-center space-y-4 max-w-lg mx-auto">
        <Swords className="w-9 h-9 text-[#FF5A1F] mx-auto" />
        <h2 className="font-display text-3xl font-bold text-white">Sign in to view My Matches</h2>
        <p className="text-sm text-slate-400">
          Your joined Free Fire tournaments, assigned lobby slots, and Custom Room ID &amp; Password appear here.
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

  const tournamentMap = new Map(tournaments.map((t) => [t.id, t]));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">My Matches</h1>
          <p className="text-sm text-slate-400 mt-1">
            Access custom Room IDs, lobby slot numbers, and verified match payouts.
          </p>
        </div>
        <button
          type="button"
          onClick={onBrowseHome}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-sm font-semibold text-white whitespace-nowrap self-start cursor-pointer"
        >
          Find Daily Matches
        </button>
      </div>

      {registrations.length === 0 ? (
        <div className="bg-[#121620] border border-white/[0.08] rounded-2xl p-10 text-center space-y-3">
          <Swords className="w-8 h-8 text-slate-500 mx-auto" />
          <h3 className="font-display text-2xl font-bold text-white">No joined matches yet</h3>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Join an upcoming Bermuda, Purgatory, or Clash Squad tournament from the Menu to reserve your slot.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {registrations.map((reg) => {
            const tournament = tournamentMap.get(reg.tournamentId);
            const roomPublished = Boolean(tournament?.roomPublished);
            const isCompleted = tournament?.status === 'completed';

            return (
              <article
                key={reg.id}
                className="bg-[#121620] border border-white/[0.08] rounded-2xl overflow-hidden flex flex-col justify-between"
              >
                <div className="p-5 space-y-4">
                  <div className="flex items-start gap-4">
                    <img
                      src={tournament ? getMapImage(tournament.map) : getMapImage('Bermuda')}
                      alt={reg.tournamentTitle}
                      referrerPolicy="no-referrer"
                      className="w-20 h-20 rounded-xl object-cover shrink-0 border border-white/10"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-slate-400 truncate">
                        {tournament
                          ? `${tournament.map} · ${tournament.mode} · ${tournament.startTime}`
                          : 'Free Fire Match'}
                      </p>
                      <h3 className="font-display text-2xl font-bold text-white truncate mt-0.5">
                        {reg.tournamentTitle}
                      </h3>
                      <p className="text-xs font-mono-num text-slate-300 mt-1">
                        Slot #{reg.slotNumber} · IGN: {reg.ffIgn} · UID: {reg.ffUid}
                      </p>
                    </div>
                  </div>

                  {reg.resultDistributed || isCompleted ? (
                    <div className="grid grid-cols-3 gap-3 p-3.5 rounded-xl bg-[#090B10] border border-white/[0.06]">
                      <div>
                        <div className="text-[11px] text-slate-400">Final Rank</div>
                        <div className="font-mono-num text-base font-bold text-white">
                          {reg.rank > 0 ? `#${reg.rank}` : '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400">Kills</div>
                        <div className="font-mono-num text-base font-bold text-white">
                          {reg.kills}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400">Cash Won</div>
                        <div className="font-mono-num text-base font-bold text-emerald-400">
                          ₹{reg.prizeWon.toLocaleString('en-IN')}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-xl bg-[#090B10] border border-white/[0.06] flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-xs text-slate-300">
                        {roomPublished ? (
                          <KeyRound className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : (
                          <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                        )}
                        <span>
                          {roomPublished
                            ? 'Room ID & Password are live'
                            : 'Room credentials unlock 15m before start'}
                        </span>
                      </div>
                      <span className="font-mono-num text-xs font-semibold text-[#FF8A5B] shrink-0">
                        Paid ₹{reg.entryFeePaid}
                      </span>
                    </div>
                  )}
                </div>

                {tournament && (
                  <div className="px-5 pb-5">
                    <button
                      type="button"
                      onClick={() => onInspectMatch(tournament, reg)}
                      className={`w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                        roomPublished && !isCompleted
                          ? 'bg-[#FF5A1F] hover:bg-[#e84e17] text-white'
                          : 'bg-white/[0.06] hover:bg-white/[0.1] text-white'
                      }`}
                    >
                      {isCompleted ? (
                        <>
                          <Trophy className="w-4 h-4 text-emerald-400" />
                          View Match Leaderboard
                        </>
                      ) : (
                        <>
                          <KeyRound className="w-4 h-4" />
                          {roomPublished ? 'Get Room ID & Password' : 'Check Room Status'}
                        </>
                      )}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
