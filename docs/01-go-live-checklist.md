# ST ANTHONY BUILDERS EXIMPS COMPANY — Go-Live Checklist

**Purpose:** This checklist is run through by the owner and operations lead **before** the ERP becomes the authoritative business system. Do not skip items. Do not flip the switch until every box is ticked.

**Prepared by:** ___________________  
**Date:** ___________________  
**Business name:** ST ANTHONY BUILDERS EXIMPS COMPANY  
**Cutover date (agreed):** ___________________

---

## 1. Business & system configuration

- [ ] Business name matches what appears on receipts (`/admin/settings` → Business name)
- [ ] Currency is correct (`NGN`)
- [ ] Timezone is correct (`Africa/Lagos`)
- [ ] Business address configured — appears on receipts & statements
- [ ] Business phone & email configured
- [ ] Receipt footer message reviewed (returns policy, thank-you line)
- [ ] Invoice prefix set (default `INV`)
- [ ] Logo uploaded (optional but recommended)

## 2. Branches & locations

- [ ] Every physical shop, warehouse and transit location exists in `/admin/branches`
- [ ] Each has a unique 2–6 character code (e.g. `SHOP-A`, `WH-01`)
- [ ] Location types are correct (`branch` / `warehouse` / `transit`)
- [ ] Addresses entered for physical branches
- [ ] No locations are missing from the list

## 3. Users & permissions

- [ ] Every staff member who will use the system has their own account (no shared logins)
- [ ] Full name and email are correct on every account
- [ ] Each user has a role assigned (Owner, Manager, Cashier, Storekeeper, etc.)
- [ ] Each user has access only to the branches they work at
- [ ] No user has more permissions than their job requires
- [ ] Owner account is protected (strong password, unique)
- [ ] Owner knows how to disable a user (`/admin/users` → Disable)
- [ ] Test: log in as a Cashier and confirm they **cannot** create products, approve purchases or access admin pages
- [ ] Test: log in as a Branch Manager and confirm they see only their branch's data
- [ ] Read-only user (Accountant/Auditor) sees reports but cannot change transactions

## 4. Product catalogue

- [ ] All categories are created (Tiles, Sanitary Wares, Adhesives, Accessories, …)
- [ ] All brands are created
- [ ] Every product that will be sold exists
- [ ] Every product has at least one variant with a unique SKU
- [ ] Variant details (colour, size, design, unit) match what's physically on shelves
- [ ] Retail price set for every variant
- [ ] Wholesale price set (if the business sells wholesale)
- [ ] Minimum price set where applicable
- [ ] Purchase cost recorded (needed for profit reports)
- [ ] Reorder level set for variants you want low-stock alerts on
- [ ] No duplicate SKUs
- [ ] Discontinued products are marked `discontinued`, not deleted

## 5. Opening stock

- [ ] Physical stock count has been completed at every branch and warehouse
- [ ] Opening stock entered via `/inventory` → **+ Opening stock** per variant per location
- [ ] The on-hand quantities in the system match the physical count
- [ ] A senior person has countersigned the physical count
- [ ] Opening stock valuation reviewed (uses purchase cost)

## 6. Customers

- [ ] Regular customers imported or created
- [ ] Phone numbers recorded (needed for statements)
- [ ] Credit limits set for customers allowed to buy on credit
- [ ] Opening receivables entered (money customers already owed before cutover)

## 7. Suppliers

- [ ] Every supplier created
- [ ] Contact details recorded
- [ ] Payment terms recorded (Net 30, COD, etc.)
- [ ] Opening payables entered (money owed to suppliers before cutover)
- [ ] Any goods receipts from before the cutover already accounted for

## 8. Pricing & tax

- [ ] All selling prices reviewed for accuracy
- [ ] Minimum price rules set where required
- [ ] Default tax rate configured (or set to 0 if not applicable)
- [ ] Discount policy agreed (who can discount, by how much)
- [ ] Below-minimum sales require manager approval

## 9. Receipt & invoice numbering

- [ ] Test receipt printed from `/pos`
- [ ] Invoice number format matches business conventions
- [ ] Test receipt shows correct business name, address, phone
- [ ] Test receipt shows the configured footer message
- [ ] Return policy appears on the receipt

## 10. Cashier workflow

- [ ] Every cashier has an account with the `Cashier` role
- [ ] Cashier understands how to open a shift (`/pos` → **Open shift**)
- [ ] Cashier understands how to close a shift (count cash, submit for review)
- [ ] Manager understands how to review shift variances
- [ ] Test: full sale → receipt → shift close → variance review (end-to-end)

## 11. Purchasing workflow

- [ ] Storekeeper understands how to create a PO (`/purchases` → **+ New purchase order**)
- [ ] Manager knows how to approve a PO
- [ ] Storekeeper knows how to receive goods and record damaged quantities
- [ ] Landed cost (transport) is understood and used correctly
- [ ] Test: create PO → approve → receive → confirm (end-to-end)

## 12. Transfers

- [ ] Staff understand the transfer flow: create → approve → dispatch → receive
- [ ] Cashiers can create transfer requests for their own branch
- [ ] Managers know how to approve and resolve discrepancies
- [ ] Test: create Shop A → Shop B transfer with a discrepancy and resolve it

## 13. Returns

- [ ] Customer return flow tested (restock vs damaged vs write-off)
- [ ] Supplier return flow tested
- [ ] Cashiers/managers understand the difference between customer and supplier returns

## 14. Stock counts

- [ ] Staff understand the stock count workflow
- [ ] Test: create stock count → count lines → submit → approve → verify stock updated
- [ ] Stock count differences require approval before they affect stock

## 15. Reports & dashboards

- [ ] Owner can view dashboard KPIs (`/dashboard`)
- [ ] Owner can see today's, month-to-date sales
- [ ] Owner can see gross profit and operating profit
- [ ] Owner can drill into receivables (`/reports/debtors`)
- [ ] Owner can drill into payables (`/reports/payables`)
- [ ] Profit & Loss report reconciles with sample transactions
- [ ] Reports export to CSV (test one)
- [ ] Cost-data warning banner is understood (appears if sales exist without cost snapshots)

## 16. Notifications

- [ ] Notification bell appears in the topbar
- [ ] Low-stock alerts fire when a sale drops stock below reorder level
- [ ] Transfer dispatch notifies destination branch
- [ ] Shift variance notifies managers
- [ ] Owner knows how to mark notifications as read

## 17. Audit & compliance

- [ ] Owner can view the audit log (`/admin/audit`)
- [ ] Owner understands that sensitive actions are logged with user, timestamp and reason
- [ ] No one but Owner can view the audit log
- [ ] Password reset flow tested end-to-end

## 18. Security

- [ ] Every user's password is unique and reasonably strong
- [ ] No user writes their password down (policy)
- [ ] HTTPS is enforced in production (or the deployment URL is `https://`)
- [ ] `AUTH_SECRET` in `.env` is a long random string (32+ characters, not shared)
- [ ] Default demo account (`owner@example.com` / `owner123`) has been **renamed and password changed**
- [ ] Session cookies are httpOnly and secure

## 19. Backups

- [ ] Automated backup procedure is set up (see `docs/02-operations-runbook.md`)
- [ ] Backup has been run manually at least once
- [ ] A backup has been restored to a scratch database and verified
- [ ] Owner knows where backups are stored
- [ ] Backup retention is agreed (30 days recommended)

## 20. Acceptance tests

- [ ] Acceptance test suite has been run (`npm run test:acceptance`)
- [ ] All non-advisory tests pass (expect 17/18)
- [ ] The report file (`tests/acceptance-report.json`) is archived
- [ ] Any failing tests have been investigated and either fixed or accepted

## 21. Staff training

- [ ] Owner trained (dashboard, reports, user management, settings)
- [ ] Branch managers trained (approvals, transfers, stock counts, shift review)
- [ ] Cashiers trained (POS, shifts, returns, customer payments)
- [ ] Storekeepers trained (goods receipt, transfers, damage recording)
- [ ] Every user has logged in and completed a test transaction in their role
- [ ] Staff know who to contact if something breaks

## 22. Cutover plan

- [ ] Cutover date and time agreed
- [ ] All manual/existing-system transactions stopped before cutover
- [ ] Final physical stock count taken on cutover day
- [ ] Opening stock loaded from the final count
- [ ] Opening receivables and payables reconciled against the old system
- [ ] Old system put into read-only mode
- [ ] Switch date communicated to all staff
- [ ] Rollback plan documented (if cutover fails, revert to old system for 24h)

## 23. Post-launch (first 7 days)

- [ ] Daily: check for staff-reported issues
- [ ] Daily: review shift variances
- [ ] Daily: run backup and verify it exists
- [ ] Day 3: compare physical stock at one branch to system
- [ ] Day 7: reconcile first week of sales against old records
- [ ] Day 7: review audit log for anything unexpected
- [ ] Day 7: owner sign-off that system is authoritative

---

## Sign-off

| Role | Name | Signature | Date |
|---|---|---|---|
| Owner | | | |
| Operations lead | | | |
| Developer / IT | | | |

---

**This checklist is complete only when every box is ticked. If any item cannot be ticked, document the reason and get owner sign-off before go-live.**
