import type { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  type AdminInvite,
  type AdminRole,
  type AdminStaffRecord,
  type AssignableRole,
  type BattlezoneUser,
  type LeaderboardEntry,
  type MatchResult,
  type PaymentSettings,
  type Referral,
  type ReferralCode,
  type Registration,
  type RoomSecret,
  type SpinClaim,
  type SupportChatMessage,
  type SupportChatThread,
  type SupportRequest,
  type SupportTopic,
  type Tournament,
  type TournamentMap,
  type TournamentMode,
  type TournamentStatus,
  VALIDATION,
  type WalletTransaction,
} from '../types/battlezone';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

export const DEFAULT_PAYMENT_SETTINGS: Omit<PaymentSettings, 'updatedAt'> = {
  merchantUpiId: 'battlezone.esports@paytm',
  merchantName: 'Battlezone Esports',
  paytmNumber: '9876543210',
  minDeposit: 20,
  minWithdraw: 50,
  qrImageUrl: '',
  isPublic: true,
};

export async function resolveStaffRole(firebaseUser: FirebaseUser | null): Promise<AdminRole | null> {
  if (!firebaseUser || !firebaseUser.emailVerified) return null;
  const emailLower = (firebaseUser.email || '').toLowerCase();

  if (emailLower === ADMIN_BOOTSTRAP_EMAIL) {
    try {
      const ownerRef = doc(db, 'admins', firebaseUser.uid);
      const snap = await getDoc(ownerRef);
      if (!snap.exists()) {
        await setDoc(ownerRef, {
          uid: firebaseUser.uid,
          email: emailLower,
          displayName: (firebaseUser.displayName || 'Owner').slice(0, 60),
          role: 'owner',
          addedBy: 'system',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Bootstrap email remains Owner even before first sync completes
    }
    return 'owner';
  }

  try {
    const adminRef = doc(db, 'admins', firebaseUser.uid);
    const adminSnap = await getDoc(adminRef);
    if (adminSnap.exists()) {
      const data = adminSnap.data() as AdminStaffRecord;
      return data.role;
    }

    if (emailLower) {
      const inviteQuery = query(
        collection(db, 'admin_invites'),
        where('email', '==', emailLower),
        limit(1),
      );
      const inviteSnap = await getDocs(inviteQuery);
      if (!inviteSnap.empty) {
        const inviteDoc = inviteSnap.docs[0];
        const invite = inviteDoc.data() as Omit<AdminInvite, 'id'>;
        await setDoc(adminRef, {
          uid: firebaseUser.uid,
          email: emailLower,
          displayName: (firebaseUser.displayName || 'Staff').slice(0, 60),
          role: invite.role,
          addedBy: invite.addedBy,
          inviteId: inviteDoc.id,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await deleteDoc(doc(db, 'admin_invites', inviteDoc.id)).catch(() => {});
        return invite.role;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function generateRandomUserCode(): string {
  let num = 100000 + Math.floor(Math.random() * 900000);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    num = 100000 + (arr[0] % 900000);
  }
  return `BZ-${num}`;
}

export async function syncLeaderboardFromUser(user: BattlezoneUser): Promise<void> {
  const path = `leaderboard/${user.uid}`;
  try {
    await setDoc(doc(db, 'leaderboard', user.uid), {
      uid: user.uid,
      userCode: (user.userCode || '').slice(0, 20),
      ffIgn: (user.ffIgn || user.displayName || 'Player').slice(0, 60),
      matchesPlayed: user.matchesPlayed || 0,
      totalKills: user.totalKills || 0,
      totalWinnings: user.totalWinnings || 0,
      isPublic: true,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal background sync for public leaderboard
    void path;
  }
}

export async function ensureUserProfile(firebaseUser: FirebaseUser): Promise<BattlezoneUser> {
  const path = `users/${firebaseUser.uid}`;
  const userRef = doc(db, 'users', firebaseUser.uid);
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const existing = snap.data() as BattlezoneUser;
      if (!existing.userCode) {
        const userCode = generateRandomUserCode();
        await updateDoc(userRef, {
          userCode,
          updatedAt: serverTimestamp(),
        });
        const updatedUser = { ...existing, userCode };
        void syncLeaderboardFromUser(updatedUser);
        return updatedUser;
      }
      void syncLeaderboardFromUser(existing);
      return existing;
    }
    const newProfile = {
      uid: firebaseUser.uid,
      userCode: generateRandomUserCode(),
      displayName: (firebaseUser.displayName || 'Commander').slice(0, VALIDATION.DISPLAY_NAME_MAX),
      email: (firebaseUser.email || '').slice(0, 120),
      photoURL: (firebaseUser.photoURL || '').slice(0, 500),
      ffIgn: '',
      ffUid: '',
      upiId: '',
      paytmNumber: '',
      depositBalance: 0,
      winningBalance: 0,
      matchesPlayed: 0,
      totalKills: 0,
      totalWinnings: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(userRef, newProfile);
    const createdSnap = await getDoc(userRef);
    const createdUser = createdSnap.data() as BattlezoneUser;
    void syncLeaderboardFromUser(createdUser);
    return createdUser;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: {
    displayName: string;
    ffIgn: string;
    ffUid: string;
    upiId: string;
    paytmNumber: string;
  },
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: updates.displayName.trim().slice(0, VALIDATION.DISPLAY_NAME_MAX) || 'Player',
      ffIgn: updates.ffIgn.trim().slice(0, VALIDATION.FF_IGN_MAX),
      ffUid: updates.ffUid.replace(/[^0-9]/g, '').slice(0, VALIDATION.FF_UID_MAX),
      upiId: updates.upiId.trim().slice(0, VALIDATION.UPI_ID_MAX),
      paytmNumber: updates.paytmNumber.trim().slice(0, VALIDATION.PAYTM_MAX),
      updatedAt: serverTimestamp(),
    });
    const refreshed = await getDoc(doc(db, 'users', uid));
    if (refreshed.exists()) {
      void syncLeaderboardFromUser(refreshed.data() as BattlezoneUser);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchPublicTournaments(): Promise<Tournament[]> {
  const path = 'tournaments';
  try {
    const q = query(collection(db, path), where('isPublic', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Tournament, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function isFirestoreOfflineError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code).toLowerCase()
      : '';
  return (
    code === 'unavailable' ||
    msg.includes('client is offline') ||
    msg.includes('failed to get document because the client is offline')
  );
}

export async function fetchPaymentSettings(): Promise<PaymentSettings | null> {
  const path = 'settings/payment';
  try {
    const snap = await getDoc(doc(db, 'settings', 'payment'));
    if (!snap.exists()) return null;
    return snap.data() as PaymentSettings;
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updatePaymentSettings(
  settings: Omit<PaymentSettings, 'updatedAt' | 'isPublic'>,
): Promise<void> {
  const path = 'settings/payment';
  const rawQr = (settings.qrImageUrl || '').trim();
  const isSafeQr =
    rawQr === '' ||
    /^https:\/\/.+/i.test(rawQr) ||
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(rawQr);

  if (!isSafeQr) {
    throw new Error('QR image must be a valid PNG, JPG, WEBP, GIF, or HTTPS image URL.');
  }
  if (rawQr.length > 150000) {
    throw new Error('QR image is too large. Please upload a smaller QR image.');
  }

  try {
    await setDoc(doc(db, 'settings', 'payment'), {
      merchantUpiId: settings.merchantUpiId.trim().slice(0, 80),
      merchantName: settings.merchantName.trim().slice(0, 60),
      paytmNumber: settings.paytmNumber.trim().slice(0, 20),
      minDeposit: Math.max(10, Number(settings.minDeposit) || 20),
      minWithdraw: Math.max(10, Number(settings.minWithdraw) || 50),
      qrImageUrl: rawQr,
      isPublic: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function joinTournamentAtomic(
  user: BattlezoneUser,
  tournament: Tournament,
  payload: { ffIgn: string; ffUid: string; teamName: string },
): Promise<void> {
  const regId = `${tournament.id}_${user.uid}`;
  const path = `registrations/${regId}`;

  const cleanIgn = payload.ffIgn.trim().slice(0, VALIDATION.FF_IGN_MAX);
  const cleanFfUid = payload.ffUid.replace(/[^0-9]/g, '').slice(0, VALIDATION.FF_UID_MAX);
  const cleanTeam = payload.teamName.trim().slice(0, VALIDATION.TEAM_NAME_MAX);

  if (cleanIgn.length < VALIDATION.FF_IGN_MIN) {
    throw new Error('Free Fire In-Game Name must be at least 2 characters.');
  }
  if (cleanFfUid.length < VALIDATION.FF_UID_MIN) {
    throw new Error('Free Fire UID must be at least 5 digits.');
  }

  try {
    await runTransaction(db, async (tx) => {
      const userRef = doc(db, 'users', user.uid);
      const tournRef = doc(db, 'tournaments', tournament.id);
      const regRef = doc(db, 'registrations', regId);

      const [userSnap, tournSnap, regSnap] = await Promise.all([
        tx.get(userRef),
        tx.get(tournRef),
        tx.get(regRef),
      ]);

      if (!userSnap.exists()) throw new Error('Player profile not found.');
      if (!tournSnap.exists()) throw new Error('Tournament no longer exists.');
      if (regSnap.exists()) throw new Error('You have already joined this tournament.');

      const latestUser = userSnap.data() as BattlezoneUser;
      const latestTourn = tournSnap.data() as Omit<Tournament, 'id'>;

      const missingFields: string[] = [];
      if (!latestUser.displayName || latestUser.displayName.trim().length < 2) missingFields.push('Display Name');
      if (!latestUser.ffIgn || latestUser.ffIgn.trim().length < VALIDATION.FF_IGN_MIN) missingFields.push('Free Fire IGN');
      if (!latestUser.ffUid || latestUser.ffUid.trim().length < VALIDATION.FF_UID_MIN) missingFields.push('Free Fire UID');
      if (!latestUser.upiId || latestUser.upiId.trim().length < 5 || !latestUser.upiId.includes('@')) missingFields.push('UPI ID');
      if (!latestUser.paytmNumber || latestUser.paytmNumber.replace(/[^0-9]/g, '').length < 10) missingFields.push('Paytm Number');

      if (missingFields.length > 0) {
        throw new Error(
          `Complete your Profile (${missingFields.join(', ')}) before joining any match.`,
        );
      }

      if (latestTourn.status !== 'upcoming') {
        throw new Error('Registration is closed for this match.');
      }
      if (latestTourn.filledSlots >= latestTourn.maxSlots) {
        throw new Error('All slots are full for this tournament.');
      }

      const fee = latestTourn.entryFee;
      const totalBalance = latestUser.depositBalance + latestUser.winningBalance;
      if (totalBalance < fee) {
        throw new Error(`Insufficient wallet balance. Need ₹${fee} to join.`);
      }

      const deductDeposit = Math.min(latestUser.depositBalance, fee);
      const deductWinning = fee - deductDeposit;

      tx.set(regRef, {
        uid: user.uid,
        tournamentId: tournament.id,
        tournamentTitle: latestTourn.title.slice(0, 80),
        playerName: latestUser.displayName.slice(0, 60),
        ffIgn: cleanIgn,
        ffUid: cleanFfUid,
        teamName: cleanTeam,
        slotNumber: latestTourn.filledSlots + 1,
        entryFeePaid: fee,
        kills: 0,
        rank: 0,
        prizeWon: 0,
        resultDistributed: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(tournRef, {
        filledSlots: latestTourn.filledSlots + 1,
        updatedAt: serverTimestamp(),
      });

      tx.update(userRef, {
        depositBalance: latestUser.depositBalance - deductDeposit,
        winningBalance: latestUser.winningBalance - deductWinning,
        matchesPlayed: latestUser.matchesPlayed + 1,
        lastJoinedTournamentId: tournament.id,
        updatedAt: serverTimestamp(),
      });

      if (fee > 0) {
        const txRef = doc(collection(db, 'wallet_transactions'));
        tx.set(txRef, {
          uid: user.uid,
          userEmail: latestUser.email.slice(0, 120),
          userName: latestUser.displayName.slice(0, 60),
          type: 'entry_fee',
          method: 'Wallet',
          amount: fee,
          status: 'completed',
          utrOrRef: tournament.id,
          payoutTarget: '',
          note: `Match Entry: ${latestTourn.title}`.slice(0, VALIDATION.NOTE_MAX),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (
      error instanceof Error &&
      !error.message.toLowerCase().includes('permission') &&
      !error.message.toLowerCase().includes('insufficient')
    ) {
      throw error;
    }
    if (error instanceof Error && error.message.startsWith('Insufficient wallet balance')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserRegistrations(uid: string): Promise<Registration[]> {
  const path = 'registrations';
  try {
    const q = query(collection(db, path), where('uid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Registration, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchRoomSecret(tournamentId: string): Promise<RoomSecret | null> {
  const path = `tournaments/${tournamentId}/secrets/room`;
  const roomRef = doc(db, 'tournaments', tournamentId, 'secrets', 'room');
  try {
    const snap = await getDoc(roomRef);
    if (!snap.exists()) return null;
    return snap.data() as RoomSecret;
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      await new Promise((resolve) => setTimeout(resolve, 400));
      try {
        const retrySnap = await getDoc(roomRef);
        if (!retrySnap.exists()) return null;
        return retrySnap.data() as RoomSecret;
      } catch (retryError) {
        if (isFirestoreOfflineError(retryError)) {
          throw new Error(
            'Unable to load room details right now because your connection is offline. Please try again.',
          );
        }
        handleFirestoreError(retryError, OperationType.GET, path);
      }
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchMatchResults(tournamentId: string): Promise<MatchResult[]> {
  const path = `tournaments/${tournamentId}/results`;
  try {
    const q = query(collection(db, path), where('isPublic', '==', true), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<MatchResult, 'id'>) }))
      .sort((a, b) => (a.rank || 999) - (b.rank || 999) || b.kills - a.kills);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitUpiDeposit(
  user: BattlezoneUser,
  payload: { amount: number; method: 'UPI' | 'Paytm'; utrOrRef: string },
): Promise<void> {
  const path = 'wallet_transactions';
  const cleanUtr = payload.utrOrRef.trim().slice(0, VALIDATION.UTR_MAX);
  if (cleanUtr.length < 6) {
    throw new Error('Please enter a valid 6+ character UTR / Paytm Reference ID.');
  }
  if (payload.amount < 10 || payload.amount > 100000) {
    throw new Error('Deposit amount must be between ₹10 and ₹1,00,000.');
  }
  try {
    const txRef = doc(collection(db, path));
    await setDoc(txRef, {
      uid: user.uid,
      userEmail: user.email.slice(0, 120),
      userName: user.displayName.slice(0, 60),
      type: 'deposit',
      method: payload.method,
      amount: Math.round(payload.amount),
      status: 'pending',
      utrOrRef: cleanUtr,
      payoutTarget: '',
      note: `${payload.method} Deposit Request (UTR: ${cleanUtr})`.slice(0, VALIDATION.NOTE_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function submitWithdrawalRequest(
  user: BattlezoneUser,
  payload: { amount: number; method: 'UPI' | 'Paytm'; payoutTarget: string },
): Promise<void> {
  const path = 'wallet_transactions';
  const cleanTarget = payload.payoutTarget.trim().slice(0, 80);
  const amount = Math.round(payload.amount);

  if (amount < 50) {
    throw new Error('Minimum withdrawal amount is ₹50.');
  }
  if (cleanTarget.length < 5) {
    throw new Error('Please enter a valid UPI ID or Paytm number.');
  }

  try {
    await runTransaction(db, async (tx) => {
      const userRef = doc(db, 'users', user.uid);
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('User record not found.');

      const latestUser = userSnap.data() as BattlezoneUser;
      if (latestUser.winningBalance < amount) {
        throw new Error('Insufficient Winning Balance for withdrawal.');
      }

      const txRef = doc(collection(db, path));
      tx.set(txRef, {
        uid: user.uid,
        userEmail: latestUser.email.slice(0, 120),
        userName: latestUser.displayName.slice(0, 60),
        type: 'withdrawal',
        method: payload.method,
        amount,
        status: 'pending',
        utrOrRef: '',
        payoutTarget: cleanTarget,
        note: `Withdrawal via ${payload.method} to ${cleanTarget}`.slice(0, VALIDATION.NOTE_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(userRef, {
        winningBalance: latestUser.winningBalance - amount,
        lastWithdrawTxId: txRef.id,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Insufficient Winning Balance') ||
        error.message.includes('Minimum withdrawal'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserTransactions(uid: string): Promise<WalletTransaction[]> {
  const path = 'wallet_transactions';
  try {
    const q = query(collection(db, path), where('uid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<WalletTransaction, 'id'>) }))
      .sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// --- Admin / Staff Services ---

export async function createTournament(
  adminUid: string,
  data: {
    title: string;
    map: TournamentMap;
    mode: TournamentMode;
    entryFee: number;
    prizePool: number;
    perKillReward: number;
    maxSlots: number;
    startTime: string;
    rulesSummary: string;
  },
): Promise<string> {
  const path = 'tournaments';
  try {
    const ref = doc(collection(db, path));
    await setDoc(ref, {
      title: data.title.trim().slice(0, VALIDATION.TOURNAMENT_TITLE_MAX),
      map: data.map,
      mode: data.mode,
      entryFee: Math.max(0, Math.round(data.entryFee)),
      prizePool: Math.max(0, Math.round(data.prizePool)),
      perKillReward: Math.max(0, Math.round(data.perKillReward)),
      maxSlots: Math.min(100, Math.max(2, Math.trunc(data.maxSlots))),
      filledSlots: 0,
      startTime: data.startTime.trim().slice(0, 40),
      status: 'upcoming' as TournamentStatus,
      roomPublished: false,
      rulesSummary: data.rulesSummary.trim().slice(0, VALIDATION.RULES_MAX),
      isPublic: true,
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTournamentStatus(
  tournamentId: string,
  updates: Partial<{
    status: TournamentStatus;
    roomPublished: boolean;
    title: string;
    startTime: string;
    entryFee: number;
    prizePool: number;
    perKillReward: number;
    maxSlots: number;
  }>,
): Promise<void> {
  const path = `tournaments/${tournamentId}`;
  try {
    await updateDoc(doc(db, 'tournaments', tournamentId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTournament(tournamentId: string): Promise<void> {
  const path = `tournaments/${tournamentId}`;
  try {
    await deleteDoc(doc(db, 'tournaments', tournamentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveRoomCredentials(
  tournamentId: string,
  payload: { roomId: string; roomPassword: string; note: string; publish: boolean },
): Promise<void> {
  const path = `tournaments/${tournamentId}/secrets/room`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'tournaments', tournamentId, 'secrets', 'room'), {
      roomId: payload.roomId.trim().slice(0, VALIDATION.ROOM_CRED_MAX),
      roomPassword: payload.roomPassword.trim().slice(0, VALIDATION.ROOM_CRED_MAX),
      note: payload.note.trim().slice(0, VALIDATION.ROOM_NOTE_MAX),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'tournaments', tournamentId), {
      roomPublished: payload.publish,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchTournamentRegistrations(tournamentId: string): Promise<Registration[]> {
  const path = 'registrations';
  try {
    const q = query(collection(db, path), where('tournamentId', '==', tournamentId), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Registration, 'id'>) }))
      .sort((a, b) => a.slotNumber - b.slotNumber);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function distributeMatchResults(
  tournament: Tournament,
  entries: { reg: Registration; kills: number; rank: number; prizeWon: number }[],
): Promise<void> {
  const path = `tournaments/${tournament.id}/results`;
  try {
    const userSnaps = await Promise.all(
      entries.map((item) => getDoc(doc(db, 'users', item.reg.uid))),
    );
    const batch = writeBatch(db);

    for (let i = 0; i < entries.length; i += 1) {
      const item = entries[i];
      const userSnap = userSnaps[i];
      const cleanKills = Math.max(0, Math.trunc(item.kills));
      const cleanRank = Math.max(0, Math.trunc(item.rank));
      const cleanPrize = Math.max(0, Math.round(item.prizeWon));
      const alreadyDistributed = item.reg.resultDistributed;

      batch.update(doc(db, 'registrations', item.reg.id), {
        kills: cleanKills,
        rank: cleanRank,
        prizeWon: cleanPrize,
        resultDistributed: true,
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'tournaments', tournament.id, 'results', item.reg.uid), {
        uid: item.reg.uid,
        tournamentId: tournament.id,
        ffIgn: item.reg.ffIgn,
        teamName: item.reg.teamName,
        rank: cleanRank,
        kills: cleanKills,
        prizeWon: cleanPrize,
        isPublic: true,
        updatedAt: serverTimestamp(),
      });

      if (!alreadyDistributed && (cleanKills > 0 || cleanPrize > 0)) {
        batch.update(doc(db, 'users', item.reg.uid), {
          winningBalance: increment(cleanPrize),
          totalKills: increment(cleanKills),
          totalWinnings: increment(cleanPrize),
          updatedAt: serverTimestamp(),
        });
      }

      if (userSnap.exists()) {
        const uData = userSnap.data() as BattlezoneUser;
        batch.set(doc(db, 'leaderboard', item.reg.uid), {
          uid: item.reg.uid,
          userCode: (uData.userCode || '').slice(0, 20),
          ffIgn: (item.reg.ffIgn || uData.ffIgn || uData.displayName || 'Player').slice(0, 60),
          matchesPlayed: uData.matchesPlayed || 1,
          totalKills: (uData.totalKills || 0) + (alreadyDistributed ? 0 : cleanKills),
          totalWinnings: (uData.totalWinnings || 0) + (alreadyDistributed ? 0 : cleanPrize),
          isPublic: true,
          updatedAt: serverTimestamp(),
        });
      }

      if (!alreadyDistributed && cleanPrize > 0) {
        const txRef = doc(collection(db, 'wallet_transactions'));
        batch.set(txRef, {
          uid: item.reg.uid,
          userEmail: '',
          userName: item.reg.playerName.slice(0, 60),
          type: 'prize',
          method: 'PrizePool',
          amount: cleanPrize,
          status: 'completed',
          utrOrRef: tournament.id,
          payoutTarget: '',
          note: `Rank #${cleanRank || '-'} · ${cleanKills} Kills in ${tournament.title}`.slice(
            0,
            VALIDATION.NOTE_MAX,
          ),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    batch.update(doc(db, 'tournaments', tournament.id), {
      status: 'completed',
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchAllWalletTransactions(): Promise<WalletTransaction[]> {
  const path = 'wallet_transactions';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<WalletTransaction, 'id'>) }))
      .sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllUsers(): Promise<BattlezoneUser[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as BattlezoneUser);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function processWalletTransaction(
  txItem: WalletTransaction,
  action: 'approve' | 'reject',
  payoutUtr?: string,
): Promise<void> {
  const path = `wallet_transactions/${txItem.id}`;
  try {
    await runTransaction(db, async (tx) => {
      const txRef = doc(db, 'wallet_transactions', txItem.id);
      const userRef = doc(db, 'users', txItem.uid);

      const [txSnap, userSnap] = await Promise.all([tx.get(txRef), tx.get(userRef)]);
      if (!txSnap.exists()) throw new Error('Transaction not found.');
      const currentTx = txSnap.data() as Omit<WalletTransaction, 'id'>;
      if (currentTx.status !== 'pending') {
        throw new Error('This transaction has already been processed.');
      }

      const nextStatus = action === 'approve' ? 'approved' : 'rejected';
      const cleanRef = (payoutUtr || currentTx.utrOrRef || '').trim().slice(0, VALIDATION.UTR_MAX);

      tx.update(txRef, {
        status: nextStatus,
        utrOrRef: cleanRef,
        note:
          action === 'approve'
            ? `${currentTx.type === 'deposit' ? 'Credited' : 'Paid'} via ${currentTx.method}${cleanRef ? ` · Ref: ${cleanRef}` : ''}`.slice(
                0,
                VALIDATION.NOTE_MAX,
              )
            : `Rejected by Admin`.slice(0, VALIDATION.NOTE_MAX),
        updatedAt: serverTimestamp(),
      });

      if (userSnap.exists()) {
        if (currentTx.type === 'deposit' && action === 'approve') {
          tx.update(userRef, {
            depositBalance: increment(currentTx.amount),
            updatedAt: serverTimestamp(),
          });
        } else if (currentTx.type === 'withdrawal' && action === 'reject') {
          tx.update(userRef, {
            winningBalance: increment(currentTx.amount),
            updatedAt: serverTimestamp(),
          });
        }
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adjustUserWalletByAdmin(
  targetUser: BattlezoneUser,
  payload: {
    walletType: 'depositBalance' | 'winningBalance';
    operation: 'credit' | 'debit';
    amount: number;
    note: string;
  },
): Promise<void> {
  const path = `users/${targetUser.uid}`;
  const amount = Math.round(payload.amount);
  if (amount <= 0) throw new Error('Amount must be greater than ₹0.');

  try {
    await runTransaction(db, async (tx) => {
      const userRef = doc(db, 'users', targetUser.uid);
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('User not found.');
      const current = userSnap.data() as BattlezoneUser;

      const currentBal = current[payload.walletType];
      const nextBal =
        payload.operation === 'credit' ? currentBal + amount : Math.max(0, currentBal - amount);

      tx.update(userRef, {
        [payload.walletType]: nextBal,
        updatedAt: serverTimestamp(),
      });

      const txRef = doc(collection(db, 'wallet_transactions'));
      tx.set(txRef, {
        uid: targetUser.uid,
        userEmail: current.email.slice(0, 120),
        userName: current.displayName.slice(0, 60),
        type: 'admin_adjustment',
        method: 'Admin',
        amount,
        status: 'completed',
        utrOrRef: payload.walletType,
        payoutTarget: payload.operation,
        note: (
          payload.note.trim() || `Admin ${payload.operation} to ${payload.walletType}`
        ).slice(0, VALIDATION.NOTE_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedStarterTournaments(adminUid: string): Promise<void> {
  const starters: Array<{
    title: string;
    map: TournamentMap;
    mode: TournamentMode;
    entryFee: number;
    prizePool: number;
    perKillReward: number;
    maxSlots: number;
    startTime: string;
    rulesSummary: string;
  }> = [
    {
      title: 'Bermuda Twilight Solo Rush',
      map: 'Bermuda',
      mode: 'Solo',
      entryFee: 30,
      prizePool: 1200,
      perKillReward: 15,
      maxSlots: 48,
      startTime: 'Today · 8:00 PM IST',
      rulesSummary: 'No emulators or hacks. Gun attributes off. Room ID & Password unlock 15 mins prior.',
    },
    {
      title: 'Clash Squad 4v4 Championship',
      map: 'Bermuda',
      mode: 'Clash Squad',
      entryFee: 100,
      prizePool: 1600,
      perKillReward: 20,
      maxSlots: 16,
      startTime: 'Today · 9:30 PM IST',
      rulesSummary: 'Best of 7 rounds. Unlimited Gloo Wall disabled. Squad captain must join 10 mins early.',
    },
    {
      title: 'Purgatory Duo Bounty Drop',
      map: 'Purgatory',
      mode: 'Duo',
      entryFee: 50,
      prizePool: 2000,
      perKillReward: 25,
      maxSlots: 48,
      startTime: 'Tomorrow · 6:00 PM IST',
      rulesSummary: 'Standard Battle Royale scoring. Teaming with enemy squads leads to instant disqualification.',
    },
    {
      title: 'Kalahari Desert Squad Showdown',
      map: 'Kalahari',
      mode: 'Squad',
      entryFee: 0,
      prizePool: 500,
      perKillReward: 10,
      maxSlots: 48,
      startTime: 'Tomorrow · 4:00 PM IST',
      rulesSummary: 'Free daily practice cup with real cash rewards for top 3 squads and MVP fragger.',
    },
  ];

  const batch = writeBatch(db);
  for (const item of starters) {
    const ref = doc(collection(db, 'tournaments'));
    batch.set(ref, {
      ...item,
      filledSlots: 0,
      status: 'upcoming',
      roomPublished: false,
      isPublic: true,
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
}

// --- Owner Staff & Role Management ---

export async function fetchAllStaffAndInvites(): Promise<{
  staff: AdminStaffRecord[];
  invites: AdminInvite[];
}> {
  try {
    const [staffSnap, inviteSnap] = await Promise.all([
      getDocs(query(collection(db, 'admins'), limit(100))),
      getDocs(query(collection(db, 'admin_invites'), limit(100))).catch(() => null),
    ]);
    const staff = staffSnap.docs.map((d) => d.data() as AdminStaffRecord);
    const invites = inviteSnap
      ? inviteSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminInvite, 'id'>) }))
      : [];
    return { staff, invites };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }
}

export async function assignStaffByOwner(
  ownerEmail: string,
  targetEmail: string,
  role: AssignableRole,
  knownUsers: BattlezoneUser[],
): Promise<'assigned' | 'invited'> {
  const cleanEmail = targetEmail.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Enter a valid Google email address.');
  }
  if (cleanEmail === ADMIN_BOOTSTRAP_EMAIL) {
    throw new Error('The primary Owner role cannot be reassigned.');
  }

  const matchedUser = knownUsers.find((u) => u.email.toLowerCase() === cleanEmail);
  if (matchedUser) {
    const adminRef = doc(db, 'admins', matchedUser.uid);
    const existingSnap = await getDoc(adminRef);
    try {
      if (existingSnap.exists()) {
        await updateDoc(adminRef, {
          role,
          displayName: matchedUser.displayName.slice(0, 60),
          addedBy: ownerEmail.slice(0, 120),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(adminRef, {
          uid: matchedUser.uid,
          email: cleanEmail.slice(0, 120),
          displayName: matchedUser.displayName.slice(0, 60),
          role,
          addedBy: ownerEmail.slice(0, 120),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return 'assigned';
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `admins/${matchedUser.uid}`);
    }
  } else {
    try {
      const inviteRef = doc(collection(db, 'admin_invites'));
      await setDoc(inviteRef, {
        email: cleanEmail.slice(0, 120),
        role,
        addedBy: ownerEmail.slice(0, 120),
        createdAt: serverTimestamp(),
      });
      return 'invited';
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'admin_invites');
    }
  }
}

export async function updateStaffRoleByOwner(
  staffUid: string,
  role: AssignableRole,
): Promise<void> {
  const path = `admins/${staffUid}`;
  try {
    await updateDoc(doc(db, 'admins', staffUid), {
      role,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeStaffByOwner(staffUid: string): Promise<void> {
  const path = `admins/${staffUid}`;
  try {
    await deleteDoc(doc(db, 'admins', staffUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function removeInviteByOwner(inviteId: string): Promise<void> {
  const path = `admin_invites/${inviteId}`;
  try {
    await deleteDoc(doc(db, 'admin_invites', inviteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}



// --- Refer & Earn Services ---

function toTimestampMillis(ts: { toMillis?: () => number } | undefined | null): number {
  return ts && typeof ts.toMillis === 'function' ? ts.toMillis() : 0;
}

export function getDeterministicReferralCode(uid: string): string {
  const cleaned = uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase().padEnd(6, 'X');
  return `BZ${cleaned}`;
}

export async function ensureMyReferralCode(user: BattlezoneUser): Promise<string> {
  const code = getDeterministicReferralCode(user.uid);
  const path = `referral_codes/${code}`;
  const codeRef = doc(db, 'referral_codes', code);
  try {
    const snap = await getDoc(codeRef);
    if (!snap.exists()) {
      const payload: Omit<ReferralCode, 'createdAt'> & { createdAt: ReturnType<typeof serverTimestamp> } = {
        code,
        uid: user.uid,
        displayName: (user.ffIgn || user.displayName || 'Player').slice(0, 60),
        isPublic: true,
        createdAt: serverTimestamp(),
      };
      await setDoc(codeRef, payload);
    }
    return code;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchReferralDashboard(uid: string): Promise<{
  myClaim: Referral | null;
  invitedUsers: Referral[];
}> {
  try {
    const [claimSnap, invitedSnap] = await Promise.all([
      getDoc(doc(db, 'referrals', uid)),
      getDocs(query(collection(db, 'referrals'), where('referrerUid', '==', uid), limit(50))),
    ]);

    const myClaim = claimSnap.exists()
      ? ({ id: claimSnap.id, ...(claimSnap.data() as Omit<Referral, 'id'>) } as Referral)
      : null;

    const invitedUsers = invitedSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Referral, 'id'>) }) as Referral)
      .sort((a, b) => toTimestampMillis(b.createdAt) - toTimestampMillis(a.createdAt));

    return { myClaim, invitedUsers };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `referrals/${uid}`);
  }
}

export async function claimReferralCode(user: BattlezoneUser, rawCode: string): Promise<void> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 4 || code.length > 20) {
    throw new Error('Enter a valid referral code (e.g. BZ123ABC).');
  }

  const codeSnap = await getDoc(doc(db, 'referral_codes', code));
  if (!codeSnap.exists()) {
    throw new Error('Referral code not found. Check the code with your friend.');
  }

  const codeData = codeSnap.data() as ReferralCode;
  if (codeData.uid === user.uid) {
    throw new Error('You cannot apply your own referral code.');
  }

  const refDocRef = doc(db, 'referrals', user.uid);
  const existing = await getDoc(refDocRef);
  if (existing.exists()) {
    throw new Error('You have already applied a referral code on this account.');
  }

  try {
    await setDoc(refDocRef, {
      uid: user.uid,
      userName: (user.ffIgn || user.displayName || 'Player').slice(0, 60),
      referrerUid: codeData.uid,
      code,
      rewardAmount: 20,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `referrals/${user.uid}`);
  }
}

export async function fetchAllReferrals(): Promise<Referral[]> {
  try {
    const snap = await getDocs(query(collection(db, 'referrals'), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Referral, 'id'>) }) as Referral)
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
        return toTimestampMillis(b.createdAt) - toTimestampMillis(a.createdAt);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'referrals');
  }
}

export async function creditReferralBonus(referral: Referral): Promise<void> {
  const refDocRef = doc(db, 'referrals', referral.uid);
  const referrerUserRef = doc(db, 'users', referral.referrerUid);
  const txRef = doc(collection(db, 'wallet_transactions'));

  try {
    await runTransaction(db, async (tx) => {
      const [refSnap, userSnap] = await Promise.all([tx.get(refDocRef), tx.get(referrerUserRef)]);
      if (!refSnap.exists()) {
        throw new Error('Referral record no longer exists.');
      }
      const refData = refSnap.data() as Omit<Referral, 'id'>;
      if (refData.status !== 'pending') {
        throw new Error('Referral bonus has already been credited.');
      }
      if (!userSnap.exists()) {
        throw new Error('Referrer user profile not found.');
      }
      const referrerUser = userSnap.data() as BattlezoneUser;

      tx.update(refDocRef, {
        status: 'credited',
        updatedAt: serverTimestamp(),
      });

      tx.update(referrerUserRef, {
        depositBalance: increment(refData.rewardAmount),
        updatedAt: serverTimestamp(),
      });

      tx.set(txRef, {
        uid: referral.referrerUid,
        userEmail: (referrerUser.email || '').slice(0, 120),
        userName: (referrerUser.ffIgn || referrerUser.displayName || 'Player').slice(0, 60),
        type: 'admin_adjustment',
        method: 'Admin',
        amount: refData.rewardAmount,
        status: 'completed',
        utrOrRef: refData.code.slice(0, 80),
        payoutTarget: 'credit',
        note: `Referral bonus for ${refData.userName}`.slice(0, 200),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `referrals/${referral.uid}`);
  }
}

// --- Help & Support / Buy Admin Panel Inquiries ---

export async function submitSupportRequest(
  user: BattlezoneUser,
  payload: {
    contactPhone: string;
    topic: SupportTopic;
    requestedRole: AssignableRole | 'none';
    message: string;
  },
): Promise<void> {
  const cleanMsg = payload.message.trim();
  if (cleanMsg.length < 3 || cleanMsg.length > 400) {
    throw new Error('Please write a message between 3 and 400 characters.');
  }

  const reqRef = doc(collection(db, 'support_requests'));
  try {
    await setDoc(reqRef, {
      uid: user.uid,
      userEmail: (user.email || '').slice(0, 120),
      userName: (user.ffIgn || user.displayName || 'Player').slice(0, 60),
      contactPhone: payload.contactPhone.trim().slice(0, 20),
      topic: payload.topic,
      requestedRole: payload.topic === 'buy_admin_panel' ? payload.requestedRole : 'none',
      message: cleanMsg,
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'support_requests');
  }
}

export async function fetchMySupportRequests(uid: string): Promise<SupportRequest[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'support_requests'), where('uid', '==', uid), limit(20)),
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SupportRequest, 'id'>) }) as SupportRequest)
      .sort((a, b) => toTimestampMillis(b.createdAt) - toTimestampMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'support_requests');
  }
}

export async function fetchAllSupportRequests(): Promise<SupportRequest[]> {
  try {
    const snap = await getDocs(query(collection(db, 'support_requests'), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SupportRequest, 'id'>) }) as SupportRequest)
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
        return toTimestampMillis(b.createdAt) - toTimestampMillis(a.createdAt);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'support_requests');
  }
}

export async function updateSupportRequestStatus(
  reqId: string,
  status: 'open' | 'resolved',
): Promise<void> {
  const path = `support_requests/${reqId}`;
  try {
    await updateDoc(doc(db, 'support_requests', reqId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Leaderboard & Spin Wheel Services ---

export async function fetchGlobalLeaderboard(): Promise<LeaderboardEntry[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'leaderboard'), where('isPublic', '==', true), limit(100)),
    );
    return snap.docs
      .map((d) => d.data() as LeaderboardEntry)
      .sort(
        (a, b) =>
          b.totalWinnings - a.totalWinnings ||
          b.totalKills - a.totalKills ||
          b.matchesPlayed - a.matchesPlayed,
      );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'leaderboard');
  }
}

export async function fetchMySpinClaim(uid: string): Promise<SpinClaim | null> {
  const path = `spin_claims/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'spin_claims', uid));
    if (!snap.exists()) return null;
    return snap.data() as SpinClaim;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function claimSpinWheelReward(
  user: BattlezoneUser,
  reward: number,
): Promise<SpinClaim> {
  const allowedRewards = [0, 2, 5, 10, 15, 25, 50];
  if (!allowedRewards.includes(reward)) {
    throw new Error('Invalid spin reward tier.');
  }

  const spinRef = doc(db, 'spin_claims', user.uid);
  const userRef = doc(db, 'users', user.uid);

  try {
    await runTransaction(db, async (tx) => {
      const [spinSnap, userSnap] = await Promise.all([tx.get(spinRef), tx.get(userRef)]);
      if (!userSnap.exists()) {
        throw new Error('Player profile not found.');
      }

      const latestUser = userSnap.data() as BattlezoneUser;
      const existingSpin = spinSnap.exists() ? (spinSnap.data() as SpinClaim) : null;

      if (existingSpin && existingSpin.lastSpinAt) {
        const elapsedMs = Date.now() - existingSpin.lastSpinAt.toMillis();
        const cooldownMs = 24 * 60 * 60 * 1000;
        if (elapsedMs < cooldownMs) {
          const hrsLeft = Math.ceil((cooldownMs - elapsedMs) / (60 * 60 * 1000));
          throw new Error(`Daily spin already claimed. Next spin unlocks in ~${hrsLeft}h.`);
        }
      }

      const nextSpins = existingSpin ? existingSpin.totalSpins + 1 : 1;
      const nextTotalWon = (existingSpin ? existingSpin.totalSpinWon : 0) + reward;
      const cleanName = (latestUser.ffIgn || latestUser.displayName || 'Player').slice(0, 60);

      if (existingSpin) {
        tx.update(spinRef, {
          userName: cleanName,
          lastReward: reward,
          totalSpins: nextSpins,
          totalSpinWon: nextTotalWon,
          lastSpinAt: serverTimestamp(),
        });
      } else {
        tx.set(spinRef, {
          uid: user.uid,
          userName: cleanName,
          lastReward: reward,
          totalSpins: 1,
          totalSpinWon: reward,
          lastSpinAt: serverTimestamp(),
        });
      }

      tx.update(userRef, {
        depositBalance: latestUser.depositBalance + reward,
        lastSpinClaimAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (reward > 0) {
        const txRef = doc(collection(db, 'wallet_transactions'));
        tx.set(txRef, {
          uid: user.uid,
          userEmail: (latestUser.email || '').slice(0, 120),
          userName: cleanName,
          type: 'admin_adjustment',
          method: 'Admin',
          amount: reward,
          status: 'completed',
          utrOrRef: `SPIN-${nextSpins}`,
          payoutTarget: 'spin_wheel',
          note: `Daily Spin & Wheel Bonus (₹${reward})`.slice(0, VALIDATION.NOTE_MAX),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });

    const refreshedSpin = await getDoc(spinRef);
    return refreshedSpin.data() as SpinClaim;
  } catch (error) {
    if (error instanceof Error && error.message.includes('Next spin unlocks')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `spin_claims/${user.uid}`);
  }
}

// --- Real-Time Help & Support Live Chat Services ---

export function subscribeSupportChatMessages(
  threadUid: string,
  onData: (messages: SupportChatMessage[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const path = `support_chats/${threadUid}/messages`;
  const q = query(collection(db, 'support_chats', threadUid, 'messages'), orderBy('createdAt', 'asc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const msgs = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<SupportChatMessage, 'id'>),
      }));
      onData(msgs);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError) onError(wrapped as Error);
      }
    },
  );
}

export function subscribeAllSupportChatThreads(
  onData: (threads: SupportChatThread[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const path = 'support_chats';
  const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as SupportChatThread));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError) onError(wrapped as Error);
      }
    },
  );
}

export function subscribeMySupportChatThread(
  threadUid: string,
  onData: (thread: SupportChatThread | null) => void,
  onError?: (err: Error) => void,
): () => void {
  const path = `support_chats/${threadUid}`;
  return onSnapshot(
    doc(db, 'support_chats', threadUid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as SupportChatThread) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onError) onError(wrapped as Error);
      }
    },
  );
}

export async function sendSupportChatMessage(params: {
  threadUid: string;
  senderUser: BattlezoneUser;
  senderRole: 'user' | 'staff';
  senderLabel?: string;
  text: string;
}): Promise<void> {
  const cleanText = params.text.trim().slice(0, 500);
  if (!cleanText) {
    throw new Error('Please type a message.');
  }

  const threadRef = doc(db, 'support_chats', params.threadUid);
  const msgRef = doc(collection(db, 'support_chats', params.threadUid, 'messages'));
  const path = `support_chats/${params.threadUid}/messages`;

  try {
    const existingSnap = await getDoc(threadRef);
    const batch = writeBatch(db);
    const senderName = (
      params.senderLabel ||
      params.senderUser.ffIgn ||
      params.senderUser.displayName ||
      'Player'
    ).slice(0, 60);

    if (!existingSnap.exists()) {
      batch.set(threadRef, {
        uid: params.threadUid,
        userCode: (params.senderUser.userCode || '').slice(0, 20),
        userName: (params.senderUser.ffIgn || params.senderUser.displayName || 'Player').slice(0, 60),
        userEmail: (params.senderUser.email || '').slice(0, 120),
        lastMessage: cleanText,
        lastSender: params.senderRole,
        unreadByStaff: params.senderRole === 'user',
        unreadByUser: params.senderRole === 'staff',
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (params.senderRole === 'user') {
      batch.update(threadRef, {
        userCode: (params.senderUser.userCode || '').slice(0, 20),
        userName: (params.senderUser.ffIgn || params.senderUser.displayName || 'Player').slice(0, 60),
        lastMessage: cleanText,
        lastSender: 'user',
        unreadByStaff: true,
        unreadByUser: false,
        status: 'open',
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(threadRef, {
        lastMessage: cleanText,
        lastSender: 'staff',
        unreadByStaff: false,
        unreadByUser: true,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(msgRef, {
      uid: params.senderUser.uid,
      senderRole: params.senderRole,
      senderName,
      text: cleanText,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function markSupportChatRead(
  threadUid: string,
  viewerRole: 'user' | 'staff',
): Promise<void> {
  const path = `support_chats/${threadUid}`;
  try {
    await updateDoc(doc(db, 'support_chats', threadUid), {
      ...(viewerRole === 'user' ? { unreadByUser: false } : { unreadByStaff: false }),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Silent non-critical read marker
    void path;
  }
}

export async function updateSupportChatStatus(
  threadUid: string,
  status: 'open' | 'resolved',
): Promise<void> {
  const path = `support_chats/${threadUid}`;
  try {
    await updateDoc(doc(db, 'support_chats', threadUid), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}



