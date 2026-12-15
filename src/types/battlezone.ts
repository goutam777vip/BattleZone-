import type { Timestamp } from 'firebase/firestore';

export type TournamentMap = 'Bermuda' | 'Purgatory' | 'Kalahari' | 'Nexterra';
export type TournamentMode = 'Solo' | 'Duo' | 'Squad' | 'Clash Squad';
export type TournamentStatus = 'upcoming' | 'live' | 'completed' | 'cancelled';

export type TransactionType = 'deposit' | 'withdrawal' | 'entry_fee' | 'prize' | 'admin_adjustment';
export type PaymentMethod = 'UPI' | 'Paytm' | 'Wallet' | 'PrizePool' | 'Admin';
export type TransactionStatus = 'pending' | 'approved' | 'rejected' | 'completed';

export type AdminRole = 'owner' | 'co_owner' | 'manager' | 'admin' | 'user_admin';
export type AssignableRole = Exclude<AdminRole, 'owner'>;

export const ROLE_META: Record<
  AdminRole,
  { label: string; rank: number; summary: string }
> = {
  owner: {
    label: 'Owner',
    rank: 1,
    summary: 'Full app control · Add/remove all staff roles · Matches, rooms, wallets & gateway',
  },
  co_owner: {
    label: 'Co-Owner',
    rank: 2,
    summary: 'Full operations · Matches, custom rooms, results, wallets & payment gateway',
  },
  manager: {
    label: 'Manager',
    rank: 3,
    summary: 'Tournaments, custom rooms, match results & UPI/Paytm wallet approvals',
  },
  admin: {
    label: 'Admin',
    rank: 4,
    summary: 'Tournament creation, custom Room ID/Password & match result distribution',
  },
  user_admin: {
    label: 'User Admin',
    rank: 5,
    summary: 'Player directory, wallet adjustments & UPI/Paytm deposit/withdrawal approvals',
  },
};

export interface AdminStaffRecord {
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  addedBy: string;
  inviteId?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface AdminInvite {
  id: string;
  email: string;
  role: AssignableRole;
  addedBy: string;
  createdAt: Timestamp;
}

export interface BattlezoneUser {
  uid: string;
  userCode?: string;
  displayName: string;
  email: string;
  photoURL: string;
  ffIgn: string;
  ffUid: string;
  upiId: string;
  paytmNumber: string;
  depositBalance: number;
  winningBalance: number;
  matchesPlayed: number;
  totalKills: number;
  totalWinnings: number;
  lastJoinedTournamentId?: string;
  lastWithdrawTxId?: string;
  lastSpinClaimAt?: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Tournament {
  id: string;
  title: string;
  map: TournamentMap;
  mode: TournamentMode;
  entryFee: number;
  prizePool: number;
  perKillReward: number;
  maxSlots: number;
  filledSlots: number;
  startTime: string;
  status: TournamentStatus;
  roomPublished: boolean;
  rulesSummary: string;
  isPublic: boolean;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface RoomSecret {
  roomId: string;
  roomPassword: string;
  note: string;
  updatedAt: Timestamp;
}

export interface Registration {
  id: string;
  uid: string;
  tournamentId: string;
  tournamentTitle: string;
  playerName: string;
  ffIgn: string;
  ffUid: string;
  teamName: string;
  slotNumber: number;
  entryFeePaid: number;
  kills: number;
  rank: number;
  prizeWon: number;
  resultDistributed: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface MatchResult {
  id: string;
  uid: string;
  tournamentId: string;
  ffIgn: string;
  teamName: string;
  rank: number;
  kills: number;
  prizeWon: number;
  isPublic: boolean;
  updatedAt: Timestamp;
}

export interface WalletTransaction {
  id: string;
  uid: string;
  userEmail: string;
  userName: string;
  type: TransactionType;
  method: PaymentMethod;
  amount: number;
  status: TransactionStatus;
  utrOrRef: string;
  payoutTarget: string;
  note: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface PaymentSettings {
  merchantUpiId: string;
  merchantName: string;
  paytmNumber: string;
  minDeposit: number;
  minWithdraw: number;
  qrImageUrl?: string;
  isPublic: boolean;
  updatedAt: Timestamp;
}

export interface ReferralCode {
  code: string;
  uid: string;
  displayName: string;
  isPublic: boolean;
  createdAt: Timestamp;
}

export interface Referral {
  id: string;
  uid: string;
  userName: string;
  referrerUid: string;
  code: string;
  rewardAmount: number;
  status: 'pending' | 'credited';
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type SupportTopic = 'buy_admin_panel' | 'payment_help' | 'match_issue' | 'other';

export interface SupportRequest {
  id: string;
  uid: string;
  userEmail: string;
  userName: string;
  contactPhone: string;
  topic: SupportTopic;
  requestedRole: AssignableRole | 'none';
  message: string;
  status: 'open' | 'resolved';
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface LeaderboardEntry {
  uid: string;
  userCode: string;
  ffIgn: string;
  matchesPlayed: number;
  totalKills: number;
  totalWinnings: number;
  isPublic: boolean;
  updatedAt: Timestamp;
}

export interface SpinClaim {
  uid: string;
  userName: string;
  lastReward: number;
  totalSpins: number;
  totalSpinWon: number;
  lastSpinAt: Timestamp;
}

export interface SupportChatThread {
  uid: string;
  userCode: string;
  userName: string;
  userEmail: string;
  lastMessage: string;
  lastSender: 'user' | 'staff';
  unreadByStaff: boolean;
  unreadByUser: boolean;
  status: 'open' | 'resolved';
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface SupportChatMessage {
  id: string;
  uid: string;
  senderRole: 'user' | 'staff';
  senderName: string;
  text: string;
  createdAt: Timestamp;
}

export const VALIDATION = {
  DISPLAY_NAME_MAX: 60,
  FF_IGN_MIN: 2,
  FF_IGN_MAX: 40,
  FF_UID_MIN: 5,
  FF_UID_MAX: 20,
  FF_UID_REGEX: /^[0-9]+$/,
  TEAM_NAME_MAX: 40,
  UPI_ID_MAX: 80,
  PAYTM_MAX: 15,
  TOURNAMENT_TITLE_MIN: 3,
  TOURNAMENT_TITLE_MAX: 80,
  RULES_MAX: 500,
  ROOM_CRED_MAX: 40,
  ROOM_NOTE_MAX: 200,
  UTR_MAX: 80,
  NOTE_MAX: 200,
} as const;

export const ADMIN_BOOTSTRAP_EMAIL = 'goutam777vip@gmail.com';

export function isPlayerMatchProfileComplete(user: BattlezoneUser): {
  complete: boolean;
  missing: string[];
} {
  const missing: string[] = [];
  if (!user.displayName || user.displayName.trim().length < 2) {
    missing.push('Display Name');
  }
  if (!user.ffIgn || user.ffIgn.trim().length < VALIDATION.FF_IGN_MIN) {
    missing.push('Real Free Fire IGN');
  }
  if (
    !user.ffUid ||
    user.ffUid.trim().length < VALIDATION.FF_UID_MIN ||
    !VALIDATION.FF_UID_REGEX.test(user.ffUid.trim())
  ) {
    missing.push('Real Free Fire UID');
  }
  if (!user.upiId || user.upiId.trim().length < 5 || !user.upiId.includes('@')) {
    missing.push('Default UPI ID');
  }
  if (!user.paytmNumber || user.paytmNumber.replace(/[^0-9]/g, '').length < 10) {
    missing.push('10-digit Paytm Number');
  }
  return { complete: missing.length === 0, missing };
}
