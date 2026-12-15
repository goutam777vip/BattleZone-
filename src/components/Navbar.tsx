import { useEffect, useRef, useState } from 'react';
import {
  Gift,
  HelpCircle,
  History,
  Home,
  Info,
  LogIn,
  LogOut,
  Menu,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
  User as UserIcon,
  Wallet,
  X,
} from 'lucide-react';
import { type AdminRole, type BattlezoneUser, ROLE_META } from '../types/battlezone';

export type AppTab =
  | 'home'
  | 'matches'
  | 'leaderboard'
  | 'spin'
  | 'wallet'
  | 'refer'
  | 'profile'
  | 'admin';

interface NavbarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  user: BattlezoneUser | null;
  staffRole: AdminRole | null;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenTransactionHistory: () => void;
  onOpenAdminPanel: () => void;
  onOpenSupport: () => void;
  onOpenAbout: () => void;
}

export function Navbar({
  activeTab,
  onSelectTab,
  user,
  staffRole,
  authLoading,
  onSignIn,
  onSignOut,
  onOpenTransactionHistory,
  onOpenAdminPanel,
  onOpenSupport,
  onOpenAbout,
}: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const totalBalance = user ? user.depositBalance + user.winningBalance : 0;

  useEffect(() => {
    if (!menuOpen) return;
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') setMenuOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen]);

  const desktopNavItems: { id: AppTab; label: string }[] = [
    { id: 'home', label: 'Menu' },
    { id: 'leaderboard', label: 'Leaderboard' },
    { id: 'spin', label: 'Spin & Wheel' },
    { id: 'wallet', label: 'Wallet' },
    { id: 'refer', label: 'Refer & Earn' },
    { id: 'profile', label: 'Profile' },
  ];

  const mobileNavItems: { id: AppTab; label: string; icon: typeof Home }[] = [
    { id: 'home', label: 'Menu', icon: Home },
    { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
    { id: 'wallet', label: 'Wallet', icon: Wallet },
    { id: 'refer', label: 'Refer & Earn', icon: Gift },
    { id: 'profile', label: 'Profile', icon: UserIcon },
  ];

  function runMenuAction(action: () => void) {
    setMenuOpen(false);
    action();
  }

  return (
    <>
      <header className="sticky top-0 z-30 h-14 md:h-16 bg-[#090B10]/90 backdrop-blur-md border-b border-white/[0.08]">
        <div className="max-w-7xl mx-auto h-full px-4 md:px-6 flex items-center justify-between gap-4 md:gap-6">
          <button
            type="button"
            onClick={() => onSelectTab('home')}
            className="inline-flex items-center gap-2.5 font-display text-2xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A1F] rounded"
          >
            <img
              src="/assets/aistudio/Neon_Battlezone_Tournament_Emblem_53d6f94e.png"
              alt="Battlezone App Icon"
              className="w-9 h-9 rounded-lg object-cover shrink-0"
            />
            <span>Battlezone</span>
          </button>

          <nav aria-label="Primary" className="hidden lg:flex items-center gap-6 text-sm font-medium">
            {desktopNavItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-[#FF5A1F] text-white font-semibold'
                      : 'border-transparent text-slate-400 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Wallet Balance + Quick Menu beside Wallet */}
          <div ref={menuRef} className="relative flex items-center gap-2 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => onSelectTab('wallet')}
                className="min-h-[40px] px-3.5 sm:px-4 py-2 rounded-xl bg-[#FF5A1F] hover:bg-[#e84e17] text-white text-sm font-semibold tabular-nums transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                ₹{totalBalance.toLocaleString('en-IN')}
              </button>
            ) : (
              <button
                type="button"
                disabled={authLoading}
                onClick={onSignIn}
                className="min-h-[40px] px-3.5 sm:px-4 py-2 rounded-xl bg-[#FF5A1F] hover:bg-[#e84e17] disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {authLoading ? 'Connecting...' : 'Sign In'}
              </button>
            )}

            <button
              type="button"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              aria-label="Open Battlezone Menu"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="min-h-[40px] min-w-[40px] px-3 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.08] text-white inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {menuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              <span className="hidden sm:inline">Menu</span>
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-2 w-80 max-w-[calc(100vw-1.5rem)] max-h-[calc(100vh-5rem)] overflow-y-auto rounded-2xl bg-[#121620] border border-white/12 shadow-2xl p-2.5 space-y-1.5 z-50"
              >
                {/* First in Menu: Wallet Balance Card */}
                <div className="p-3.5 rounded-xl bg-[#090B10] border border-white/[0.08] space-y-3">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                        <Wallet className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-lg font-bold text-white leading-tight">
                          Wallet Balance
                        </div>
                        <div className="text-[11px] text-slate-400 tabular-nums truncate">
                          {user
                            ? `Deposit ₹${user.depositBalance} · Winnings ₹${user.winningBalance}`
                            : 'Sign in to add UPI or Paytm cash'}
                        </div>
                      </div>
                    </div>
                    <div className="font-display text-xl font-extrabold text-white tabular-nums shrink-0">
                      ₹{totalBalance.toLocaleString('en-IN')}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(() => (user ? onSelectTab('wallet') : onSignIn()))}
                      className="flex-1 min-h-[40px] px-3 py-2 rounded-lg bg-[#FF5A1F] hover:bg-[#e84e17] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Add Cash (UPI / Paytm)
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(() => (user ? onSelectTab('wallet') : onSignIn()))}
                      className="min-h-[40px] px-3 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Withdraw
                    </button>
                  </div>
                </div>

                <div className="my-1 border-t border-white/[0.08]" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(() => onSelectTab('matches'))}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl hover:bg-white/[0.07] text-left text-sm font-medium text-slate-100 flex items-center gap-3 transition-colors cursor-pointer"
                >
                  <Swords className="w-4 h-4 text-[#FF5A1F] shrink-0" />
                  <span>My Matches</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(() => onSelectTab('leaderboard'))}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl hover:bg-white/[0.07] text-left text-sm font-medium text-slate-100 flex items-center gap-3 transition-colors cursor-pointer"
                >
                  <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Leaderboard</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(() => onSelectTab('spin'))}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl hover:bg-white/[0.07] text-left text-sm font-medium text-slate-100 flex items-center gap-3 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-[#FF5A1F] shrink-0" />
                  <span>Spin &amp; Wheel</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(() => onSelectTab('matches'))}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl hover:bg-white/[0.07] text-left text-sm font-medium text-slate-100 flex items-center gap-3 transition-colors cursor-pointer"
                >
                  <History className="w-4 h-4 text-[#FF8A5B] shrink-0" />
                  <span>Match History</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(onOpenTransactionHistory)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl hover:bg-white/[0.07] text-left text-sm font-medium text-slate-100 flex items-center gap-3 transition-colors cursor-pointer"
                >
                  <ReceiptText className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Transaction History</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(onOpenAdminPanel)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl hover:bg-white/[0.07] text-left text-sm font-medium text-slate-100 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <ShieldCheck className="w-4 h-4 text-[#FF5A1F] shrink-0" />
                    <span>Admin Panel</span>
                  </span>
                  {staffRole && (
                    <span className="text-[11px] font-semibold text-[#FF8A5B]">
                      {ROLE_META[staffRole].label}
                    </span>
                  )}
                </button>

                <div className="my-1 border-t border-white/[0.08]" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(onOpenSupport)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl hover:bg-white/[0.07] text-left text-sm font-medium text-slate-100 flex items-center gap-3 transition-colors cursor-pointer"
                >
                  <HelpCircle className="w-4 h-4 text-slate-300 shrink-0" />
                  <span>Help &amp; Support</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(onOpenAbout)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl hover:bg-white/[0.07] text-left text-sm font-medium text-slate-100 flex items-center gap-3 transition-colors cursor-pointer"
                >
                  <Info className="w-4 h-4 text-slate-300 shrink-0" />
                  <span>About Us</span>
                </button>

                <div className="my-1 border-t border-white/[0.08]" />

                {user ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(onSignOut)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl hover:bg-red-500/15 text-left text-sm font-semibold text-red-300 flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 shrink-0" />
                    <span>Log Out</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(onSignIn)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl hover:bg-[#FF5A1F]/15 text-left text-sm font-semibold text-[#FF8A5B] flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <LogIn className="w-4 h-4 shrink-0" />
                    <span>Sign In</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#090B10]/95 backdrop-blur-md border-t border-white/[0.08] pb-safe"
      >
        <div className="grid h-16 items-center grid-cols-5">
          {mobileNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  active ? 'text-[#FF5A1F]' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.8} />
                <span className="text-[11px] font-medium tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
