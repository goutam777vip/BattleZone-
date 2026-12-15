import { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, Crosshair, Flame, RefreshCw, Trophy } from 'lucide-react';
import { fetchGlobalLeaderboard } from '../lib/battlezoneService';
import type { BattlezoneUser, LeaderboardEntry } from '../types/battlezone';

interface LeaderboardViewProps {
  user: BattlezoneUser | null;
}

type SortKey = 'winnings' | 'kills' | 'matches';

export function LeaderboardView({ user }: LeaderboardViewProps) {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState<SortKey>('winnings');

  const loadLeaderboard = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchGlobalLeaderboard();
      setEntries(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  const ranked = useMemo(() => {
    const copy = [...entries];
    copy.sort((a, b) => {
      if (sortBy === 'kills') {
        return b.totalKills - a.totalKills || b.totalWinnings - a.totalWinnings;
      }
      if (sortBy === 'matches') {
        return b.matchesPlayed - a.matchesPlayed || b.totalWinnings - a.totalWinnings;
      }
      return b.totalWinnings - a.totalWinnings || b.totalKills - a.totalKills;
    });
    return copy;
  }, [entries, sortBy]);

  const myRankIndex = user ? ranked.findIndex((e) => e.uid === user.uid) : -1;
  const topThree = ranked.slice(0, 3);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
            Battlezone Leaderboard
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Top Free Fire players ranked by verified tournament cash winnings, kills, and matches played.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#121620] border border-white/[0.08] rounded-xl">
            {(
              [
                { id: 'winnings', label: 'Cash Won' },
                { id: 'kills', label: 'Kills' },
                { id: 'matches', label: 'Matches' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSortBy(opt.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  sortBy === opt.id
                    ? 'bg-[#FF5A1F] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={loadLeaderboard}
            aria-label="Refresh leaderboard"
            className="min-h-[42px] px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {user && myRankIndex >= 0 && (
        <div className="p-4 rounded-2xl bg-[#121620] border border-[#FF5A1F]/40 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FF5A1F]/15 text-[#FF5A1F] font-display text-xl font-extrabold flex items-center justify-center">
              #{myRankIndex + 1}
            </div>
            <div>
              <div className="text-sm font-semibold text-white">
                Your Global Standing · {ranked[myRankIndex].ffIgn}
              </div>
              <div className="text-xs font-mono-num text-slate-400">
                {ranked[myRankIndex].userCode || 'Battlezone Player'} ·{' '}
                {ranked[myRankIndex].totalKills} Kills · {ranked[myRankIndex].matchesPlayed} Matches
              </div>
            </div>
          </div>
          <div className="font-display text-2xl font-extrabold text-emerald-400 tabular-nums">
            ₹{ranked[myRankIndex].totalWinnings.toLocaleString('en-IN')}
          </div>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-36 rounded-2xl bg-[#121620] border border-white/[0.08] animate-pulse"
            />
          ))}
        </div>
      ) : ranked.length === 0 ? (
        <div className="rounded-2xl bg-[#121620] border border-white/[0.08] p-10 text-center space-y-3">
          <Trophy className="w-8 h-8 text-slate-500 mx-auto" />
          <h2 className="font-display text-2xl font-bold text-white">Leaderboard Warming Up</h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Player rankings populate automatically as contenders sign in and compete in daily Battlezone matches.
          </p>
        </div>
      ) : (
        <>
          {/* Top 3 Podium */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {topThree.map((player, idx) => {
              const rankColors = [
                'border-amber-400/50 bg-[#171C28]',
                'border-slate-300/35 bg-[#121620]',
                'border-orange-500/35 bg-[#121620]',
              ];
              const medalColors = ['text-amber-400', 'text-slate-200', 'text-[#FF8A5B]'];
              return (
                <div
                  key={player.uid}
                  className={`rounded-2xl border p-5 space-y-3 ${rankColors[idx]}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-display text-2xl font-extrabold ${medalColors[idx]}`}>
                      #{idx + 1} Rank
                    </span>
                    <Award className={`w-5 h-5 ${medalColors[idx]}`} />
                  </div>
                  <div>
                    <div className="font-display text-2xl font-bold text-white truncate">
                      {player.ffIgn}
                    </div>
                    <div className="text-xs font-mono-num text-slate-400">
                      {player.userCode || 'Battlezone Contender'}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/[0.08] text-xs">
                    <div>
                      <div className="text-slate-400">Won</div>
                      <div className="font-mono-num font-bold text-emerald-400">
                        ₹{player.totalWinnings.toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Kills</div>
                      <div className="font-mono-num font-bold text-white">{player.totalKills}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Matches</div>
                      <div className="font-mono-num font-bold text-slate-200">
                        {player.matchesPlayed}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Full Standings Table */}
          <div className="bg-[#121620] border border-white/[0.08] rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#090B10] text-slate-400">
                  <tr>
                    <th className="py-3.5 px-4">Rank</th>
                    <th className="py-3.5 px-4">Player IGN &amp; User ID</th>
                    <th className="py-3.5 px-4 text-right">Matches</th>
                    <th className="py-3.5 px-4 text-right">Kills</th>
                    <th className="py-3.5 px-4 text-right">Cash Won</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {ranked.map((player, index) => {
                    const isMe = user?.uid === player.uid;
                    return (
                      <tr key={player.uid} className={isMe ? 'bg-[#FF5A1F]/10' : ''}>
                        <td className="py-3.5 px-4 font-mono-num font-bold text-white">
                          #{index + 1}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-white flex items-center gap-1.5">
                            <span>{player.ffIgn}</span>
                            {isMe && <span className="text-[11px] text-[#FF8A5B]">(You)</span>}
                          </div>
                          {player.userCode && (
                            <div className="text-[11px] font-mono-num text-slate-400">
                              {player.userCode}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-num text-slate-300">
                          {player.matchesPlayed}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-num text-white">
                          <span className="inline-flex items-center gap-1">
                            <Crosshair className="w-3 h-3 text-[#FF8A5B]" />
                            {player.totalKills}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-num font-bold text-emerald-400">
                          <span className="inline-flex items-center gap-1">
                            {index === 0 && <Flame className="w-3.5 h-3.5 text-amber-400" />}
                            ₹{player.totalWinnings.toLocaleString('en-IN')}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
