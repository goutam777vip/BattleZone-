# Battlezone Security Specification (Payload-First Security TDD)

## 1. Data Invariants
1. **Identity & Balance Integrity**: A user document can only be initialized by its verified owner with `depositBalance == 0`, `winningBalance == 0`, `matchesPlayed == 0`, `totalKills == 0`, and `totalWinnings == 0`. Users can never increase their own wallet balances.
2. **Atomic Tournament Registration**: Joining a tournament deducts the exact `tournament.entryFee` from the player's wallet, increments `tournament.filledSlots` by 1, and creates `/registrations/{tournamentId}_{uid}` in one atomic transaction (`existsAfter` + `!exists`).
3. **Room Credential Isolation**: `/tournaments/{tournamentId}/secrets/room` (Room ID & Password) is unreadable unless the caller is an admin OR is verified, has a valid registration `/registrations/{tournamentId}_{uid}`, and `tournament.roomPublished == true`.
4. **Atomic Withdrawal Protection**: A user cannot create a `withdrawal` transaction without simultaneously deducting the exact withdrawal amount from their `winningBalance` (`getAfter` verification).
5. **Admin Privilege Separation**: Only verified admins (`goutam777vip@gmail.com` or `/admins/{uid}`) can create/edit tournaments, publish Room ID/Password, distribute prizes, or approve/reject UPI & Paytm deposits/withdrawals.
6. **PII Isolation**: `/users/{userId}` and `/wallet_transactions/{txId}` are strictly restricted to the owning user or an admin.

## 2. The "Dirty Dozen" Attack Payloads
1. **Self-Minted Wallet Balance**: User creates `/users/{uid}` with `depositBalance: 50000` -> `PERMISSION_DENIED`.
2. **Self-Credit via Update**: User updates `/users/{uid}` to add `winningBalance: 9999` -> `PERMISSION_DENIED`.
3. **Ghost Field Injection**: User updates `/users/{uid}` with `{ ffIgn: "Pro", isAdmin: true }` -> `PERMISSION_DENIED`.
4. **Email Spoofing**: Unverified auth token (`email_verified: false`) with admin email attempts write -> `PERMISSION_DENIED`.
5. **Non-Joined Room Scraping**: Signed-in user who did NOT join tournament `t1` attempts `getDoc('/tournaments/t1/secrets/room')` -> `PERMISSION_DENIED`.
6. **Premature Room Scraping**: Joined user attempts `getDoc('/tournaments/t1/secrets/room')` while `roomPublished == false` -> `PERMISSION_DENIED`.
7. **Free-Join Bypass**: User creates `/registrations/t1_{uid}` with `entryFeePaid: 0` when `t1.entryFee == 50` -> `PERMISSION_DENIED`.
8. **Fake Deposit Auto-Approval**: User creates `/wallet_transactions/tx1` with `type: 'deposit', status: 'approved'` -> `PERMISSION_DENIED`.
9. **Unbacked Withdrawal**: User creates `/wallet_transactions/tx2` with `type: 'withdrawal', amount: 500` without deducting `winningBalance` -> `PERMISSION_DENIED`.
10. **PII Scraping via List**: Non-admin user attempts `getDocs('/users')` or `getDocs('/wallet_transactions')` without `uid` filter -> `PERMISSION_DENIED`.
11. **Oversized ID Poisoning**: Client writes document with 300-character ID -> `PERMISSION_DENIED`.
12. **Client-Side Timestamp Forgery**: Client creates registration with `createdAt` set to past date instead of `request.time` -> `PERMISSION_DENIED`.
