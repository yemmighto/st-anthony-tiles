# ST ANTHONY BUILDERS EXIMPS COMPANY — Operations Runbook

**Purpose:** Day-to-day operational procedures for running the ERP.
**Audience:** Owner, operations lead, IT support.
**Last updated:** ___________________

---

## Table of contents

1. Daily operations
2. Weekly operations
3. Monthly operations
4. Backups & restore
5. User management
6. Common problems & fixes
7. Emergency procedures
8. Contact & escalation

---

## 1. Daily operations

### 1.1 Start-of-day (Branch Manager or Owner)

- [ ] Confirm the system is online: open the app URL in a browser
- [ ] Check the notification bell for overnight alerts
- [ ] Review the dashboard (`/dashboard`) — confirm figures look reasonable
- [ ] Notify staff of any known issues before they open POS

### 1.2 End-of-day (Cashier & Manager)

- [ ] Cashier closes shift: POS topbar → **Close shift** → count cash → submit
- [ ] Manager reviews and approves each closed shift (`/shifts`)
- [ ] Resolve any variance (investigate overages/shortages before approving)
- [ ] Storekeeper confirms any goods receipts were completed (not left in draft)
- [ ] Owner runs a backup (double-click `tiles-backup.command` on the Desktop)

---

## 2. Weekly operations

### 2.1 Week-end review (Owner)

- [ ] Open `/dashboard` and check:
  - Sales this week (compare to last week)
  - Gross profit — if negative, check product costs
  - Outstanding receivables — chase top debtors
  - Outstanding payables — plan payments
- [ ] Open `/reports/debtors` — export CSV, contact overdue customers
- [ ] Open `/reports/payables` — plan supplier payments
- [ ] Review shift variances for the week (`/shifts` → filter status=reviewed)
- [ ] Review audit log (`/admin/audit`) — look for unusual actions
- [ ] Verify backups exist: `~/Documents/tiles-backups/` has 7 files from last 7 days

### 2.2 Stock health check (Storekeeper)

- [ ] Open `/inventory?lowOnly=true` — see items at/below reorder level
- [ ] Create purchase orders or transfers for items needing restocking
- [ ] Confirm no negative on-hand quantities

---

## 3. Monthly operations

### 3.1 Month-end (Owner + Accountant)

- [ ] Open `/reports/profit-loss` — set date range to the month
- [ ] Verify:
  - Net sales matches expected
  - COGS looks reasonable
  - Opex (expenses) matches what was recorded
  - Operating profit (loss) is understood
- [ ] Open `/reports/expenses` — confirm all monthly expenses captured
- [ ] Open `/reports/inventory` — total stock valuation
- [ ] Export all reports as CSV and archive

### 3.2 Physical stock count (Storekeeper + Manager)

- [ ] Create a stock count per branch (`/stock-counts` → **+ New stock count**)
- [ ] Walk the shelves and enter counted quantities
- [ ] Submit for approval
- [ ] Manager approves — this posts the adjustments
- [ ] Investigate any variance over 2% of stock value

### 3.3 User audit (Owner)

- [ ] Review `/admin/users` — disable any accounts no longer needed
- [ ] Confirm every active user still works at the company
- [ ] Confirm no one has broader permissions than their role requires
- [ ] Review `/admin/roles` — confirm permission matrices are correct
---

## 4. Backups & restore

### 4.1 Backing up (daily — Owner or Manager)

**Double-click `tiles-backup.command` on the Desktop.**

You will see a Terminal window open and print:

```
✓ Backup saved successfully
  File: /Users/mac/Documents/tiles-backups/tiles_erp-2026-10-13_15-45-30.sql.gz
  Size: 132K
```

Backups land in `~/Documents/tiles-backups/` which iCloud Drive syncs automatically (if you have iCloud Drive enabled).

**Backup retention:**
- The script keeps the last **30 daily backups**
- Anything older is deleted automatically

**Recommended cadence:**
- **Minimum**: once per day (end of business)
- **Better**: also before any large operation (month-end stock count, price changes, migrations)

### 4.2 Verify backups exist

Open Finder → Documents → `tiles-backups` — you should see one file per day.

Or from the terminal:

```
ls -lh ~/Documents/tiles-backups/ | tail -10
```

### 4.3 Restore from backup

Use this if the database is corrupted, accidentally wiped, or you need to recover.

**Step 1** — Pick the backup you want to restore:

```
ls -1t ~/Documents/tiles-backups/ | head -5
```

**Step 2** — Make absolutely sure the app is stopped:

- Close all browsers with the app open
- Stop the dev server (Ctrl+C in the terminal running npm run dev)

**Step 3** — Restore:

```
BACKUP=~/Documents/tiles-backups/tiles_erp-2026-10-13_15-45-30.sql.gz
# Replace filename with the actual backup you want

dropdb tiles_erp
createdb tiles_erp
gunzip -c $BACKUP | psql tiles_erp
```

**Step 4** — Verify:

```
psql tiles_erp -c "SELECT COUNT(*) FROM users;"
psql tiles_erp -c "SELECT COUNT(*) FROM sales;"
```

Row counts should match what you remember from before the incident.

**Step 5** — Restart the app:

```
npm run dev
```

**Step 6** — Log in and verify a few things:
- Recent sales still show
- Stock levels look right
- Users can log in

### 4.4 Quarterly restore drill

Every 3 months, do a **test restore** to a scratch database (never touch the live DB):

```
# 1. Pick latest backup
BACKUP=$(ls -t ~/Documents/tiles-backups/*.sql.gz | head -1)
echo "Testing restore from: $BACKUP"

# 2. Create scratch DB
createdb tiles_erp_restore_test

# 3. Restore
gunzip -c $BACKUP | psql tiles_erp_restore_test

# 4. Compare key table counts
for t in businesses users sales product_variants inventory_balances stock_movements; do
  live=$(psql -tA tiles_erp -c "SELECT COUNT(*) FROM \"$t\";")
  restored=$(psql -tA tiles_erp_restore_test -c "SELECT COUNT(*) FROM \"$t\";")
  [ "$live" = "$restored" ] && echo "OK $t ($live)" || echo "MISMATCH $t: live=$live restored=$restored"
done

# 5. Clean up
dropdb tiles_erp_restore_test
```

If all rows show OK, the backup is verified.

---

## 5. User management

### 5.1 Adding a new user

1. Log in as Owner
2. Go to `/admin/users` → **+ New user**
3. Fill in name, email, initial password
4. Assign a role (Cashier, Branch Manager, Storekeeper, etc.)
5. Assign branch access — tick only the branches they work at
6. Save
7. Tell the user their email + initial password (they should change it on first login)

### 5.2 Changing a user role

1. `/admin/users` → find the user
2. Go to `/admin/roles` → the role they have → adjust permission checkboxes
3. Save — changes take effect immediately (no re-login needed)

### 5.3 Disabling a user (leaver)

1. `/admin/users` → find the user → click **Disable**
2. Confirm
3. The user is signed out immediately on their next request
4. Their transactions and audit history remain for compliance

### 5.4 Resetting a user password

**Self-service** (recommended):
1. User goes to `/forgot-password`
2. Enters their email
3. Follows the reset link

**Admin-initiated** (if email is not configured):
- Admin must PATCH `/api/users/<id>` with a new password (no UI yet for this)
---

## 6. Common problems & fixes

### 6.1 Cannot log in — Invalid credentials

- Verify email is exactly correct (case does not matter, spaces do)
- Verify Caps Lock is not on
- Check `/admin/users` — is the user status active?
- If password forgotten → user goes to `/forgot-password`

### 6.2 Too many login attempts

- The login rate limiter triggered (8 failed attempts per minute per IP)
- Wait the indicated number of seconds
- If this is happening in normal operation, check for a script or automation misbehaving

### 6.3 Insufficient stock on a sale

- Someone may have sold the item in another tab or branch
- Check `/inventory` for the actual on-hand
- If physical stock exists but system says 0:
  - Storekeeper creates a stock count → approves → fixes on-hand
- If system is correct → customer simply cannot buy what is not there

### 6.4 Receipt not printing

- Confirm the browser is set to a receipt-compatible printer
- Click **Print receipt** in the browser dialog and select the printer
- If it prints a black background → check that the printer dialog has Background graphics unchecked

### 6.5 Stock does not match physical count

Two options:
- **Small difference**: Manager records a stock adjustment (`/inventory` → **Manual adjustment**)
- **Systematic**: Storekeeper creates a stock count → counts all → submits → Manager approves

Both approaches require a reason and are audit-logged.

### 6.6 Transfer stuck in dispatched

The destination branch has not received it. Ask someone at the destination:
1. Open `/transfers` → click the transfer
2. Click **Receive**
3. Enter received quantities → submit

If the goods never arrived, the manager can:
- Click **Resolve discrepancy** → choose **Lost / shrinkage** → enter reason
- This writes the lost quantities off both sides with an audit trail

### 6.7 Wrong price charged

**Before sale is completed**: edit the line price in the POS cart.

**After sale is finalized**:
- Void is not supported for finalized sales
- Process a **customer return** for the incorrect line
- Then re-sell at the correct price
- Or issue a partial credit via a customer return with reason price correction

### 6.8 Error 500 in the browser

- Reload the page (Cmd+Shift+R for hard refresh)
- If it persists, check the dev server terminal for the stack trace
- Report the terminal output to whoever maintains the system

### 6.9 App will not start (npm run dev fails)

Common causes:
1. **Port 3000 already in use** → another process is running
2. **Database not running** → start Postgres with brew services start postgresql@16
3. **Migration pending** → run npx prisma migrate dev
4. **Dependencies missing** → run npm install

If it still fails, check the terminal output for the actual error line.

---

## 7. Emergency procedures

### 7.1 Database corruption or accidental deletion

1. **Stop the app immediately** (Ctrl+C in dev server, close all browsers)
2. Restore from the most recent verified backup — see section 4.3
3. Verify row counts
4. Restart the app
5. Log the incident: what happened, when, who noticed, what data was lost

### 7.2 Suspicious account activity

1. Log in as Owner
2. `/admin/audit` → filter by that user → review their recent actions
3. If confirmed malicious:
   - `/admin/users` → **Disable** the account
   - Change the affected passwords
   - Consider whether stock or prices need to be corrected
4. Document the incident

### 7.3 Disk full — MacBook running out of space

1. Check available space: df -h ~/
2. Delete old backups older than 30 days
3. Empty Downloads folder
4. Consider moving backups to iCloud-only (right-click folder → Remove Download)

### 7.4 Stolen or lost MacBook

1. **Immediately** change the owner password from any other device with internet access
2. If the app is deployed to a cloud host, log in and:
   - Disable all users except owner
   - Review the audit log for suspicious activity from the stolen device
3. If the database is only on the stolen laptop:
   - Recover from iCloud backups (if enabled)
   - Or from the most recent local backup if you copied it elsewhere

**Prevention**: Move the database to a cloud host (Supabase, Neon) to eliminate this risk.

---

## 8. Contact & escalation

| Role | Name | Phone | Email |
|---|---|---|---|
| Primary owner | | | |
| Operations lead | | | |
| IT support | | | |
| Backup contact | | | |

**Escalation path:**
1. Staff → Branch Manager
2. Branch Manager → Owner
3. Owner → IT support (for technical issues)

**Response targets:**
- Login issues: within 1 hour
- POS issues during business hours: within 30 minutes
- Report discrepancies: within 1 business day
- Backup failures: within 4 hours

---

## 9. Regular maintenance schedule

| Frequency | Task | Who |
|---|---|---|
| Daily | Backup | Owner |
| Daily | Shift review | Manager |
| Weekly | Debtor and payable review | Owner |
| Weekly | Low-stock check | Storekeeper |
| Monthly | P&L review | Owner + Accountant |
| Monthly | Physical stock count | Storekeeper + Manager |
| Monthly | User audit | Owner |
| Quarterly | Backup restore drill | IT |
| Quarterly | Permission review | Owner |
| Annually | Full system review and security update | IT |

---

**This runbook should be reviewed every 6 months and updated as the business grows.**