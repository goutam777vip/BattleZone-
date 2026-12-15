import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  ensureUserProfile,
  fetchPaymentSettings,
  fetchPublicTournaments,
  fetchUserRegistrations,
  fetchUserTransactions,
  resolveStaffRole,
} from './lib/battlezoneService';
import { auth, googleProvider } from './lib/firebase';
import type {
  AdminRole,
  BattlezoneUser,
  PaymentSettings,
  Registration,
  Tournament,
  WalletTransaction,
} from './types/battlezone';
import { AdminView } from './components/AdminView';
import { AndroidInstallModal } from './components/AndroidInstallModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeView } from './components/HomeView';
import { JoinMatchModal } from './components/JoinMatchModal';
import { LeaderboardView } from './components/LeaderboardView';
import { MyMatchesView } from './components/MyMatchesView';
import { type AppTab, Navbar } from './components/Navbar';
import { ProfileView } from './components/ProfileView';
import { ReferView } from './components/ReferView';
import { RoomAndResultsModal } from './components/RoomAndResultsModal';
import { SpinWheelView } from './components/SpinWheelView';
import { type InfoModalType, SupportInfoModal } from './components/SupportInfoModal';
import { WalletView } from './components/WalletView';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function BattlezoneApp() {
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [user, setUser] = useState<BattlezoneUser | null>(null);
  const [staffRole, setStaffRole] = useState<AdminRole | null>(null);

  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [loadingTournaments, setLoadingTournaments] = useState(true);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings | null>(null);

  const [joinTarget, setJoinTarget] = useState<Tournament | null>(null);
  const [inspectTarget, setInspectTarget] = useState<{
    tournament: Tournament;
    registration?: Registration;
  } | null>(null);
  const [showAndroidModal, setShowAndroidModal] = useState(false);
  const [infoModal, setInfoModal] = useState<InfoModalType | null>(null);
  const [initialRefCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('ref')?.toUpperCase() || '';
  });
  const [installPromptEvent, setInstallPromptEvent] =
    useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const refreshPublicData = useCallback(async () => {
    setLoadingTournaments(true);
    try {
      const [tourns, gw] = await Promise.all([
        fetchPublicTournaments(),
        fetchPaymentSettings().catch(() => null),
      ]);
      setTournaments(tourns);
      if (gw) setPaymentSettings(gw);
    } finally {
      setLoadingTournaments(false);
    }
  }, []);

  const refreshUserState = useCallback(async (uid: string) => {
    const firebaseUser = auth.currentUser;
    if (!firebaseUser) return;
    const [profile, regs, txs, role] = await Promise.all([
      ensureUserProfile(firebaseUser),
      fetchUserRegistrations(uid),
      fetchUserTransactions(uid),
      resolveStaffRole(firebaseUser),
    ]);
    setUser(profile);
    setRegistrations(regs);
    setTransactions(txs);
    setStaffRole(role);
  }, []);

  const refreshAll = useCallback(async () => {
    await refreshPublicData();
    if (auth.currentUser) {
      await refreshUserState(auth.currentUser.uid);
    }
  }, [refreshPublicData, refreshUserState]);

  useEffect(() => {
    void refreshPublicData();
  }, [refreshPublicData]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      try {
        if (firebaseUser) {
          await refreshUserState(firebaseUser.uid);
        } else {
          setUser(null);
          setStaffRole(null);
          setRegistrations([]);
          setTransactions([]);
        }
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, [refreshUserState]);

  async function handleSignIn() {
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignOut() {
    await signOut(auth);
    setActiveTab('home');
  }

  async function handleJoinClick(tournament: Tournament) {
    if (!user) {
      await handleSignIn();
      return;
    }
    setJoinTarget(tournament);
  }

  function handleInspectMatch(tournament: Tournament, explicitReg?: Registration) {
    const reg =
      explicitReg || registrations.find((r) => r.tournamentId === tournament.id);
    setInspectTarget({ tournament, registration: reg });
  }

  function handleOpenTransactionHistory() {
    setActiveTab('wallet');
    setTimeout(() => {
      document.getElementById('transaction-ledger')?.scrollIntoView({ behavior: 'smooth' });
    }, 80);
  }

  async function handleOpenAdminPanel() {
    if (!user) {
      setInfoModal('buy-admin');
      return;
    }
    if (staffRole) {
      setActiveTab('admin');
    } else {
      setInfoModal('buy-admin');
    }
  }

  async function handleTriggerAndroidInstall() {
    if (installPromptEvent) {
      await installPromptEvent.prompt();
      setInstallPromptEvent(null);
      setShowAndroidModal(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#090B10] text-slate-100 flex flex-col">
      <Navbar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        user={user}
        staffRole={staffRole}
        authLoading={authLoading || !authReady}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onOpenTransactionHistory={handleOpenTransactionHistory}
        onOpenAdminPanel={handleOpenAdminPanel}
        onOpenSupport={() => setInfoModal('support')}
        onOpenAbout={() => setInfoModal('about')}
      />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-6 pt-6 pb-24 md:pb-12">
        {activeTab === 'home' && (
          <HomeView
            tournaments={tournaments}
            loading={loadingTournaments}
            registrations={registrations}
            onJoinClick={handleJoinClick}
            onInspectMatch={(t) => handleInspectMatch(t)}
            onInstallAndroid={() => setShowAndroidModal(true)}
          />
        )}

        {activeTab === 'matches' && (
          <MyMatchesView
            user={user}
            registrations={registrations}
            tournaments={tournaments}
            onSignIn={handleSignIn}
            onBrowseHome={() => setActiveTab('home')}
            onInspectMatch={handleInspectMatch}
          />
        )}

        {activeTab === 'leaderboard' && <LeaderboardView user={user} />}

        {activeTab === 'spin' && (
          <SpinWheelView
            user={user}
            onSignIn={handleSignIn}
            onRewardClaimed={refreshAll}
          />
        )}

        {activeTab === 'wallet' && (
          <WalletView
            user={user}
            transactions={transactions}
            paymentSettings={paymentSettings}
            onSignIn={handleSignIn}
            onRefreshUserAndTx={refreshAll}
          />
        )}

        {activeTab === 'refer' && (
          <ReferView
            user={user}
            initialRefCode={initialRefCode}
            onSignIn={handleSignIn}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            user={user}
            staffRole={staffRole}
            onSignIn={handleSignIn}
            onProfileSaved={refreshAll}
          />
        )}

        {activeTab === 'admin' && staffRole && user && (
          <AdminView
            adminUser={user}
            staffRole={staffRole}
            tournaments={tournaments}
            paymentSettings={paymentSettings}
            onRefreshAll={refreshAll}
          />
        )}
      </main>

      <footer className="hidden md:block border-t border-white/[0.06] py-6 px-6 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <span>Battlezone for Android · Free Fire Daily Cash Tournaments</span>
          <span>UPI &amp; Paytm Verified Wallet</span>
        </div>
      </footer>

      {joinTarget && user && (
        <JoinMatchModal
          tournament={joinTarget}
          user={user}
          onClose={() => setJoinTarget(null)}
          onSuccess={async () => {
            setJoinTarget(null);
            await refreshAll();
            setActiveTab('matches');
          }}
          onGoToWallet={() => {
            setJoinTarget(null);
            setActiveTab('wallet');
          }}
          onGoToProfile={() => {
            setJoinTarget(null);
            setActiveTab('profile');
          }}
        />
      )}

      {inspectTarget && (
        <RoomAndResultsModal
          tournament={inspectTarget.tournament}
          registration={inspectTarget.registration}
          onClose={() => setInspectTarget(null)}
        />
      )}

      {showAndroidModal && (
        <AndroidInstallModal
          canPromptInstall={Boolean(installPromptEvent)}
          onPromptInstall={handleTriggerAndroidInstall}
          onClose={() => setShowAndroidModal(false)}
        />
      )}

      {infoModal && (
        <SupportInfoModal
          type={infoModal}
          user={user}
          onSignIn={handleSignIn}
          onClose={() => setInfoModal(null)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BattlezoneApp />
    </ErrorBoundary>
  );
}
