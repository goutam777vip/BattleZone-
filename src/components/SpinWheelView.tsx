import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, Gift, LogIn, Sparkles, Trophy } from 'lucide-react';
import { claimSpinWheelReward, fetchMySpinClaim } from '../lib/battlezoneService';
import type { BattlezoneUser, SpinClaim } from '../types/battlezone';

interface SpinWheelViewProps {
  user: BattlezoneUser | null;
  onSignIn: () => void;
  onRewardClaimed: () => Promise<void>;
}

interface WheelSegment {
  label: string;
  amount: number;
  weight: number;
  fill: string;
}

const WHEEL_SEGMENTS: WheelSegment[] = [
  { label: '₹2', amount: 2, weight: 26, fill: '#1E2739' },
  { label: '₹10', amount: 10, weight: 18, fill: '#FF5A1F' },
  { label: 'TRY AGAIN', amount: 0, weight: 14, fill: '#141925' },
  { label: '₹25', amount: 25, weight: 5, fill: '#059669' },
  { label: '₹5', amount: 5, weight: 24, fill: '#253147' },
  { label: '₹50', amount: 50, weight: 3, fill: '#C2410C' },
  { label: '₹0', amount: 0, weight: 0, fill: '#141925' },
  { label: '₹15', amount: 15, weight: 10, fill: '#10B981' },
];

const COOLDOWN_MS = 24 * 60 * 60 * 1000;

function pickWeightedSegmentIndex(): number {
  const totalWeight = WHEEL_SEGMENTS.reduce((sum, s) => sum + s.weight, 0);
  let r = Math.random() * totalWeight;
  for (let i = 0; i < WHEEL_SEGMENTS.length; i += 1) {
    r -= WHEEL_SEGMENTS[i].weight;
    if (r <= 0 && WHEEL_SEGMENTS[i].weight > 0) return i;
  }
  return 0;
}

function formatRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function SpinWheelView({ user, onSignIn, onRewardClaimed }: SpinWheelViewProps) {
  const [claim, setClaim] = useState<SpinClaim | null>(null);
  const [loading, setLoading] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [resultMsg, setResultMsg] = useState<{ ok: boolean; msg: string } | null>(null);

  const loadSpinState = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const data = await fetchMySpinClaim(user.uid);
      setClaim(data);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadSpinState();
  }, [loadSpinState]);

  const remainingMs = useMemo(() => {
    if (!claim?.lastSpinAt) return 0;
    const elapsed = nowMs - claim.lastSpinAt.toMillis();
    return Math.max(0, COOLDOWN_MS - elapsed);
  }, [claim, nowMs]);

  useEffect(() => {
    if (remainingMs <= 0) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [remainingMs]);

  async function handleSpin() {
    if (!user || spinning || remainingMs > 0) return;
    setResultMsg(null);
    setSpinning(true);

    const targetIndex = pickWeightedSegmentIndex();
    const segment = WHEEL_SEGMENTS[targetIndex];
    const segAngle = 360 / WHEEL_SEGMENTS.length;
    const desiredMod = (360 - (targetIndex * segAngle + segAngle / 2)) % 360;
    const currentMod = rotation % 360;
    const delta = (desiredMod - currentMod + 360) % 360;
    const nextRotation = rotation + 6 * 360 + delta;
    setRotation(nextRotation);

    window.setTimeout(async () => {
      try {
        const updatedClaim = await claimSpinWheelReward(user, segment.amount);
        setClaim(updatedClaim);
        setNowMs(Date.now());
        await onRewardClaimed();
        if (segment.amount > 0) {
          setResultMsg({
            ok: true,
            msg: `Jackpot! ₹${segment.amount} Deposit Cash has been credited directly to your Battlezone Wallet.`,
          });
        } else {
          setResultMsg({
            ok: true,
            msg: 'Better luck tomorrow! Come back in 24 hours for your next free spin.',
          });
        }
      } catch (err) {
        setResultMsg({
          ok: false,
          msg: err instanceof Error ? err.message : 'Spin claim could not be completed.',
        });
      } finally {
        setSpinning(false);
      }
    }, 4300);
  }

  if (!user) {
    return (
      <div className="bg-[#121620] border border-white/[0.08] rounded-2xl p-8 sm:p-10 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-[#FF5A1F]/15 text-[#FF5A1F] flex items-center justify-center mx-auto">
          <Sparkles className="w-6 h-6" />
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
          Daily Spin &amp; Wheel
        </h1>
        <p className="text-sm text-slate-400 max-w-md mx-auto">
          Sign in with Google to spin the Battlezone prize wheel once every 24 hours and win up to ₹50 Deposit Cash.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF5A1F] hover:bg-[#e84e17] text-white text-sm font-semibold transition-colors cursor-pointer"
        >
          <LogIn className="w-4 h-4" />
          Sign In to Spin
        </button>
      </div>
    );
  }

  const segCount = WHEEL_SEGMENTS.length;
  const segAngle = 360 / segCount;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
          Spin &amp; Wheel
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Spin once every 24 hours to win instant Deposit Cash rewards up to ₹50 for daily Free Fire matches.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Wheel Arena */}
        <div className="lg:col-span-7 bg-[#121620] border border-white/[0.08] rounded-2xl p-6 sm:p-8 flex flex-col items-center justify-center space-y-6">
          <div className="relative w-72 h-72 sm:w-80 sm:h-80 flex items-center justify-center">
            {/* Top Pointer */}
            <div
              aria-hidden="true"
              className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 w-0 h-0 border-l-[12px] border-r-[12px] border-t-[20px] border-l-transparent border-r-transparent border-t-[#FF5A1F] drop-shadow-lg"
            />

            {/* Rotating SVG Wheel */}
            <div
              className="w-full h-full rounded-full border-4 border-[#FF5A1F]/60 shadow-2xl overflow-hidden bg-[#090B10]"
              style={{
                transform: `rotate(${rotation}deg)`,
                transition: spinning
                  ? 'transform 4.2s cubic-bezier(0.15, 0.85, 0.2, 1)'
                  : 'none',
              }}
            >
              <svg viewBox="0 0 200 200" className="w-full h-full">
                {WHEEL_SEGMENTS.map((seg, i) => {
                  const startDeg = i * segAngle - 90;
                  const endDeg = startDeg + segAngle;
                  const startRad = (startDeg * Math.PI) / 180;
                  const endRad = (endDeg * Math.PI) / 180;
                  const x1 = 100 + 100 * Math.cos(startRad);
                  const y1 = 100 + 100 * Math.sin(startRad);
                  const x2 = 100 + 100 * Math.cos(endRad);
                  const y2 = 100 + 100 * Math.sin(endRad);

                  const midDeg = startDeg + segAngle / 2;
                  const midRad = (midDeg * Math.PI) / 180;
                  const tx = 100 + 62 * Math.cos(midRad);
                  const ty = 100 + 62 * Math.sin(midRad);

                  return (
                    <g key={`${seg.label}-${i}`}>
                      <path
                        d={`M 100 100 L ${x1} ${y1} A 100 100 0 0 1 ${x2} ${y2} Z`}
                        fill={seg.fill}
                        stroke="#090B10"
                        strokeWidth="1.5"
                      />
                      <text
                        x={tx}
                        y={ty}
                        fill="#FFFFFF"
                        fontSize={seg.label.length > 4 ? '7.5' : '11'}
                        fontWeight="800"
                        textAnchor="middle"
                        dominantBaseline="middle"
                        transform={`rotate(${midDeg + 90}, ${tx}, ${ty})`}
                      >
                        {seg.label}
                      </text>
                    </g>
                  );
                })}
                <circle cx="100" cy="100" r="18" fill="#090B10" stroke="#FF5A1F" strokeWidth="3" />
              </svg>
            </div>

            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <img
                src="/assets/aistudio/Neon_Battlezone_Tournament_Emblem_53d6f94e.png"
                alt="Battlezone Center"
                className="w-8 h-8 rounded-full object-cover"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={loading || spinning || remainingMs > 0}
            onClick={handleSpin}
            className="w-full sm:w-64 min-h-[48px] rounded-xl bg-[#FF5A1F] hover:bg-[#e84e17] disabled:bg-white/[0.08] disabled:text-slate-400 text-white text-sm font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
          >
            {spinning ? (
              'Spinning the Wheel...'
            ) : remainingMs > 0 ? (
              <>
                <Clock className="w-4 h-4" />
                Next Spin in {formatRemaining(remainingMs)}
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Spin &amp; Win Free Cash
              </>
            )}
          </button>

          {resultMsg && (
            <div
              className={`w-full p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
                resultMsg.ok
                  ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                  : 'bg-red-500/10 border-red-500/25 text-red-300'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{resultMsg.msg}</span>
            </div>
          )}
        </div>

        {/* Spin Stats & Rewards Table */}
        <div className="lg:col-span-5 space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-[#121620] border border-white/[0.08] rounded-2xl p-5">
              <div className="text-xs text-slate-400">Total Spins</div>
              <div className="font-display text-3xl font-extrabold text-white tabular-nums mt-1">
                {claim?.totalSpins || 0}
              </div>
            </div>
            <div className="bg-[#121620] border border-white/[0.08] rounded-2xl p-5">
              <div className="text-xs text-slate-400">Spin Cash Won</div>
              <div className="font-display text-3xl font-extrabold text-emerald-400 tabular-nums mt-1">
                ₹{(claim?.totalSpinWon || 0).toLocaleString('en-IN')}
              </div>
            </div>
          </div>

          <div className="bg-[#121620] border border-white/[0.08] rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2">
              <Gift className="w-5 h-5 text-[#FF5A1F]" />
              Wheel Prize Tiers
            </h2>
            <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
              {[2, 5, 10, 15, 25, 50].map((amt) => (
                <div
                  key={amt}
                  className="p-3 rounded-xl bg-[#090B10] border border-white/[0.06]"
                >
                  <div className="font-mono-num text-base font-bold text-emerald-400">
                    ₹{amt}
                  </div>
                  <div className="text-[11px] text-slate-400">Deposit Cash</div>
                </div>
              ))}
            </div>
            <p className="text-xs text-slate-400 flex items-center gap-2 leading-relaxed">
              <Trophy className="w-4 h-4 text-[#FF8A5B] shrink-0" />
              <span>
                Spin bonuses are added instantly to your Deposit Cash wallet and can be used to enter daily Free Fire matches.
              </span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
