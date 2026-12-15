import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Check, Copy, KeyRound, Lock, RefreshCw, Trophy, X } from 'lucide-react';
import { fetchMatchResults, fetchRoomSecret } from '../lib/battlezoneService';
import type { MatchResult, Registration, RoomSecret, Tournament } from '../types/battlezone';

interface RoomAndResultsModalProps {
  tournament: Tournament;
  registration?: Registration;
  onClose: () => void;
}

export function RoomAndResultsModal({
  tournament,
  registration,
  onClose,
}: RoomAndResultsModalProps) {
  const [roomSecret, setRoomSecret] = useState<RoomSecret | null>(null);
  const [results, setResults] = useState<MatchResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [copiedField, setCopiedField] = useState<'id' | 'pass' | null>(null);

  const loadRoomAndResults = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const tasks: Promise<void>[] = [];
      if (registration && tournament.roomPublished) {
        tasks.push(
          fetchRoomSecret(tournament.id).then((secret) => {
            setRoomSecret(secret);
          }),
        );
      }
      if (tournament.status === 'completed') {
        tasks.push(
          fetchMatchResults(tournament.id).then((rows) => {
            setResults(rows);
          }),
        );
      }
      await Promise.all(tasks);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Could not load room details. Check your internet connection and retry.',
      );
    } finally {
      setLoading(false);
    }
  }, [tournament.id, tournament.roomPublished, tournament.status, registration]);

  useEffect(() => {
    void loadRoomAndResults();
  }, [loadRoomAndResults]);

  function copyValue(val: string, field: 'id' | 'pass') {
    void navigator.clipboard?.writeText(val);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1600);
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-xl bg-[#121620] border border-white/10 rounded-t-3xl sm:rounded-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto">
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

        {registration && (
          <div className="p-4 rounded-xl bg-[#090B10] border border-white/[0.08] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <KeyRound className="w-4 h-4 text-[#FF5A1F]" />
                Custom Room Credentials
              </div>
              <span className="text-xs font-mono-num text-slate-400">
                Slot #{registration.slotNumber} · {registration.ffIgn}
              </span>
            </div>

            {loading ? (
              <p className="text-xs text-slate-400">Loading room details...</p>
            ) : loadError && tournament.roomPublished ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-300">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{loadError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void loadRoomAndResults()}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry
                </button>
              </div>
            ) : tournament.roomPublished && roomSecret ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-[#121620] border border-white/[0.08] flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] text-slate-400">Room ID</div>
                      <div className="font-mono-num text-base font-bold text-white">
                        {roomSecret.roomId}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyValue(roomSecret.roomId, 'id')}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedField === 'id' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>

                  <div className="p-3 rounded-xl bg-[#121620] border border-white/[0.08] flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] text-slate-400">Password</div>
                      <div className="font-mono-num text-base font-bold text-white">
                        {roomSecret.roomPassword}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyValue(roomSecret.roomPassword, 'pass')}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedField === 'pass' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                </div>
                {roomSecret.note && (
                  <p className="text-xs text-slate-300">{roomSecret.note}</p>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2.5 text-xs text-slate-400 py-1">
                <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                <span>
                  Room ID and Password are hidden until the Admin publishes them 15 minutes before match start.
                </span>
              </div>
            )}
          </div>
        )}

        {tournament.status === 'completed' && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Trophy className="w-4 h-4 text-emerald-400" />
              Final Leaderboard &amp; Payouts
            </div>
            {loading ? (
              <p className="text-xs text-slate-400">Loading match leaderboard...</p>
            ) : results.length === 0 ? (
              <p className="text-xs text-slate-400">
                Final leaderboard has not been published yet.
              </p>
            ) : (
              <div className="rounded-xl border border-white/[0.08] overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#090B10] text-slate-400">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">Rank</th>
                      <th className="py-2.5 px-3 font-medium">Player IGN</th>
                      <th className="py-2.5 px-3 font-medium text-right">Kills</th>
                      <th className="py-2.5 px-3 font-medium text-right">Prize</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] bg-[#0E121B]">
                    {results.map((r) => (
                      <tr key={r.id}>
                        <td className="py-2.5 px-3 font-mono-num font-bold text-white">
                          {r.rank > 0 ? `#${r.rank}` : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-slate-200">
                          <div className="font-semibold">{r.ffIgn}</div>
                          {r.teamName && (
                            <div className="text-[11px] text-slate-400">{r.teamName}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num text-slate-200">
                          {r.kills}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-emerald-400">
                          ₹{r.prizeWon.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
