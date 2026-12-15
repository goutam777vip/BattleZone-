import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Crosshair,
  KeyRound,
  Smartphone,
  Trophy,
} from 'lucide-react';
import { getMapImage, MEDIA_ASSETS } from '../lib/mediaAssets';
import type { Registration, Tournament, TournamentMode, TournamentStatus } from '../types/battlezone';

interface HomeViewProps {
  tournaments: Tournament[];
  loading: boolean;
  registrations: Registration[];
  onJoinClick: (tournament: Tournament) => void;
  onInspectMatch: (tournament: Tournament) => void;
  onInstallAndroid: () => void;
}

const MODE_FILTERS: Array<'All' | TournamentMode> = ['All', 'Solo', 'Duo', 'Squad', 'Clash Squad'];
const STATUS_FILTERS: Array<'All' | TournamentStatus> = ['All', 'upcoming', 'live', 'completed'];

export function HomeView({
  tournaments,
  loading,
  registrations,
  onJoinClick,
  onInspectMatch,
  onInstallAndroid,
}: HomeViewProps) {
  const [modeFilter, setModeFilter] = useState<'All' | TournamentMode>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | TournamentStatus>('All');
  const [onlyFree, setOnlyFree] = useState(false);

  const joinedSet = useMemo(() => {
    return new Set(registrations.map((r) => r.tournamentId));
  }, [registrations]);

  const filteredTournaments = useMemo(() => {
    return tournaments
      .filter((t) => t.status !== 'cancelled')
      .filter((t) => (modeFilter === 'All' ? true : t.mode === modeFilter))
      .filter((t) => (statusFilter === 'All' ? true : t.status === statusFilter))
      .filter((t) => (onlyFree ? t.entryFee === 0 : true))
      .sort((a, b) => {
        const order: Record<TournamentStatus, number> = {
          live: 0,
          upcoming: 1,
          completed: 2,
          cancelled: 3,
        };
        return order[a.status] - order[b.status];
      });
  }, [tournaments, modeFilter, statusFilter, onlyFree]);

  return (
    <div className="space-y-8">
      {/* Hero Arena */}
      <section className="relative overflow-hidden rounded-3xl bg-[#121620] border border-white/[0.08]">
        <div className="relative h-64 sm:h-72 lg:h-80 w-full">
          <img
            src={MEDIA_ASSETS.heroArena}
            alt="Battlezone Free Fire Arena"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#090B10] via-[#090B10]/70 to-black/30" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#090B10]/90 via-[#090B10]/45 to-transparent" />

          <div className="absolute inset-0 p-5 sm:p-8 flex flex-col justify-end lg:justify-center">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs sm:text-sm font-medium text-[#FF8A5B]">
                Battlezone for Android · Daily Free Fire Cash Matches
              </p>
              <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-[0.98] text-balance">
                Drop in daily, claim custom rooms, win real cash.
              </h1>
              <p className="text-sm sm:text-base text-slate-300 max-w-xl leading-relaxed">
                Compete across Bermuda, Purgatory, and Kalahari in verified Solo, Duo, Squad, and Clash Squad lobbies with instant UPI and Paytm wallet payouts.
              </p>
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <a
                  href="#daily-tournaments"
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF5A1F] hover:bg-[#e84e17] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <Crosshair className="w-4 h-4" />
                  Browse Matches
                </a>
                <button
                  type="button"
                  onClick={onInstallAndroid}
                  className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Smartphone className="w-4 h-4" />
                  Get Android App
                </button>
              </div>
            </div>
          </div>
        </div>

      </section>

      {/* Daily Tournaments */}
      <section id="daily-tournaments" className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-bold tracking-tight text-white">
              Daily Free Fire Tournaments
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              Select a match mode and register with your Free Fire In-Game Name and numeric UID.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-[#121620] border border-white/[0.08] rounded-xl overflow-x-auto max-w-full">
              {MODE_FILTERS.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setModeFilter(mode)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    modeFilter === mode
                      ? 'bg-[#FF5A1F] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#121620] border border-white/[0.08] rounded-xl">
              {STATUS_FILTERS.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === st
                      ? 'bg-white/15 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setOnlyFree((v) => !v)}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                onlyFree
                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                  : 'bg-[#121620] border-white/[0.08] text-slate-300 hover:text-white'
              }`}
            >
              Free Matches Only
            </button>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-80 rounded-2xl bg-[#121620] border border-white/[0.08] p-5 animate-pulse"
              />
            ))}
          </div>
        ) : filteredTournaments.length === 0 ? (
          <div className="rounded-2xl bg-[#121620] border border-white/[0.08] p-10 text-center space-y-3">
            <Trophy className="w-8 h-8 text-slate-500 mx-auto" />
            <h3 className="font-display text-2xl font-bold text-white">No matches match this filter</h3>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              Switch your mode or status filter above, or check back shortly when new custom rooms are scheduled by the Battlezone admin.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredTournaments.map((t) => {
              const isJoined = joinedSet.has(t.id);
              const isFull = t.filledSlots >= t.maxSlots;
              const fillPct = Math.min(100, Math.round((t.filledSlots / t.maxSlots) * 100));

              return (
                <article
                  key={t.id}
                  className="bg-[#121620] border border-white/[0.08] rounded-2xl overflow-hidden flex flex-col justify-between transition-transform duration-150 hover:-translate-y-0.5"
                >
                  <div>
                    <div className="relative h-40 w-full bg-slate-900">
                      <img
                        src={getMapImage(t.map)}
                        alt={`${t.map} Free Fire Arena`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#121620] via-black/35 to-transparent" />
                      <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between gap-2 text-xs font-medium text-slate-200">
                        <span className="truncate">
                          {t.map} · {t.mode} · {t.startTime}
                        </span>
                        <span
                          className={`uppercase tracking-wider text-[11px] font-bold shrink-0 ${
                            t.status === 'live'
                              ? 'text-[#FF5A1F]'
                              : t.status === 'completed'
                                ? 'text-emerald-400'
                                : 'text-slate-200'
                          }`}
                        >
                          {t.status}
                        </span>
                      </div>
                    </div>

                    <div className="p-5 space-y-4">
                      <div>
                        <h3 className="font-display text-2xl font-bold text-white leading-tight truncate">
                          {t.title}
                        </h3>
                        <p className="text-xs text-slate-400 mt-1 line-clamp-2">{t.rulesSummary}</p>
                      </div>

                      <div className="grid grid-cols-3 gap-3 py-3 border-y border-white/[0.08]">
                        <div>
                          <div className="text-[11px] text-slate-400">Prize Pool</div>
                          <div className="font-mono-num text-base font-bold text-emerald-400">
                            ₹{t.prizePool.toLocaleString('en-IN')}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-400">Per Kill</div>
                          <div className="font-mono-num text-base font-bold text-white">
                            ₹{t.perKillReward}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-400">Entry Fee</div>
                          <div className="font-mono-num text-base font-bold text-[#FF8A5B]">
                            {t.entryFee === 0 ? 'Free' : `₹${t.entryFee}`}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-400">Lobby Slots</span>
                          <span className="font-mono-num font-semibold text-slate-200">
                            {t.filledSlots} / {t.maxSlots} Joined
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#FF5A1F] transition-all"
                            style={{ width: `${fillPct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="px-5 pb-5 flex items-center gap-2.5">
                    {isJoined ? (
                      <button
                        type="button"
                        onClick={() => onInspectMatch(t)}
                        className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <KeyRound className="w-4 h-4" />
                        {t.roomPublished ? 'View Room ID & Pass' : 'Joined · Room Pending'}
                      </button>
                    ) : t.status === 'completed' ? (
                      <button
                        type="button"
                        onClick={() => onInspectMatch(t)}
                        className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Trophy className="w-4 h-4 text-emerald-400" />
                        View Match Results
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={t.status !== 'upcoming' || isFull}
                        onClick={() => onJoinClick(t)}
                        className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF5A1F] hover:bg-[#e84e17] disabled:bg-white/[0.06] disabled:text-slate-500 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {isFull ? (
                          'Lobby Full'
                        ) : t.status === 'live' ? (
                          'Match In Progress'
                        ) : (
                          <>
                            Join Match ({t.entryFee === 0 ? 'Free' : `₹${t.entryFee}`})
                            <ArrowUpRight className="w-4 h-4" />
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
