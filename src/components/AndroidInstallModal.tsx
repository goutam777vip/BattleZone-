import { Download, X } from 'lucide-react';

interface AndroidInstallModalProps {
  canPromptInstall: boolean;
  onPromptInstall: () => void;
  onClose: () => void;
}

export function AndroidInstallModal({
  canPromptInstall,
  onPromptInstall,
  onClose,
}: AndroidInstallModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-md bg-[#121620] border border-white/10 rounded-t-3xl sm:rounded-2xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/Neon_Battlezone_Tournament_Emblem_53d6f94e.png"
              alt="Battlezone Android App Icon"
              className="w-12 h-12 rounded-xl object-cover border border-white/10 shrink-0"
            />
            <div>
              <h3 className="font-display text-2xl font-bold text-white">Battlezone for Android</h3>
              <p className="text-xs text-slate-400">One-tap home screen installation</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/[0.06] text-slate-300 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <ol className="space-y-3 text-sm text-slate-300">
          <li className="flex items-start gap-3">
            <span className="font-mono-num text-xs font-bold text-[#FF8A5B] mt-0.5">01.</span>
            <span>Open Battlezone in Google Chrome on your Android phone.</span>
          </li>
          <li className="flex items-start gap-3">
            <span className="font-mono-num text-xs font-bold text-[#FF8A5B] mt-0.5">02.</span>
            <span>Tap the browser menu (three dots in the top-right corner).</span>
          </li>
          <li className="flex items-start gap-3">
            <span className="font-mono-num text-xs font-bold text-[#FF8A5B] mt-0.5">03.</span>
            <span>
              Select <strong className="text-white">Add to Home screen</strong> or{' '}
              <strong className="text-white">Install app</strong> to launch Battlezone full-screen like a native Android app.
            </span>
          </li>
        </ol>

        {canPromptInstall ? (
          <button
            type="button"
            onClick={onPromptInstall}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#FF5A1F] hover:bg-[#e84e17] text-white text-sm font-semibold cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Install Battlezone Now
          </button>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[48px] rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white text-sm font-semibold cursor-pointer"
          >
            Got it
          </button>
        )}
      </div>
    </div>
  );
}
