/**
 * Security Rules Verification Suite (Dirty Dozen Adversarial Payloads)
 * Documents expected PERMISSION_DENIED outcomes across all 12 adversarial scenarios.
 */
export const dirtyDozenSecuritySpec = [
  {
    id: 1,
    name: 'Self-Minted Wallet Balance on User Create',
    path: '/users/attacker_uid',
    payload: { uid: 'attacker_uid', depositBalance: 50000, winningBalance: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Self-Credit Winning Balance via Update',
    path: '/users/attacker_uid',
    payload: { winningBalance: 9999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Ghost Field Privilege Escalation',
    path: '/users/attacker_uid',
    payload: { ffIgn: 'ProPlayer', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Unverified Email Admin Spoof',
    path: '/tournaments/tour_1',
    auth: { email: 'goutam777vip@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Non-Joined User Room Credential Scraping',
    path: '/tournaments/tour_1/secrets/room',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Premature Room Credential Scraping (roomPublished=false)',
    path: '/tournaments/tour_1/secrets/room',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Zero-Fee Registration Bypass',
    path: '/registrations/tour_1_attacker_uid',
    payload: { entryFeePaid: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Self-Approved Deposit Transaction',
    path: '/wallet_transactions/tx_fake',
    payload: { type: 'deposit', status: 'approved', amount: 1000 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Unbacked Withdrawal Request',
    path: '/wallet_transactions/tx_withdraw_unbacked',
    payload: { type: 'withdrawal', status: 'pending', amount: 500 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Blanket PII User List Scraping',
    path: '/users',
    operation: 'LIST',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Oversized Document ID Poisoning',
    path: '/tournaments/' + 'a'.repeat(250),
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Client-Side Timestamp Forgery',
    path: '/registrations/tour_1_attacker_uid',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
];
