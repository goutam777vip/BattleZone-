import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Copy,
  ExternalLink,
  Smartphone,
  Wallet,
} from 'lucide-react';
import {
  DEFAULT_PAYMENT_SETTINGS,
  submitUpiDeposit,
  submitWithdrawalRequest,
} from '../lib/battlezoneService';
import type { BattlezoneUser, PaymentSettings, WalletTransaction } from '../types/battlezone';
import { QrCodeCanvas } from './QrCodeCanvas';

interface WalletViewProps {
  user: BattlezoneUser | null;
  transactions: WalletTransaction[];
  paymentSettings: PaymentSettings | null;
  onSignIn: () => void;
  onRefreshUserAndTx: () => Promise<void>;
}

const QUICK_AMOUNTS = [50, 100, 250, 500];

export function WalletView({
  user,
  transactions,
  paymentSettings,
  onSignIn,
  onRefreshUserAndTx,
}: WalletViewProps) {
  const [mode, setMode] = useState<'deposit' | 'withdraw'>('deposit');
  const [gateway, setGateway] = useState<'UPI' | 'Paytm'>('UPI');
  const [amount, setAmount] = useState<string>('100');
  const [utrOrRef, setUtrOrRef] = useState<string>('');
  const [payoutTarget, setPayoutTarget] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [customQrFailed, setCustomQrFailed] = useState(false);

  const settings = paymentSettings || DEFAULT_PAYMENT_SETTINGS;
  const customQrSrc = (settings.qrImageUrl || '').trim();
  const hasValidCustomQr =
    !customQrFailed &&
    (/^https:\/\/.+/i.test(customQrSrc) ||
      /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(customQrSrc));

  useEffect(() => {
    setCustomQrFailed(false);
  }, [customQrSrc]);

  const numericAmount = Math.max(0, Math.round(Number(amount) || 0));

  const upiUri = `upi://pay?pa=${encodeURIComponent(settings.merchantUpiId)}&pn=${encodeURIComponent(
    settings.merchantName,
  )}&am=${numericAmount || settings.minDeposit}&cu=INR&tn=${encodeURIComponent(
    'Battlezone Wallet Topup',
  )}`;

  const paytmUri = `paytmmp://pay?pa=${encodeURIComponent(settings.merchantUpiId)}&pn=${encodeURIComponent(
    settings.merchantName,
  )}&am=${numericAmount || settings.minDeposit}&cu=INR&tn=${encodeURIComponent(
    'Battlezone Wallet Topup',
  )}`;

  if (!user) {
    return (
      <div className="bg-[#121620] border border-white/[0.08] rounded-2xl p-8 text-center space-y-4 max-w-lg mx-auto">
        <Wallet className="w-9 h-9 text-emerald-400 mx-auto" />
        <h2 className="font-display text-3xl font-bold text-white">Sign in to open Wallet</h2>
        <p className="text-sm text-slate-400">
          Add match cash securely via UPI or Paytm and withdraw tournament winnings directly to your account.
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

  function handleCopyMerchant() {
    const val = gateway === 'Paytm' && settings.paytmNumber ? settings.paytmNumber : settings.merchantUpiId;
    void navigator.clipboard?.writeText(val);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 1600);
  }

  async function handleDepositSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setFeedback(null);
    if (numericAmount < settings.minDeposit) {
      setFeedback({ type: 'err', text: `Minimum deposit is ₹${settings.minDeposit}.` });
      return;
    }
    setSubmitting(true);
    try {
      await submitUpiDeposit(user, {
        amount: numericAmount,
        method: gateway,
        utrOrRef,
      });
      setUtrOrRef('');
      setFeedback({
        type: 'ok',
        text: `${gateway} deposit request for ₹${numericAmount} submitted. Wallet credits once verified by Admin.`,
      });
      await onRefreshUserAndTx();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to submit deposit request.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleWithdrawSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setFeedback(null);
    const target = payoutTarget.trim() || (gateway === 'UPI' ? user.upiId : user.paytmNumber);
    if (numericAmount < settings.minWithdraw) {
      setFeedback({ type: 'err', text: `Minimum withdrawal is ₹${settings.minWithdraw}.` });
      return;
    }
    if (numericAmount > user.winningBalance) {
      setFeedback({ type: 'err', text: 'Withdrawal cannot exceed your Winning Cash balance.' });
      return;
    }
    if (target.length < 5) {
      setFeedback({
        type: 'err',
        text: `Enter a valid ${gateway === 'UPI' ? 'UPI ID' : 'Paytm number'}.`,
      });
      return;
    }

    setSubmitting(true);
    try {
      await submitWithdrawalRequest(user, {
        amount: numericAmount,
        method: gateway,
        payoutTarget: target,
      });
      setFeedback({
        type: 'ok',
        text: `Withdrawal of ₹${numericAmount} via ${gateway} requested. Payouts settle within 1–2 hours.`,
      });
      await onRefreshUserAndTx();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not process withdrawal.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
          Battlezone Wallet
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Instant UPI QR, Paytm gateway top-ups, and verified cash winnings withdrawal.
        </p>
      </div>

      {/* Balance Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-[#121620] border border-white/[0.08] rounded-2xl p-5">
          <div className="text-xs text-slate-400">Deposit Cash</div>
          <div className="font-display text-4xl font-extrabold text-white tabular-nums mt-1">
            ₹{user.depositBalance.toLocaleString('en-IN')}
          </div>
          <div className="text-xs text-slate-400 mt-2">Added via UPI &amp; Paytm for match entries</div>
        </div>
        <div className="bg-[#121620] border border-white/[0.08] rounded-2xl p-5">
          <div className="text-xs text-slate-400">Winning Cash (Withdrawable)</div>
          <div className="font-display text-4xl font-extrabold text-emerald-400 tabular-nums mt-1">
            ₹{user.winningBalance.toLocaleString('en-IN')}
          </div>
          <div className="text-xs text-slate-400 mt-2">
            Min withdrawal ₹{settings.minWithdraw} via UPI / Paytm
          </div>
        </div>
      </div>

      {/* Payment Gateway + Transaction Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Add Cash / Withdraw Gateway */}
        <section className="lg:col-span-5 bg-[#121620] border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#090B10] border border-white/[0.08] rounded-xl">
            <button
              type="button"
              onClick={() => {
                setMode('deposit');
                setFeedback(null);
              }}
              className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                mode === 'deposit' ? 'bg-[#FF5A1F] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Add Cash
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('withdraw');
                setFeedback(null);
                setPayoutTarget(gateway === 'UPI' ? user.upiId : user.paytmNumber);
              }}
              className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                mode === 'withdraw' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Withdraw
            </button>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-300">Payment Channel</div>
            <div className="grid grid-cols-2 gap-2.5">
              {(['UPI', 'Paytm'] as const).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => {
                    setGateway(ch);
                    if (mode === 'withdraw') {
                      setPayoutTarget(ch === 'UPI' ? user.upiId : user.paytmNumber);
                    }
                  }}
                  className={`min-h-[44px] px-4 py-2.5 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
                    gateway === ch
                      ? 'bg-white/10 border-[#FF5A1F] text-white'
                      : 'bg-[#090B10] border-white/[0.08] text-slate-400 hover:text-white'
                  }`}
                >
                  {ch === 'UPI' ? 'UPI (GPay / PhonePe)' : 'Paytm Wallet / UPI'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="wallet-amount" className="block text-xs font-medium text-slate-300">
              Amount (INR)
            </label>
            <div className="grid grid-cols-4 gap-2">
              {QUICK_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setAmount(String(amt))}
                  className={`min-h-[38px] rounded-lg border text-xs font-mono-num font-semibold transition-colors cursor-pointer ${
                    Number(amount) === amt
                      ? 'bg-[#FF5A1F]/20 border-[#FF5A1F] text-white'
                      : 'bg-[#090B10] border-white/[0.08] text-slate-300 hover:text-white'
                  }`}
                >
                  ₹{amt}
                </button>
              ))}
            </div>
            <input
              id="wallet-amount"
              type="number"
              min={10}
              max={100000}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#090B10] border border-white/10 text-base font-mono-num font-bold text-white focus:outline-none focus:border-[#FF5A1F]"
            />
          </div>

          {mode === 'deposit' ? (
            <form onSubmit={handleDepositSubmit} className="space-y-4">
              <div className="p-4 rounded-xl bg-[#090B10] border border-white/[0.08] space-y-4 text-center">
                <div className="text-xs text-slate-400">
                  Scan QR or tap below to pay{' '}
                  <span className="font-mono-num font-semibold text-white">
                    ₹{numericAmount || settings.minDeposit}
                  </span>{' '}
                  via {gateway}
                </div>

                <div className="flex justify-center">
                  {hasValidCustomQr ? (
                    <div className="bg-white p-2.5 rounded-2xl inline-flex items-center justify-center">
                      <img
                        src={customQrSrc}
                        alt="UPI Payment QR Code"
                        referrerPolicy="no-referrer"
                        onError={() => setCustomQrFailed(true)}
                        className="w-[180px] h-[180px] object-contain rounded-lg block"
                      />
                    </div>
                  ) : (
                    <QrCodeCanvas value={upiUri} size={164} />
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#121620] border border-white/[0.08] text-xs">
                  <span className="font-mono-num text-slate-200 truncate">
                    {gateway === 'Paytm' && settings.paytmNumber
                      ? `Paytm: ${settings.paytmNumber}`
                      : settings.merchantUpiId}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyMerchant}
                    className="inline-flex items-center gap-1 text-[#FF8A5B] font-semibold shrink-0 cursor-pointer"
                  >
                    {copiedUpi ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedUpi ? 'Copied' : 'Copy'}
                  </button>
                </div>

                <a
                  href={gateway === 'Paytm' ? paytmUri : upiUri}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white text-sm font-semibold transition-colors"
                >
                  <Smartphone className="w-4 h-4 text-[#FF5A1F]" />
                  Pay ₹{numericAmount || settings.minDeposit} in {gateway} App
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                </a>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="utr-input" className="block text-xs font-medium text-slate-300">
                  12-Digit UTR / Paytm Reference ID
                </label>
                <input
                  id="utr-input"
                  type="text"
                  required
                  value={utrOrRef}
                  onChange={(e) => setUtrOrRef(e.target.value)}
                  placeholder="e.g. 434512890341"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono-num text-white placeholder:text-slate-500 focus:outline-none focus:border-[#FF5A1F]"
                />
              </div>

              {feedback && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                    feedback.type === 'ok'
                      ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                      : 'bg-red-500/10 border-red-500/25 text-red-300'
                  }`}
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{feedback.text}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] rounded-xl bg-[#FF5A1F] hover:bg-[#e84e17] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {submitting ? 'Submitting UTR...' : 'Verify & Submit Deposit'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleWithdrawSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="payout-target" className="block text-xs font-medium text-slate-300">
                  {gateway === 'UPI' ? 'Your UPI ID' : 'Your Paytm Number'}
                </label>
                <input
                  id="payout-target"
                  type="text"
                  required
                  value={payoutTarget}
                  onChange={(e) => setPayoutTarget(e.target.value)}
                  placeholder={gateway === 'UPI' ? 'player@okaxis' : '9876543210'}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono-num text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                />
              </div>

              {feedback && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                    feedback.type === 'ok'
                      ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                      : 'bg-red-500/10 border-red-500/25 text-red-300'
                  }`}
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{feedback.text}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || user.winningBalance < settings.minWithdraw}
                className="w-full min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-white/10 disabled:text-slate-500 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {submitting
                  ? 'Requesting Payout...'
                  : `Withdraw ₹${numericAmount || settings.minWithdraw} via ${gateway}`}
              </button>
            </form>
          )}
        </section>

        {/* Right: Transaction History */}
        <section
          id="transaction-ledger"
          className="lg:col-span-7 bg-[#121620] border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold text-white">Transaction Ledger</h2>
            <span className="text-xs text-slate-400 tabular-nums">
              {transactions.length} records
            </span>
          </div>

          {transactions.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              No wallet transactions yet. Add cash via UPI/Paytm or join a tournament to start.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {transactions.map((tx) => {
                const isCredit =
                  tx.type === 'deposit' ||
                  tx.type === 'prize' ||
                  (tx.type === 'admin_adjustment' && tx.payoutTarget === 'credit');
                const statusColor =
                  tx.status === 'approved' || tx.status === 'completed'
                    ? 'text-emerald-400'
                    : tx.status === 'rejected'
                      ? 'text-red-400'
                      : 'text-amber-400';

                return (
                  <div
                    key={tx.id}
                    className="py-3.5 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          isCredit
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-white/[0.06] text-slate-300'
                        }`}
                      >
                        {isCredit ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {tx.note || tx.type}
                        </div>
                        <div className="text-xs text-slate-400 flex items-center gap-1.5 truncate">
                          <span>{tx.method}</span>
                          <span aria-hidden="true">·</span>
                          <span className={`capitalize font-medium ${statusColor}`}>
                            {tx.status}
                          </span>
                          {tx.utrOrRef && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-num truncate">Ref: {tx.utrOrRef}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div
                      className={`font-mono-num text-sm font-bold shrink-0 ${
                        isCredit ? 'text-emerald-400' : 'text-slate-200'
                      }`}
                    >
                      {isCredit ? '+' : '-'}₹{tx.amount.toLocaleString('en-IN')}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
