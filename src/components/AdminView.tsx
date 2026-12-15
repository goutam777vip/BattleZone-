import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Crown,
  Gift,
  KeyRound,
  MessageCircle,
  MessageSquare,
  Plus,
  QrCode,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  UserPlus,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  adjustUserWalletByAdmin,
  assignStaffByOwner,
  createTournament,
  creditReferralBonus,
  DEFAULT_PAYMENT_SETTINGS,
  deleteTournament,
  distributeMatchResults,
  fetchAllReferrals,
  fetchAllStaffAndInvites,
  fetchAllSupportRequests,
  fetchAllUsers,
  fetchAllWalletTransactions,
  fetchRoomSecret,
  fetchTournamentRegistrations,
  markSupportChatRead,
  processWalletTransaction,
  removeInviteByOwner,
  removeStaffByOwner,
  saveRoomCredentials,
  seedStarterTournaments,
  sendSupportChatMessage,
  subscribeAllSupportChatThreads,
  subscribeSupportChatMessages,
  updatePaymentSettings,
  updateStaffRoleByOwner,
  updateSupportChatStatus,
  updateSupportRequestStatus,
  updateTournamentStatus,
} from '../lib/battlezoneService';
import { QrCodeCanvas } from './QrCodeCanvas';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  type AdminInvite,
  type AdminRole,
  type AdminStaffRecord,
  type AssignableRole,
  type BattlezoneUser,
  type PaymentSettings,
  type Referral,
  type Registration,
  ROLE_META,
  type SupportChatMessage,
  type SupportChatThread,
  type SupportRequest,
  type Tournament,
  type TournamentMap,
  type TournamentMode,
  type TournamentStatus,
  type WalletTransaction,
} from '../types/battlezone';

interface AdminViewProps {
  adminUser: BattlezoneUser;
  staffRole: AdminRole;
  tournaments: Tournament[];
  paymentSettings: PaymentSettings | null;
  onRefreshAll: () => Promise<void>;
}

type AdminSection = 'tournaments' | 'wallets' | 'staff' | 'support' | 'settings';

const ASSIGNABLE_ROLES: AssignableRole[] = ['co_owner', 'manager', 'admin', 'user_admin'];

async function compressQrImageFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a PNG, JPG, or WEBP QR code image.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  if (
    rawDataUrl.length <= 135000 &&
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(rawDataUrl)
  ) {
    return rawDataUrl;
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Selected file could not be decoded as an image.'));
    image.src = rawDataUrl;
  });

  const attempts: Array<{ maxDim: number; mime: string; quality: number }> = [
    { maxDim: 520, mime: 'image/webp', quality: 0.88 },
    { maxDim: 520, mime: 'image/jpeg', quality: 0.86 },
    { maxDim: 420, mime: 'image/jpeg', quality: 0.75 },
    { maxDim: 340, mime: 'image/jpeg', quality: 0.65 },
  ];

  for (const cfg of attempts) {
    const scale = Math.min(1, cfg.maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const out = canvas.toDataURL(cfg.mime, cfg.quality);
    if (
      out.length <= 145000 &&
      /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(out)
    ) {
      return out;
    }
  }

  throw new Error('QR image is too large even after compression. Try cropping closer to the QR square.');
}

export function AdminView({
  adminUser,
  staffRole,
  tournaments,
  paymentSettings,
  onRefreshAll,
}: AdminViewProps) {
  const canTournaments = ['owner', 'co_owner', 'manager', 'admin'].includes(staffRole);
  const canDeleteTournaments = ['owner', 'co_owner'].includes(staffRole);
  const canWallets = ['owner', 'co_owner', 'manager', 'user_admin'].includes(staffRole);
  const canGateway = ['owner', 'co_owner'].includes(staffRole);
  const isOwner = staffRole === 'owner';

  const defaultSection: AdminSection = canTournaments
    ? 'tournaments'
    : canWallets
      ? 'wallets'
      : 'staff';

  const [section, setSection] = useState<AdminSection>(defaultSection);
  const [notice, setNotice] = useState<{ ok: boolean; msg: string } | null>(null);

  // Create tournament form
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [title, setTitle] = useState('');
  const [map, setMap] = useState<TournamentMap>('Bermuda');
  const [mode, setMode] = useState<TournamentMode>('Squad');
  const [entryFee, setEntryFee] = useState('40');
  const [prizePool, setPrizePool] = useState('1500');
  const [perKillReward, setPerKillReward] = useState('15');
  const [maxSlots, setMaxSlots] = useState('48');
  const [startTime, setStartTime] = useState('Today · 9:00 PM IST');
  const [rulesSummary, setRulesSummary] = useState(
    'Mobile players only. Room ID & Password unlock 15 minutes before match start.',
  );
  const [creating, setCreating] = useState(false);

  // Room & Results management
  const [selectedTourn, setSelectedTourn] = useState<Tournament | null>(null);
  const [roomId, setRoomId] = useState('');
  const [roomPassword, setRoomPassword] = useState('');
  const [roomNote, setRoomNote] = useState('');
  const [roomPublished, setRoomPublished] = useState(false);
  const [savingRoom, setSavingRoom] = useState(false);

  const [roster, setRoster] = useState<Registration[]>([]);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [resultDrafts, setResultDrafts] = useState<
    Record<string, { kills: string; rank: string; prizeWon: string }>
  >({});
  const [distributing, setDistributing] = useState(false);

  // Wallets & Users & Referrals
  const [allTx, setAllTx] = useState<WalletTransaction[]>([]);
  const [allUsers, setAllUsers] = useState<BattlezoneUser[]>([]);
  const [allReferrals, setAllReferrals] = useState<Referral[]>([]);
  const [loadingWallets, setLoadingWallets] = useState(false);
  const [payoutUtrMap, setPayoutUtrMap] = useState<Record<string, string>>({});
  const [adjustTarget, setAdjustTarget] = useState<BattlezoneUser | null>(null);
  const [adjustWalletType, setAdjustWalletType] = useState<'depositBalance' | 'winningBalance'>(
    'depositBalance',
  );
  const [adjustOp, setAdjustOp] = useState<'credit' | 'debit'>('credit');
  const [adjustAmount, setAdjustAmount] = useState('100');
  const [adjustNote, setAdjustNote] = useState('');

  // Support & Buy Requests + Live Support Chat
  const [supportSubTab, setSupportSubTab] = useState<'chat' | 'tickets'>('chat');
  const [supportRequests, setSupportRequests] = useState<SupportRequest[]>([]);
  const [loadingSupport, setLoadingSupport] = useState(false);
  const [chatThreads, setChatThreads] = useState<SupportChatThread[]>([]);
  const [selectedChatUid, setSelectedChatUid] = useState<string | null>(null);
  const [selectedChatMsgs, setSelectedChatMsgs] = useState<SupportChatMessage[]>([]);
  const [staffReplyInput, setStaffReplyInput] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const adminChatEndRef = useRef<HTMLDivElement>(null);

  // Staff & Roles
  const [staffList, setStaffList] = useState<AdminStaffRecord[]>([]);
  const [inviteList, setInviteList] = useState<AdminInvite[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffRole, setNewStaffRole] = useState<AssignableRole>('co_owner');
  const [addingStaff, setAddingStaff] = useState(false);

  // Gateway settings
  const activeSettings = paymentSettings || DEFAULT_PAYMENT_SETTINGS;
  const [merchantUpiId, setMerchantUpiId] = useState(activeSettings.merchantUpiId);
  const [merchantName, setMerchantName] = useState(activeSettings.merchantName);
  const [paytmNumber, setPaytmNumber] = useState(activeSettings.paytmNumber);
  const [minDeposit, setMinDeposit] = useState(String(activeSettings.minDeposit));
  const [minWithdraw, setMinWithdraw] = useState(String(activeSettings.minWithdraw));
  const [qrImageUrl, setQrImageUrl] = useState(activeSettings.qrImageUrl || '');
  const [uploadingQr, setUploadingQr] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    if (paymentSettings) {
      setMerchantUpiId(paymentSettings.merchantUpiId);
      setMerchantName(paymentSettings.merchantName);
      setPaytmNumber(paymentSettings.paytmNumber);
      setMinDeposit(String(paymentSettings.minDeposit));
      setMinWithdraw(String(paymentSettings.minWithdraw));
      setQrImageUrl(paymentSettings.qrImageUrl || '');
    }
  }, [paymentSettings]);

  const loadWalletAdminData = useCallback(async () => {
    setLoadingWallets(true);
    try {
      const [txList, usersList, refList] = await Promise.all([
        fetchAllWalletTransactions(),
        fetchAllUsers(),
        fetchAllReferrals(),
      ]);
      setAllTx(txList);
      setAllUsers(usersList);
      setAllReferrals(refList);
    } finally {
      setLoadingWallets(false);
    }
  }, []);

  const loadStaffAdminData = useCallback(async () => {
    setLoadingStaff(true);
    try {
      const [{ staff, invites }, usersList] = await Promise.all([
        fetchAllStaffAndInvites(),
        fetchAllUsers(),
      ]);
      setStaffList(
        staff.sort((a, b) => ROLE_META[a.role].rank - ROLE_META[b.role].rank),
      );
      setInviteList(invites);
      setAllUsers(usersList);
    } finally {
      setLoadingStaff(false);
    }
  }, []);

  const loadSupportAdminData = useCallback(async () => {
    setLoadingSupport(true);
    try {
      const list = await fetchAllSupportRequests();
      setSupportRequests(list);
    } finally {
      setLoadingSupport(false);
    }
  }, []);

  useEffect(() => {
    if (section === 'wallets' && canWallets) {
      void loadWalletAdminData();
    } else if (section === 'staff') {
      void loadStaffAdminData();
    } else if (section === 'support') {
      void loadSupportAdminData();
    }
  }, [section, canWallets, loadWalletAdminData, loadStaffAdminData, loadSupportAdminData]);

  useEffect(() => {
    if (section !== 'support') return;
    const unsub = subscribeAllSupportChatThreads(
      (threads) => {
        setChatThreads(threads);
        setSelectedChatUid((prev) => {
          if (prev && threads.some((t) => t.uid === prev)) return prev;
          return threads[0]?.uid ?? null;
        });
      },
      (err) => {
        setNotice({ ok: false, msg: err.message });
      },
    );
    return unsub;
  }, [section]);

  useEffect(() => {
    if (section !== 'support' || !selectedChatUid) {
      setSelectedChatMsgs([]);
      return;
    }
    const unsub = subscribeSupportChatMessages(
      selectedChatUid,
      (msgs) => {
        setSelectedChatMsgs(msgs);
      },
      (err) => {
        setNotice({ ok: false, msg: err.message });
      },
    );
    return unsub;
  }, [section, selectedChatUid]);

  const activeChatThread = useMemo(
    () => chatThreads.find((t) => t.uid === selectedChatUid) || null,
    [chatThreads, selectedChatUid],
  );

  useEffect(() => {
    if (section === 'support' && activeChatThread?.unreadByStaff) {
      void markSupportChatRead(activeChatThread.uid, 'staff');
    }
  }, [section, activeChatThread?.uid, activeChatThread?.unreadByStaff]);

  useEffect(() => {
    if (section === 'support' && supportSubTab === 'chat') {
      adminChatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [selectedChatMsgs, section, supportSubTab]);

  async function openTournamentConsole(t: Tournament) {
    setSelectedTourn(t);
    setRoomPublished(t.roomPublished);
    setRoomId('');
    setRoomPassword('');
    setRoomNote('');
    setLoadingRoster(true);
    try {
      const [secret, regs] = await Promise.all([
        fetchRoomSecret(t.id).catch(() => null),
        fetchTournamentRegistrations(t.id),
      ]);
      if (secret) {
        setRoomId(secret.roomId);
        setRoomPassword(secret.roomPassword);
        setRoomNote(secret.note);
      }
      setRoster(regs);
      const drafts: Record<string, { kills: string; rank: string; prizeWon: string }> = {};
      for (const r of regs) {
        drafts[r.id] = {
          kills: String(r.kills),
          rank: String(r.rank),
          prizeWon: String(r.prizeWon),
        };
      }
      setResultDrafts(drafts);
    } catch (err) {
      setNotice({
        ok: false,
        msg:
          err instanceof Error
            ? err.message
            : 'Could not load tournament room and roster right now.',
      });
    } finally {
      setLoadingRoster(false);
    }
  }

  async function handleCreateTournament(e: FormEvent) {
    e.preventDefault();
    setNotice(null);
    setCreating(true);
    try {
      await createTournament(adminUser.uid, {
        title,
        map,
        mode,
        entryFee: Number(entryFee) || 0,
        prizePool: Number(prizePool) || 0,
        perKillReward: Number(perKillReward) || 0,
        maxSlots: Number(maxSlots) || 48,
        startTime,
        rulesSummary,
      });
      setTitle('');
      setShowCreateForm(false);
      setNotice({ ok: true, msg: 'Tournament created and published to Battlezone Menu.' });
      await onRefreshAll();
    } catch (err) {
      setNotice({ ok: false, msg: err instanceof Error ? err.message : 'Failed to create match.' });
    } finally {
      setCreating(false);
    }
  }

  async function handleSeedStarters() {
    setNotice(null);
    try {
      await seedStarterTournaments(adminUser.uid);
      setNotice({ ok: true, msg: '4 daily starter Free Fire tournaments created.' });
      await onRefreshAll();
    } catch (err) {
      setNotice({ ok: false, msg: err instanceof Error ? err.message : 'Could not seed matches.' });
    }
  }

  async function handleSaveRoom(e: FormEvent) {
    e.preventDefault();
    if (!selectedTourn) return;
    setSavingRoom(true);
    setNotice(null);
    try {
      await saveRoomCredentials(selectedTourn.id, {
        roomId,
        roomPassword,
        note: roomNote,
        publish: roomPublished,
      });
      setNotice({
        ok: true,
        msg: roomPublished
          ? 'Custom Room ID & Password published to all joined players.'
          : 'Room credentials saved privately (hidden from players).',
      });
      await onRefreshAll();
    } catch (err) {
      setNotice({ ok: false, msg: err instanceof Error ? err.message : 'Could not save room.' });
    } finally {
      setSavingRoom(false);
    }
  }

  function autoCalculateKillPrizes() {
    if (!selectedTourn) return;
    const perKill = selectedTourn.perKillReward;
    setResultDrafts((prev) => {
      const next = { ...prev };
      for (const reg of roster) {
        const current = next[reg.id] || { kills: '0', rank: '0', prizeWon: '0' };
        const killsNum = Math.max(0, Math.trunc(Number(current.kills) || 0));
        const rankNum = Math.max(0, Math.trunc(Number(current.rank) || 0));
        const rankBonus =
          rankNum === 1
            ? Math.round(selectedTourn.prizePool * 0.5)
            : rankNum === 2
              ? Math.round(selectedTourn.prizePool * 0.25)
              : rankNum === 3
                ? Math.round(selectedTourn.prizePool * 0.1)
                : 0;
        next[reg.id] = {
          ...current,
          prizeWon: String(killsNum * perKill + rankBonus),
        };
      }
      return next;
    });
  }

  async function handleDistributeResults() {
    if (!selectedTourn || roster.length === 0) return;
    setDistributing(true);
    setNotice(null);
    try {
      const payload = roster.map((reg) => {
        const d = resultDrafts[reg.id] || { kills: '0', rank: '0', prizeWon: '0' };
        return {
          reg,
          kills: Number(d.kills) || 0,
          rank: Number(d.rank) || 0,
          prizeWon: Number(d.prizeWon) || 0,
        };
      });
      await distributeMatchResults(selectedTourn, payload);
      setNotice({
        ok: true,
        msg: 'Match completed! Prizes credited to winner wallets and leaderboard published.',
      });
      await onRefreshAll();
      await openTournamentConsole({ ...selectedTourn, status: 'completed' });
    } catch (err) {
      setNotice({ ok: false, msg: err instanceof Error ? err.message : 'Distribution failed.' });
    } finally {
      setDistributing(false);
    }
  }

  async function handleTxAction(txItem: WalletTransaction, action: 'approve' | 'reject') {
    setNotice(null);
    try {
      await processWalletTransaction(txItem, action, payoutUtrMap[txItem.id]);
      setNotice({
        ok: true,
        msg: `${txItem.type} of ₹${txItem.amount} ${action === 'approve' ? 'approved' : 'rejected'}.`,
      });
      await Promise.all([loadWalletAdminData(), onRefreshAll()]);
    } catch (err) {
      setNotice({ ok: false, msg: err instanceof Error ? err.message : 'Transaction update failed.' });
    }
  }

  async function handleAdjustWallet(e: FormEvent) {
    e.preventDefault();
    if (!adjustTarget) return;
    setNotice(null);
    try {
      await adjustUserWalletByAdmin(adjustTarget, {
        walletType: adjustWalletType,
        operation: adjustOp,
        amount: Number(adjustAmount) || 0,
        note: adjustNote,
      });
      setAdjustTarget(null);
      setAdjustAmount('100');
      setAdjustNote('');
      setNotice({ ok: true, msg: `Updated wallet for ${adjustTarget.displayName}.` });
      await Promise.all([loadWalletAdminData(), onRefreshAll()]);
    } catch (err) {
      setNotice({ ok: false, msg: err instanceof Error ? err.message : 'Adjustment failed.' });
    }
  }

  async function handleAddStaff(e: FormEvent) {
    e.preventDefault();
    setNotice(null);
    setAddingStaff(true);
    try {
      const outcome = await assignStaffByOwner(
        adminUser.email,
        newStaffEmail,
        newStaffRole,
        allUsers,
      );
      setNewStaffEmail('');
      setNotice({
        ok: true,
        msg:
          outcome === 'assigned'
            ? `Assigned ${ROLE_META[newStaffRole].label} role immediately.`
            : `Invitation saved! They will receive ${ROLE_META[newStaffRole].label} access as soon as they sign in.`,
      });
      await loadStaffAdminData();
    } catch (err) {
      setNotice({ ok: false, msg: err instanceof Error ? err.message : 'Could not add staff.' });
    } finally {
      setAddingStaff(false);
    }
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setNotice(null);
    try {
      await updatePaymentSettings({
        merchantUpiId,
        merchantName,
        paytmNumber,
        minDeposit: Number(minDeposit) || 20,
        minWithdraw: Number(minWithdraw) || 50,
        qrImageUrl,
      });
      setNotice({ ok: true, msg: 'UPI & Paytm merchant gateway settings saved.' });
      await onRefreshAll();
    } catch (err) {
      setNotice({ ok: false, msg: err instanceof Error ? err.message : 'Could not save settings.' });
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleQrFileChange(file: File | undefined) {
    if (!file) return;
    setUploadingQr(true);
    setNotice(null);
    try {
      const dataUrl = await compressQrImageFile(file);
      setQrImageUrl(dataUrl);
      await updatePaymentSettings({
        merchantUpiId,
        merchantName,
        paytmNumber,
        minDeposit: Number(minDeposit) || 20,
        minWithdraw: Number(minWithdraw) || 50,
        qrImageUrl: dataUrl,
      });
      setNotice({
        ok: true,
        msg: 'Payment QR image uploaded and published to Player Wallet!',
      });
      await onRefreshAll();
    } catch (err) {
      setNotice({
        ok: false,
        msg: err instanceof Error ? err.message : 'Failed to upload QR image.',
      });
    } finally {
      setUploadingQr(false);
    }
  }

  async function handleRemoveQrImage() {
    setUploadingQr(true);
    setNotice(null);
    try {
      setQrImageUrl('');
      await updatePaymentSettings({
        merchantUpiId,
        merchantName,
        paytmNumber,
        minDeposit: Number(minDeposit) || 20,
        minWithdraw: Number(minWithdraw) || 50,
        qrImageUrl: '',
      });
      setNotice({
        ok: true,
        msg: 'Custom QR removed. Wallet reverted to auto-generated UPI QR.',
      });
      await onRefreshAll();
    } catch (err) {
      setNotice({
        ok: false,
        msg: err instanceof Error ? err.message : 'Could not remove QR image.',
      });
    } finally {
      setUploadingQr(false);
    }
  }

  async function handleCreditReferral(refItem: Referral) {
    setNotice(null);
    try {
      await creditReferralBonus(refItem);
      setNotice({
        ok: true,
        msg: `Credited ₹${refItem.rewardAmount} referral bonus for ${refItem.userName}.`,
      });
      await Promise.all([loadWalletAdminData(), onRefreshAll()]);
    } catch (err) {
      setNotice({
        ok: false,
        msg: err instanceof Error ? err.message : 'Could not credit referral bonus.',
      });
    }
  }

  async function handleToggleSupportStatus(req: SupportRequest) {
    setNotice(null);
    const nextStatus = req.status === 'open' ? 'resolved' : 'open';
    try {
      await updateSupportRequestStatus(req.id, nextStatus);
      setNotice({
        ok: true,
        msg: `Marked request from ${req.userName} as ${nextStatus}.`,
      });
      await loadSupportAdminData();
    } catch (err) {
      setNotice({
        ok: false,
        msg: err instanceof Error ? err.message : 'Could not update request status.',
      });
    }
  }

  async function handleSendStaffReply(e: FormEvent) {
    e.preventDefault();
    if (!selectedChatUid || !staffReplyInput.trim()) return;
    setSendingReply(true);
    setNotice(null);
    try {
      await sendSupportChatMessage({
        threadUid: selectedChatUid,
        senderUser: adminUser,
        senderRole: 'staff',
        senderLabel: `${ROLE_META[staffRole].label} · ${adminUser.displayName}`,
        text: staffReplyInput,
      });
      setStaffReplyInput('');
    } catch (err) {
      setNotice({
        ok: false,
        msg: err instanceof Error ? err.message : 'Could not send chat reply.',
      });
    } finally {
      setSendingReply(false);
    }
  }

  const unreadChatCount = chatThreads.filter((t) => t.unreadByStaff).length;

  const pendingDeposits = allTx.filter((t) => t.type === 'deposit' && t.status === 'pending');
  const pendingWithdrawals = allTx.filter((t) => t.type === 'withdrawal' && t.status === 'pending');
  const pendingReferrals = allReferrals.filter((r) => r.status === 'pending');

  const assignableUsers = useMemo(
    () => allUsers.filter((u) => u.email.toLowerCase() !== ADMIN_BOOTSTRAP_EMAIL),
    [allUsers],
  );

  const roleInfo = ROLE_META[staffRole];

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#FF8A5B]">
            {isOwner ? <Crown className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
            <span>
              {roleInfo.label} Console · {roleInfo.summary}
            </span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mt-0.5">
            Battlezone Management
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#121620] border border-white/[0.08] rounded-xl overflow-x-auto max-w-full">
            {canTournaments && (
              <button
                type="button"
                onClick={() => setSection('tournaments')}
                className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  section === 'tournaments'
                    ? 'bg-[#FF5A1F] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Trophy className="w-3.5 h-3.5" />
                Matches &amp; Rooms
              </button>
            )}
            {canWallets && (
              <button
                type="button"
                onClick={() => setSection('wallets')}
                className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  section === 'wallets'
                    ? 'bg-[#FF5A1F] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Wallet className="w-3.5 h-3.5" />
                Wallets &amp; UPI
              </button>
            )}
            <button
              type="button"
              onClick={() => setSection('staff')}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                section === 'staff'
                  ? 'bg-[#FF5A1F] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Staff &amp; Roles
            </button>
            <button
              type="button"
              onClick={() => setSection('support')}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                section === 'support'
                  ? 'bg-[#FF5A1F] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Support &amp; Buy
            </button>
            {canGateway && (
              <button
                type="button"
                onClick={() => setSection('settings')}
                className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  section === 'settings'
                    ? 'bg-[#FF5A1F] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Settings className="w-3.5 h-3.5" />
                Gateway
              </button>
            )}
          </div>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
            notice.ok
              ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
              : 'bg-red-500/10 border-red-500/25 text-red-300'
          }`}
        >
          {notice.ok ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <XCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{notice.msg}</span>
        </div>
      )}

      {/* SECTION 1: TOURNAMENTS & ROOMS */}
      {section === 'tournaments' && canTournaments && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (showCreateForm && entryFee !== '0') {
                  setShowCreateForm(false);
                } else {
                  setEntryFee('40');
                  setPrizePool('1500');
                  setPerKillReward('15');
                  setTitle('');
                  setShowCreateForm(true);
                }
              }}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF5A1F] hover:bg-[#e84e17] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {showCreateForm && entryFee !== '0' ? 'Close Match Form' : 'Create Tournament'}
            </button>

            <button
              type="button"
              onClick={() => {
                setEntryFee('0');
                setPrizePool('200');
                setPerKillReward('5');
                setTitle((prev) => prev || 'Free Fire Giveaway Cup');
                setShowCreateForm(true);
              }}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <Gift className="w-4 h-4" />
              Create Free Tournament (₹0)
            </button>

            <button
              type="button"
              onClick={handleSeedStarters}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-[#FF8A5B]" />
              Seed 4 Daily Matches
            </button>
          </div>

          {showCreateForm && (
            <form
              onSubmit={handleCreateTournament}
              className="bg-[#121620] border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-2xl font-bold text-white">
                  {entryFee === '0' ? 'New Free Tournament (₹0 Entry)' : 'New Daily Tournament'}
                </h2>
                <div className="flex items-center gap-1 p-1 rounded-xl bg-[#090B10] border border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      if (entryFee === '0') setEntryFee('40');
                    }}
                    className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      entryFee !== '0'
                        ? 'bg-[#FF5A1F] text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Paid Match
                  </button>
                  <button
                    type="button"
                    onClick={() => setEntryFee('0')}
                    className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      entryFee === '0'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Free Tournament (₹0)
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="sm:col-span-2 space-y-1.5">
                  <label htmlFor="t-title" className="block text-xs font-medium text-slate-300">
                    Match Title
                  </label>
                  <input
                    id="t-title"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Bermuda Pro Squad Cup"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF5A1F]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="t-map" className="block text-xs font-medium text-slate-300">
                    Map
                  </label>
                  <select
                    id="t-map"
                    value={map}
                    onChange={(e) => setMap(e.target.value as TournamentMap)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
                  >
                    <option value="Bermuda">Bermuda</option>
                    <option value="Purgatory">Purgatory</option>
                    <option value="Kalahari">Kalahari</option>
                    <option value="Nexterra">Nexterra</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="t-mode" className="block text-xs font-medium text-slate-300">
                    Mode
                  </label>
                  <select
                    id="t-mode"
                    value={mode}
                    onChange={(e) => setMode(e.target.value as TournamentMode)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
                  >
                    <option value="Solo">Solo</option>
                    <option value="Duo">Duo</option>
                    <option value="Squad">Squad</option>
                    <option value="Clash Squad">Clash Squad</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="t-fee" className="block text-xs font-medium text-slate-300">
                    Entry Fee (₹0 = Free)
                  </label>
                  <input
                    id="t-fee"
                    type="number"
                    min={0}
                    value={entryFee}
                    onChange={(e) => setEntryFee(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono-num text-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="t-prize" className="block text-xs font-medium text-slate-300">
                    Prize Pool (₹)
                  </label>
                  <input
                    id="t-prize"
                    type="number"
                    min={0}
                    value={prizePool}
                    onChange={(e) => setPrizePool(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono-num text-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="t-kill" className="block text-xs font-medium text-slate-300">
                    Per Kill (₹)
                  </label>
                  <input
                    id="t-kill"
                    type="number"
                    min={0}
                    value={perKillReward}
                    onChange={(e) => setPerKillReward(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono-num text-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="t-slots" className="block text-xs font-medium text-slate-300">
                    Max Slots
                  </label>
                  <input
                    id="t-slots"
                    type="number"
                    min={2}
                    max={100}
                    value={maxSlots}
                    onChange={(e) => setMaxSlots(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono-num text-white"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <label htmlFor="t-time" className="block text-xs font-medium text-slate-300">
                    Start Schedule
                  </label>
                  <input
                    id="t-time"
                    type="text"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <label htmlFor="t-rules" className="block text-xs font-medium text-slate-300">
                    Rules Summary
                  </label>
                  <input
                    id="t-rules"
                    type="text"
                    value={rulesSummary}
                    onChange={(e) => setRulesSummary(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={creating}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FF5A1F] hover:bg-[#e84e17] text-white text-sm font-semibold cursor-pointer"
              >
                {creating ? 'Publishing...' : 'Publish Tournament'}
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 space-y-3">
              {tournaments.map((t) => {
                const isSelected = selectedTourn?.id === t.id;
                return (
                  <div
                    key={t.id}
                    className={`p-4 rounded-2xl border transition-colors ${
                      isSelected
                        ? 'bg-[#171C29] border-[#FF5A1F]'
                        : 'bg-[#121620] border-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs text-slate-400 truncate">
                          {t.map} · {t.mode} · {t.startTime}
                        </p>
                        <h3 className="font-display text-xl font-bold text-white truncate">
                          {t.title}
                        </h3>
                        <p className="text-xs font-mono-num text-slate-300 mt-1">
                          Slots {t.filledSlots}/{t.maxSlots} · Fee ₹{t.entryFee} · Pool ₹{t.prizePool}
                        </p>
                      </div>
                      {canDeleteTournaments && (
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteTournament(t.id);
                            if (isSelected) setSelectedTourn(null);
                            await onRefreshAll();
                          }}
                          aria-label={`Delete ${t.title}`}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <div className="mt-3 pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                      <select
                        aria-label={`Status for ${t.title}`}
                        value={t.status}
                        onChange={async (e) => {
                          await updateTournamentStatus(t.id, {
                            status: e.target.value as TournamentStatus,
                          });
                          await onRefreshAll();
                        }}
                        className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#090B10] border border-white/10 text-xs font-semibold text-white"
                      >
                        <option value="upcoming">Upcoming</option>
                        <option value="live">Live</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => openTournamentConsole(t)}
                        className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-xs font-semibold text-white cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5 text-[#FF8A5B]" />
                        Room &amp; Results
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="lg:col-span-7 bg-[#121620] border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-6">
              {!selectedTourn ? (
                <div className="py-16 text-center space-y-2">
                  <KeyRound className="w-8 h-8 text-slate-500 mx-auto" />
                  <p className="text-sm text-slate-400">
                    Select &ldquo;Room &amp; Results&rdquo; on any tournament to distribute Custom Room ID/Password or match cash prizes.
                  </p>
                </div>
              ) : (
                <>
                  <div>
                    <p className="text-xs text-[#FF8A5B]">
                      {selectedTourn.map} · {selectedTourn.mode} · Per Kill ₹{selectedTourn.perKillReward}
                    </p>
                    <h2 className="font-display text-2xl font-bold text-white">
                      {selectedTourn.title}
                    </h2>
                  </div>

                  <form
                    onSubmit={handleSaveRoom}
                    className="p-4 rounded-xl bg-[#090B10] border border-white/[0.08] space-y-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                        <KeyRound className="w-4 h-4 text-[#FF5A1F]" />
                        Custom Room ID &amp; Password Distribution
                      </h3>
                      <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={roomPublished}
                          onChange={(e) => setRoomPublished(e.target.checked)}
                          className="accent-[#FF5A1F] w-4 h-4"
                        />
                        Publish to Joined Players
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        placeholder="Custom Room ID (e.g. 48291055)"
                        value={roomId}
                        onChange={(e) => setRoomId(e.target.value)}
                        className="min-h-[42px] px-3 py-2 rounded-xl bg-[#121620] border border-white/10 text-sm font-mono-num text-white"
                      />
                      <input
                        type="text"
                        placeholder="Room Password (e.g. BZ99)"
                        value={roomPassword}
                        onChange={(e) => setRoomPassword(e.target.value)}
                        className="min-h-[42px] px-3 py-2 rounded-xl bg-[#121620] border border-white/10 text-sm font-mono-num text-white"
                      />
                    </div>

                    <input
                      type="text"
                      placeholder="Lobby instructions (e.g. Join 10 mins early, slot check active)"
                      value={roomNote}
                      onChange={(e) => setRoomNote(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#121620] border border-white/10 text-sm text-white"
                    />

                    <button
                      type="submit"
                      disabled={savingRoom}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-[#FF5A1F] hover:bg-[#e84e17] text-white text-xs font-semibold cursor-pointer"
                    >
                      {savingRoom ? 'Saving...' : 'Save & Update Room Credentials'}
                    </button>
                  </form>

                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                        <Users className="w-4 h-4 text-emerald-400" />
                        Joined Roster &amp; Results ({roster.length})
                      </h3>
                      {roster.length > 0 && (
                        <button
                          type="button"
                          onClick={autoCalculateKillPrizes}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-white cursor-pointer"
                        >
                          Auto-Calc Rank &amp; Kill Prizes
                        </button>
                      )}
                    </div>

                    {loadingRoster ? (
                      <p className="text-xs text-slate-400">Loading joined players...</p>
                    ) : roster.length === 0 ? (
                      <p className="text-xs text-slate-400 py-4">
                        No players have joined this lobby yet.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-[#090B10] text-slate-400">
                              <tr>
                                <th className="py-2.5 px-3">Slot &amp; Player</th>
                                <th className="py-2.5 px-2">Rank</th>
                                <th className="py-2.5 px-2">Kills</th>
                                <th className="py-2.5 px-2">Prize (₹)</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/[0.06] bg-[#0E121B]">
                              {roster.map((reg) => {
                                const draft = resultDrafts[reg.id] || {
                                  kills: '0',
                                  rank: '0',
                                  prizeWon: '0',
                                };
                                return (
                                  <tr key={reg.id}>
                                    <td className="py-2.5 px-3">
                                      <div className="font-semibold text-white">
                                        #{reg.slotNumber} · {reg.ffIgn}
                                      </div>
                                      <div className="font-mono-num text-[11px] text-slate-400">
                                        UID: {reg.ffUid}
                                        {reg.teamName ? ` · ${reg.teamName}` : ''}
                                      </div>
                                    </td>
                                    <td className="py-2 px-2">
                                      <input
                                        type="number"
                                        min={0}
                                        aria-label={`Rank for ${reg.ffIgn}`}
                                        value={draft.rank}
                                        onChange={(e) =>
                                          setResultDrafts((prev) => ({
                                            ...prev,
                                            [reg.id]: { ...draft, rank: e.target.value },
                                          }))
                                        }
                                        className="w-16 px-2 py-1.5 rounded-lg bg-[#090B10] border border-white/10 font-mono-num text-white"
                                      />
                                    </td>
                                    <td className="py-2 px-2">
                                      <input
                                        type="number"
                                        min={0}
                                        aria-label={`Kills for ${reg.ffIgn}`}
                                        value={draft.kills}
                                        onChange={(e) =>
                                          setResultDrafts((prev) => ({
                                            ...prev,
                                            [reg.id]: { ...draft, kills: e.target.value },
                                          }))
                                        }
                                        className="w-16 px-2 py-1.5 rounded-lg bg-[#090B10] border border-white/10 font-mono-num text-white"
                                      />
                                    </td>
                                    <td className="py-2 px-2">
                                      <input
                                        type="number"
                                        min={0}
                                        aria-label={`Prize for ${reg.ffIgn}`}
                                        value={draft.prizeWon}
                                        onChange={(e) =>
                                          setResultDrafts((prev) => ({
                                            ...prev,
                                            [reg.id]: { ...draft, prizeWon: e.target.value },
                                          }))
                                        }
                                        className="w-24 px-2 py-1.5 rounded-lg bg-[#090B10] border border-white/10 font-mono-num text-emerald-400 font-semibold"
                                      />
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        <button
                          type="button"
                          disabled={distributing}
                          onClick={handleDistributeResults}
                          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors cursor-pointer"
                        >
                          {distributing
                            ? 'Distributing Cash Prizes...'
                            : 'Distribute Prizes & Complete Match'}
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: WALLETS & UPI/PAYTM APPROVALS */}
      {section === 'wallets' && canWallets && (
        <div className="space-y-6">
          {loadingWallets ? (
            <p className="text-sm text-slate-400">Loading wallet requests and player balances...</p>
          ) : (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="bg-[#121620] border border-white/[0.08] rounded-2xl p-5 space-y-4">
                  <h2 className="font-display text-2xl font-bold text-white">
                    Pending UPI / Paytm Deposits ({pendingDeposits.length})
                  </h2>
                  {pendingDeposits.length === 0 ? (
                    <p className="text-xs text-slate-400 py-4">No pending deposit verifications.</p>
                  ) : (
                    <div className="space-y-3">
                      {pendingDeposits.map((tx) => (
                        <div
                          key={tx.id}
                          className="p-4 rounded-xl bg-[#090B10] border border-white/[0.08] space-y-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-sm font-semibold text-white">
                                {tx.userName} ({tx.method})
                              </div>
                              <div className="text-xs font-mono-num text-slate-400">
                                UTR / Ref: {tx.utrOrRef}
                              </div>
                            </div>
                            <div className="font-mono-num text-lg font-bold text-emerald-400">
                              ₹{tx.amount.toLocaleString('en-IN')}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleTxAction(tx, 'approve')}
                              className="flex-1 min-h-[40px] rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                            >
                              Approve &amp; Credit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleTxAction(tx, 'reject')}
                              className="min-h-[40px] px-4 rounded-lg bg-white/[0.06] hover:bg-red-500/20 text-slate-200 hover:text-red-300 text-xs font-semibold cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="bg-[#121620] border border-white/[0.08] rounded-2xl p-5 space-y-4">
                  <h2 className="font-display text-2xl font-bold text-white">
                    Pending UPI / Paytm Withdrawals ({pendingWithdrawals.length})
                  </h2>
                  {pendingWithdrawals.length === 0 ? (
                    <p className="text-xs text-slate-400 py-4">No pending withdrawal payouts.</p>
                  ) : (
                    <div className="space-y-3">
                      {pendingWithdrawals.map((tx) => (
                        <div
                          key={tx.id}
                          className="p-4 rounded-xl bg-[#090B10] border border-white/[0.08] space-y-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-sm font-semibold text-white">
                                {tx.userName} ({tx.method})
                              </div>
                              <div className="text-xs font-mono-num text-[#FF8A5B]">
                                Pay To: {tx.payoutTarget}
                              </div>
                            </div>
                            <div className="font-mono-num text-lg font-bold text-white">
                              ₹{tx.amount.toLocaleString('en-IN')}
                            </div>
                          </div>
                          <input
                            type="text"
                            placeholder="Payout UTR / Ref (optional)"
                            value={payoutUtrMap[tx.id] || ''}
                            onChange={(e) =>
                              setPayoutUtrMap((prev) => ({ ...prev, [tx.id]: e.target.value }))
                            }
                            className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-[#121620] border border-white/10 text-xs font-mono-num text-white"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleTxAction(tx, 'approve')}
                              className="flex-1 min-h-[40px] rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                            >
                              Mark Paid
                            </button>
                            <button
                              type="button"
                              onClick={() => handleTxAction(tx, 'reject')}
                              className="min-h-[40px] px-4 rounded-lg bg-white/[0.06] hover:bg-red-500/20 text-slate-200 hover:text-red-300 text-xs font-semibold cursor-pointer"
                            >
                              Reject &amp; Refund
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              {/* Pending Referral Bonuses */}
              <section className="bg-[#121620] border border-white/[0.08] rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2">
                    <Gift className="w-5 h-5 text-[#FF5A1F]" />
                    Pending Referral Bonuses ({pendingReferrals.length})
                  </h2>
                </div>
                {pendingReferrals.length === 0 ? (
                  <p className="text-xs text-slate-400">No pending Refer &amp; Earn payouts.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {pendingReferrals.map((refItem) => (
                      <div
                        key={refItem.id}
                        className="p-4 rounded-xl bg-[#090B10] border border-white/[0.08] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate">
                            {refItem.userName}
                          </div>
                          <div className="text-xs font-mono-num text-slate-400">
                            Used Code: {refItem.code} · ₹{refItem.rewardAmount} Bonus
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCreditReferral(refItem)}
                          className="min-h-[40px] px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Credit ₹{refItem.rewardAmount}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="bg-[#121620] border border-white/[0.08] rounded-2xl p-5 space-y-4">
                <h2 className="font-display text-2xl font-bold text-white">
                  Player Wallets ({allUsers.length})
                </h2>
                <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#090B10] text-slate-400">
                      <tr>
                        <th className="py-3 px-4">Player &amp; Free Fire ID</th>
                        <th className="py-3 px-4 text-right">Deposit</th>
                        <th className="py-3 px-4 text-right">Winnings</th>
                        <th className="py-3 px-4 text-right">Matches</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06] bg-[#0E121B]">
                      {allUsers.map((u) => (
                        <tr key={u.uid}>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-white">
                              {u.ffIgn || u.displayName}{' '}
                              {u.userCode && (
                                <span className="font-mono-num text-xs text-[#FF8A5B]">
                                  · {u.userCode}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono-num">
                              {u.email} {u.ffUid ? `· FF UID ${u.ffUid}` : ''}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num text-white">
                            ₹{u.depositBalance.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num text-emerald-400">
                            ₹{u.winningBalance.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num text-slate-300">
                            {u.matchesPlayed}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => setAdjustTarget(u)}
                              className="min-h-[34px] px-3 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-white cursor-pointer"
                            >
                              Adjust
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {/* SECTION 3: STAFF & ROLE HIERARCHY (OWNER FULL CONTROL) */}
      {section === 'staff' && (
        <div className="space-y-6">
          {/* Role Hierarchy Reference */}
          <div className="bg-[#121620] border border-white/[0.08] rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-2xl font-bold text-white">
              Battlezone Role Hierarchy
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {(['owner', 'co_owner', 'manager', 'admin', 'user_admin'] as AdminRole[]).map(
                (r) => {
                  const info = ROLE_META[r];
                  return (
                    <div
                      key={r}
                      className={`p-3.5 rounded-xl border ${
                        r === staffRole
                          ? 'bg-[#FF5A1F]/10 border-[#FF5A1F]/40'
                          : 'bg-[#090B10] border-white/[0.08]'
                      }`}
                    >
                      <div className="text-xs font-mono-num text-[#FF8A5B]">
                        Tier 0{info.rank}
                      </div>
                      <div className="font-display text-xl font-bold text-white mt-0.5">
                        {info.label}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                        {info.summary}
                      </p>
                    </div>
                  );
                },
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Owner: Add Staff & Passcode Rotation */}
            {isOwner && (
              <div className="lg:col-span-5 space-y-6">
                <form
                  onSubmit={handleAddStaff}
                  className="bg-[#121620] border border-white/[0.08] rounded-2xl p-5 space-y-4"
                >
                  <div className="flex items-center gap-2">
                    <UserPlus className="w-5 h-5 text-[#FF5A1F]" />
                    <h2 className="font-display text-2xl font-bold text-white">
                      Add Admin / Staff Role
                    </h2>
                  </div>
                  <p className="text-xs text-slate-400">
                    Assign Co-Owner, Manager, Admin, or User Admin access by Google email or pick a registered player.
                  </p>

                  {assignableUsers.length > 0 && (
                    <div className="space-y-1.5">
                      <label htmlFor="pick-player" className="block text-xs font-medium text-slate-300">
                        Quick Pick Registered Player (Optional)
                      </label>
                      <select
                        id="pick-player"
                        value=""
                        onChange={(e) => {
                          if (e.target.value) setNewStaffEmail(e.target.value);
                        }}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs text-white"
                      >
                        <option value="">Select a signed-in player...</option>
                        {assignableUsers.map((u) => (
                          <option key={u.uid} value={u.email}>
                            {u.ffIgn || u.displayName} ({u.email})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label htmlFor="staff-email" className="block text-xs font-medium text-slate-300">
                      Google Email Address
                    </label>
                    <input
                      id="staff-email"
                      type="email"
                      required
                      value={newStaffEmail}
                      onChange={(e) => setNewStaffEmail(e.target.value)}
                      placeholder="teammate@gmail.com"
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="staff-role" className="block text-xs font-medium text-slate-300">
                      Assign Role
                    </label>
                    <select
                      id="staff-role"
                      value={newStaffRole}
                      onChange={(e) => setNewStaffRole(e.target.value as AssignableRole)}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
                    >
                      {ASSIGNABLE_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_META[r].label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="submit"
                    disabled={addingStaff}
                    className="w-full min-h-[44px] rounded-xl bg-[#FF5A1F] hover:bg-[#e84e17] text-white text-sm font-semibold cursor-pointer"
                  >
                    {addingStaff ? 'Assigning Role...' : 'Assign Role'}
                  </button>
                </form>
              </div>
            )}

            {/* Active Staff Directory */}
            <div
              className={`${
                isOwner ? 'lg:col-span-7' : 'lg:col-span-12'
              } bg-[#121620] border border-white/[0.08] rounded-2xl p-5 space-y-5`}
            >
              <h2 className="font-display text-2xl font-bold text-white">
                Active Staff ({staffList.length})
              </h2>

              {loadingStaff ? (
                <p className="text-xs text-slate-400">Loading staff roster...</p>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {staffList.map((member) => {
                    const isRootOwner = member.email.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL;
                    return (
                      <div
                        key={member.uid}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white flex items-center gap-2 truncate">
                            <span>{member.displayName}</span>
                            <span className="text-xs font-medium text-[#FF8A5B]">
                              · {ROLE_META[member.role].label}
                            </span>
                          </div>
                          <div className="text-xs text-slate-400 font-mono-num truncate">
                            {member.email}
                          </div>
                        </div>

                        {isOwner && !isRootOwner && (
                          <div className="flex items-center gap-2 shrink-0">
                            <select
                              aria-label={`Role for ${member.email}`}
                              value={member.role}
                              onChange={async (e) => {
                                await updateStaffRoleByOwner(
                                  member.uid,
                                  e.target.value as AssignableRole,
                                );
                                setNotice({
                                  ok: true,
                                  msg: `Updated ${member.email} to ${ROLE_META[e.target.value as AdminRole].label}.`,
                                });
                                await loadStaffAdminData();
                              }}
                              className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#090B10] border border-white/10 text-xs font-semibold text-white"
                            >
                              {ASSIGNABLE_ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {ROLE_META[r].label}
                                </option>
                              ))}
                            </select>

                            <button
                              type="button"
                              onClick={async () => {
                                await removeStaffByOwner(member.uid);
                                setNotice({ ok: true, msg: `Removed ${member.email} from Admin staff.` });
                                await loadStaffAdminData();
                              }}
                              className="min-h-[36px] px-3 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-300 text-xs font-semibold cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {inviteList.length > 0 && (
                <div className="pt-4 border-t border-white/[0.08] space-y-3">
                  <h3 className="text-xs font-semibold text-slate-300">
                    Pending Email Invitations ({inviteList.length})
                  </h3>
                  <div className="space-y-2">
                    {inviteList.map((inv) => (
                      <div
                        key={inv.id}
                        className="p-3 rounded-xl bg-[#090B10] border border-white/[0.06] flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <span className="font-mono-num text-white">{inv.email}</span>
                          <span className="text-[#FF8A5B] ml-2">
                            · {ROLE_META[inv.role].label} (Awaiting Sign-In)
                          </span>
                        </div>
                        {isOwner && (
                          <button
                            type="button"
                            onClick={async () => {
                              await removeInviteByOwner(inv.id);
                              await loadStaffAdminData();
                            }}
                            className="text-red-400 hover:text-red-300 font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3B: SUPPORT LIVE CHAT & ADMIN PANEL BUY REQUESTS */}
      {section === 'support' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#121620] border border-white/[0.08] rounded-2xl p-5">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">
                Help &amp; Support Live Desk
              </h2>
              <p className="text-xs text-slate-400">
                Reply to players in real-time Live Chat or manage Admin Panel purchase tickets.
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#090B10] border border-white/[0.08]">
              <button
                type="button"
                onClick={() => setSupportSubTab('chat')}
                className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  supportSubTab === 'chat'
                    ? 'bg-[#FF5A1F] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Live Chat ({chatThreads.length}
                {unreadChatCount > 0 ? ` · ${unreadChatCount} New` : ''})
              </button>
              <button
                type="button"
                onClick={() => setSupportSubTab('tickets')}
                className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  supportSubTab === 'tickets'
                    ? 'bg-[#FF5A1F] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Tickets &amp; Buy ({supportRequests.length})
              </button>
            </div>
          </div>

          {supportSubTab === 'chat' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Chat Thread List */}
              <div className="lg:col-span-4 bg-[#121620] border border-white/[0.08] rounded-2xl p-4 space-y-2.5 max-h-[540px] overflow-y-auto">
                <div className="text-xs font-semibold text-slate-300 px-1">
                  Player Conversations ({chatThreads.length})
                </div>
                {chatThreads.length === 0 ? (
                  <p className="text-xs text-slate-400 py-8 text-center">
                    No player live chat conversations yet.
                  </p>
                ) : (
                  chatThreads.map((t) => {
                    const selected = t.uid === selectedChatUid;
                    return (
                      <button
                        key={t.uid}
                        type="button"
                        onClick={() => setSelectedChatUid(t.uid)}
                        className={`w-full p-3.5 rounded-xl border text-left transition-colors cursor-pointer space-y-1 ${
                          selected
                            ? 'bg-[#171C29] border-[#FF5A1F]'
                            : 'bg-[#090B10] border-white/[0.08] hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-white truncate">
                            {t.userName}
                          </span>
                          <span
                            className={`text-[10px] font-bold uppercase shrink-0 ${
                              t.unreadByStaff
                                ? 'text-[#FF5A1F]'
                                : t.status === 'resolved'
                                  ? 'text-emerald-400'
                                  : 'text-slate-400'
                            }`}
                          >
                            {t.unreadByStaff ? 'New Reply' : t.status}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono-num text-slate-400 truncate">
                          {t.userCode ? `${t.userCode} · ` : ''}
                          {t.userEmail}
                        </div>
                        <div className="text-xs text-slate-300 truncate">{t.lastMessage}</div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Active Conversation */}
              <div className="lg:col-span-8 bg-[#121620] border border-white/[0.08] rounded-2xl overflow-hidden flex flex-col min-h-[460px] max-h-[540px]">
                {!activeChatThread ? (
                  <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
                    <MessageCircle className="w-8 h-8 text-slate-500" />
                    <p className="text-sm text-slate-400">
                      Select a player conversation on the left to reply in real time.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="px-5 py-3.5 border-b border-white/[0.08] bg-[#0E121B] flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {activeChatThread.userName}{' '}
                          {activeChatThread.userCode && (
                            <span className="font-mono-num text-xs text-[#FF8A5B]">
                              · {activeChatThread.userCode}
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-mono-num text-slate-400 truncate">
                          {activeChatThread.userEmail}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={async () => {
                          const nextStatus =
                            activeChatThread.status === 'open' ? 'resolved' : 'open';
                          await updateSupportChatStatus(activeChatThread.uid, nextStatus);
                          setNotice({
                            ok: true,
                            msg: `Live chat with ${activeChatThread.userName} marked ${nextStatus}.`,
                          });
                        }}
                        className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                          activeChatThread.status === 'resolved'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-white/[0.08] hover:bg-white/[0.15] text-white'
                        }`}
                      >
                        {activeChatThread.status === 'resolved'
                          ? 'Resolved (Reopen)'
                          : 'Mark Resolved'}
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-[#090B10]">
                      {selectedChatMsgs.map((msg) => {
                        const isStaffMsg = msg.senderRole === 'staff';
                        const timeLabel =
                          msg.createdAt && typeof msg.createdAt.toDate === 'function'
                            ? msg.createdAt.toDate().toLocaleTimeString('en-IN', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : 'Just now';
                        return (
                          <div
                            key={msg.id}
                            className={`flex flex-col ${isStaffMsg ? 'items-end' : 'items-start'}`}
                          >
                            <div className="text-[10px] text-slate-400 mb-1 px-1">
                              {msg.senderName} · {timeLabel}
                            </div>
                            <div
                              className={`max-w-[78%] px-3.5 py-2 rounded-2xl text-xs leading-relaxed break-words ${
                                isStaffMsg
                                  ? 'bg-[#FF5A1F] text-white rounded-br-sm'
                                  : 'bg-[#171D2B] border border-white/10 text-slate-100 rounded-bl-sm'
                              }`}
                            >
                              {msg.text}
                            </div>
                          </div>
                        );
                      })}
                      <div ref={adminChatEndRef} />
                    </div>

                    <form
                      onSubmit={handleSendStaffReply}
                      className="p-3.5 border-t border-white/[0.08] bg-[#0E121B] flex items-center gap-2"
                    >
                      <input
                        type="text"
                        maxLength={500}
                        value={staffReplyInput}
                        onChange={(e) => setStaffReplyInput(e.target.value)}
                        placeholder={`Reply to ${activeChatThread.userName}...`}
                        className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#121620] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#FF5A1F]"
                      />
                      <button
                        type="submit"
                        disabled={sendingReply || !staffReplyInput.trim()}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FF5A1F] hover:bg-[#e84e17] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{sendingReply ? 'Sending' : 'Send Reply'}</span>
                      </button>
                    </form>
                  </>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-[#121620] border border-white/[0.08] rounded-2xl p-5 space-y-4">
              {loadingSupport ? (
                <p className="text-xs text-slate-400">Loading support tickets...</p>
              ) : supportRequests.length === 0 ? (
                <p className="text-xs text-slate-400 py-6">
                  No support or Admin Panel requests yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {supportRequests.map((req) => (
                    <div
                      key={req.id}
                      className="p-4 rounded-xl bg-[#090B10] border border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold text-white">{req.userName}</span>
                          <span className="font-mono-num text-slate-400">{req.userEmail}</span>
                          {req.contactPhone && (
                            <span className="font-mono-num text-[#FF8A5B]">
                              · Phone: {req.contactPhone}
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-semibold text-emerald-400">
                          {req.topic === 'buy_admin_panel' && req.requestedRole !== 'none'
                            ? `Admin Panel Purchase Inquiry · Requested: ${ROLE_META[req.requestedRole].label}`
                            : req.topic.replace(/_/g, ' ').toUpperCase()}
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">{req.message}</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {isOwner &&
                          req.topic === 'buy_admin_panel' &&
                          req.requestedRole !== 'none' && (
                            <button
                              type="button"
                              onClick={() => {
                                setNewStaffEmail(req.userEmail);
                                setNewStaffRole(req.requestedRole as AssignableRole);
                                setSection('staff');
                              }}
                              className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#FF5A1F] hover:bg-[#e84e17] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                            >
                              Assign {ROLE_META[req.requestedRole].label}
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() => handleToggleSupportStatus(req)}
                          className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                            req.status === 'resolved'
                              ? 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                              : 'bg-white/[0.08] text-white hover:bg-white/[0.15]'
                          }`}
                        >
                          {req.status === 'resolved' ? 'Resolved (Reopen)' : 'Mark Resolved'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* SECTION 4: PAYMENT GATEWAY SETTINGS & QR IMAGE UPLOAD */}
      {section === 'settings' && canGateway && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveSettings}
            className="lg:col-span-7 bg-[#121620] border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <h2 className="font-display text-2xl font-bold text-white">
              UPI &amp; Paytm Merchant Gateway
            </h2>
            <p className="text-xs text-slate-400">
              Players scan or deep-link directly to these credentials when adding cash to Battlezone.
            </p>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <label htmlFor="gw-upi" className="block text-xs font-medium text-slate-300">
                  Merchant UPI ID (pa)
                </label>
                <input
                  id="gw-upi"
                  type="text"
                  required
                  value={merchantUpiId}
                  onChange={(e) => setMerchantUpiId(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono-num text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="gw-name" className="block text-xs font-medium text-slate-300">
                  Merchant Display Name (pn)
                </label>
                <input
                  id="gw-name"
                  type="text"
                  required
                  value={merchantName}
                  onChange={(e) => setMerchantName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="gw-paytm" className="block text-xs font-medium text-slate-300">
                  Paytm Merchant / Wallet Number
                </label>
                <input
                  id="gw-paytm"
                  type="text"
                  value={paytmNumber}
                  onChange={(e) => setPaytmNumber(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono-num text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="gw-mindep" className="block text-xs font-medium text-slate-300">
                    Min Deposit (₹)
                  </label>
                  <input
                    id="gw-mindep"
                    type="number"
                    min={10}
                    value={minDeposit}
                    onChange={(e) => setMinDeposit(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono-num text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="gw-minwd" className="block text-xs font-medium text-slate-300">
                    Min Withdrawal (₹)
                  </label>
                  <input
                    id="gw-minwd"
                    type="number"
                    min={10}
                    value={minWithdraw}
                    onChange={(e) => setMinWithdraw(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono-num text-white"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FF5A1F] hover:bg-[#e84e17] text-white text-sm font-semibold cursor-pointer"
            >
              {savingSettings ? 'Saving...' : 'Save Gateway Settings'}
            </button>
          </form>

          <section className="lg:col-span-5 bg-[#121620] border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2">
              <QrCode className="w-5 h-5 text-[#FF5A1F]" />
              <h2 className="font-display text-2xl font-bold text-white">
                Payment QR Image
              </h2>
            </div>
            <p className="text-xs text-slate-400">
              Upload your PhonePe, Google Pay, or Paytm QR code screenshot. Players see this QR inside Wallet &rarr; Add Cash.
            </p>

            <div className="p-5 rounded-xl bg-[#090B10] border border-white/[0.08] flex flex-col items-center gap-3 text-center">
              {qrImageUrl ? (
                <div className="bg-white p-2.5 rounded-2xl inline-flex items-center justify-center">
                  <img
                    src={qrImageUrl}
                    alt="Uploaded Merchant Payment QR"
                    referrerPolicy="no-referrer"
                    className="w-44 h-44 object-contain rounded-lg block"
                  />
                </div>
              ) : (
                <QrCodeCanvas
                  value={`upi://pay?pa=${encodeURIComponent(merchantUpiId)}&pn=${encodeURIComponent(
                    merchantName,
                  )}&cu=INR`}
                  size={164}
                />
              )}

              <div className="text-xs font-medium text-slate-300">
                {qrImageUrl
                  ? 'Custom Uploaded QR Active'
                  : 'Auto-Generated UPI QR (Default)'}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <label className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF5A1F] hover:bg-[#e84e17] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer">
                <Upload className="w-4 h-4 shrink-0" />
                <span>{uploadingQr ? 'Uploading QR...' : 'Upload QR Image'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/*"
                  disabled={uploadingQr}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.currentTarget.value = '';
                    void handleQrFileChange(file);
                  }}
                  className="sr-only"
                />
              </label>

              {qrImageUrl && (
                <button
                  type="button"
                  disabled={uploadingQr}
                  onClick={handleRemoveQrImage}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/[0.06] hover:bg-red-500/20 text-slate-200 hover:text-red-300 text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  Remove QR
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Wallet Adjustment Modal */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleAdjustWallet}
            className="w-full max-w-md bg-[#121620] border border-white/10 rounded-2xl p-6 space-y-4"
          >
            <h3 className="font-display text-2xl font-bold text-white">
              Adjust Wallet · {adjustTarget.displayName}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={adjustWalletType}
                onChange={(e) =>
                  setAdjustWalletType(e.target.value as 'depositBalance' | 'winningBalance')
                }
                className="min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs text-white"
              >
                <option value="depositBalance">Deposit Cash</option>
                <option value="winningBalance">Winning Cash</option>
              </select>
              <select
                value={adjustOp}
                onChange={(e) => setAdjustOp(e.target.value as 'credit' | 'debit')}
                className="min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs text-white"
              >
                <option value="credit">Credit (+)</option>
                <option value="debit">Debit (-)</option>
              </select>
            </div>
            <input
              type="number"
              min={1}
              required
              value={adjustAmount}
              onChange={(e) => setAdjustAmount(e.target.value)}
              placeholder="Amount (₹)"
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono-num text-white"
            />
            <input
              type="text"
              value={adjustNote}
              onChange={(e) => setAdjustNote(e.target.value)}
              placeholder="Reason / Note"
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="min-h-[40px] px-4 rounded-xl bg-white/[0.06] text-xs font-semibold text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl bg-[#FF5A1F] text-white text-xs font-semibold cursor-pointer"
              >
                Apply Balance Update
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
