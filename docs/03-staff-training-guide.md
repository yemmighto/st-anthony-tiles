# ST ANTHONY BUILDERS EXIMPS COMPANY — Staff Training Guide

**Purpose:** Hands-on training manual for every role that uses the ERP.
**Audience:** All staff.
**Last updated:** ___________________

---

## Introduction

This is the software you will use every day to:
- Sell products (POS)
- Track stock across shops
- Record purchases from suppliers
- Move stock between branches
- Handle returns and damages
- See reports and money owed

**Golden rules:**
1. Never share your login with anyone
2. Always log out at the end of your shift
3. If something looks wrong, report it — do not try to hide it
4. Every action you take is logged. Be professional.
5. If in doubt, ask your manager before doing something unusual

---

## 1. Logging in

### 1.1 First login

1. Open the app URL in your browser (Chrome or Safari)
2. Enter the email your manager gave you
3. Enter the temporary password
4. You will land on the Dashboard
5. **Change your password immediately** — click your name in the top right → Forgot password, and follow the reset link

### 1.2 If you forget your password

1. On the login page, click **Forgot password?**
2. Enter your email
3. Check your email for the reset link
4. Click the link, set a new password, then log in

If you do not receive an email, ask your manager.

### 1.3 Logging out

Click **Sign out** in the top right of every page. Do this:
- When you leave your station
- At the end of your shift
- When using a shared computer

---

## 2. For Cashiers

### 2.1 Your daily routine

1. **Log in** with your email + password
2. **Open your shift** in POS (see 2.2)
3. Serve customers all day
4. **Close your shift** at the end of the day (see 2.5)

### 2.2 Opening your shift

1. Go to **Point of Sale** in the sidebar
2. In the top right, click **Open shift**
3. Confirm the branch is correct (your assigned shop)
4. Enter the **opening cash** in the drawer
5. Click **Open shift**

You will now see a badge in the topbar: **Shift SHF-000001**

### 2.3 Making a sale

1. In the search box, type the product name or SKU (e.g., ROYAL WHITE 60X60)
2. Matching products appear with price and available stock
3. Click the correct product to add it to the cart
4. Adjust quantity with the +/- buttons, or type a number
5. If you have permission, you can edit the unit price
6. Repeat for all items
7. Click **Complete sale**
8. In the payment modal:
   - Confirm the total
   - Choose payment method (Cash, Bank transfer, POS terminal)
   - Enter the amount received
   - For split payment, click **+ Add payment method**
   - For credit sale (unpaid balance), pick the customer from the dropdown
9. Click **Complete sale** to finalize
10. The receipt page opens — click **Print receipt** to print

### 2.4 Quick tips

- **Search is your friend**: typing 3 letters of a product name usually finds it
- **Last item of stock**: the app will not let you oversell
- **Wrong item in cart**: click the × to remove it
- **Customer wants a discount**: only managers can give discounts above the policy
- **Cash only sales**: no customer required — just complete

### 2.5 Closing your shift

1. At the end of your shift, click **Close shift** in the POS topbar
2. The system shows the **expected cash** (opening cash + all cash sales − approved cash expenses)
3. **Count the physical cash in your drawer**
4. Enter the actual count
5. Add a note if there is a difference
6. Click **Close shift**

If your count does not match the expected, the variance is recorded. Your manager will review it. **Do not adjust the number to hide differences** — be honest.

### 2.6 Receiving customer payments

If a customer pays off an old debt:
1. Go to **Customers**
2. Find the customer (search by name or phone)
3. Click their name
4. Click **Record payment**
5. Enter amount and method
6. Click **Record**

The payment is applied to the oldest invoice first.

### 2.7 Recording an expense

If you pay for something small from the shop (fuel, ice, packaging):
1. Go to **Expenses**
2. Click **+ Record expense**
3. Choose category, branch, amount, description
4. Choose payment method (usually Cash)
5. Submit for approval

Your manager will approve it. Only approved expenses count toward reports.
---

## 5. For the Owner

### 5.1 Daily dashboard check

Every morning (or evening), open the **Dashboard**:
- **Sales today** — did we sell what we usually sell?
- **Sales this month** — are we on track?
- **Gross profit** — is the margin healthy?
- **Operating profit** — is the business making money after expenses?
- **Customer receivables** — who owes us money?
- **Supplier payables** — who do we owe?

Click any KPI card to drill into the underlying transactions.

### 5.2 Weekly review

1. Open **Reports → Customer debtors** — export CSV, chase overdue
2. Open **Reports → Supplier payables** — plan payments
3. Open **Shifts** — review any variances from the past week
4. Open **Audit log** — scan for anything unusual
5. Check backups exist in ~/Documents/tiles-backups/

### 5.3 Monthly review

1. Open **Reports → Profit & loss** — set date range to the month
2. Export CSV and share with your accountant
3. Open **Reports → Inventory valuation** — check total stock value
4. Open **Reports → Expenses** — confirm all expenses captured
5. Open **Admin → Users** — disable any accounts no longer needed

### 5.4 Managing users

**Adding a new user**:
1. Go to **Admin → Users**
2. Click **+ New user**
3. Fill in name, email, initial password
4. Assign role and branch access
5. Save and give credentials to the user

**Disabling a user** (when someone leaves):
1. Go to **Admin → Users**
2. Find the user
3. Click **Disable**
4. Confirm

The user is signed out immediately on their next request. Their history is preserved for compliance.

### 5.5 Adjusting permissions

1. Go to **Admin → Roles**
2. Click the role you want to change (e.g., Cashier)
3. Tick or untick permission checkboxes
4. Save — changes take effect immediately for all users with that role

The **Owner** role permissions are locked (cannot be modified).

### 5.6 Business settings

1. Go to **Admin → Settings**
2. Update business name, address, phone, receipt footer message, etc.
3. Save — the changes show on new receipts and statements

**Note**: business name changes affect only new documents, not historical ones.

### 5.7 Backups

**Every evening**: double-click `tiles-backup.command` on your Desktop.

Wait for the green checkmark. Close the window.

**Once a month**: open Finder → Documents → tiles-backups and confirm at least 25 backups exist.

**Every 3 months**: do a test restore (see Operations Runbook section 4.4).

---

## 6. Common questions

### Q: I made a mistake in a sale. How do I fix it?
Finalized sales cannot be deleted. Process a **customer return** for the wrong items, then re-do the sale.

### Q: A customer wants a discount. Can I give one?
Only if your role includes the **discount.give** permission. Otherwise, ask your manager.

### Q: A customer wants to buy on credit. Can I allow it?
Only if your role includes **credit.sale**, and the customer exists with a credit limit. Select the customer in the payment modal.

### Q: The system says I have insufficient stock but I can see the item on the shelf.
Someone else may have sold the last item. Do a stock count or manual adjustment (with manager approval) to bring the system in line with reality.

### Q: How do I know if a transfer was received?
Go to **Transfers**, click the transfer. The stepper shows the current stage, and the timeline shows who dispatched and who received.

### Q: I cannot see a page I used to see.
Your permissions may have changed. Ask your manager or the owner to restore access.

### Q: I see a blank page or an error.
Reload the page (Cmd+Shift+R). If it persists, take a screenshot and report it to your manager.

### Q: Can I use the system on my phone?
The POS is designed for desktop/tablet. The dashboard and reports work on mobile browsers. Do not attempt POS sales on a phone.

---

## 7. Quick reference cards

### 7.1 Cashier cheat sheet

| Task | Where |
|---|---|
| Open shift | POS topbar → Open shift |
| Sell an item | POS → search → click → complete sale |
| Split payment | Payment modal → + Add payment method |
| Credit sale | Payment modal → pick customer |
| Print receipt | Receipt page → Print receipt |
| Close shift | POS topbar → Close shift |
| Record payment | Customers → click customer → Record payment |
| Record expense | Expenses → + Record expense |

### 7.2 Storekeeper cheat sheet

| Task | Where |
|---|---|
| Receive goods | Purchases → click PO → Receive goods |
| Confirm receipt | Receipt page → Confirm & post to stock |
| Create transfer | Transfers → + New transfer |
| Dispatch transfer | Transfer page → Dispatch |
| Stock count | Stock Counts → + New stock count |
| Record damage | Inventory → Record damage |
| Manual adjustment | Inventory → Manual adjustment |

### 7.3 Manager cheat sheet

| Task | Where |
|---|---|
| Approve transfer | Transfers → click transfer → Approve |
| Review shift | Shifts → click closed shift → Review |
| Approve expense | Expenses → filter Pending → Approve |
| Approve stock count | Stock Counts → submitted → Approve |
| Create return | Returns → + New return |
| Resolve discrepancy | Transfers → click transfer → Resolve discrepancy |

### 7.4 Owner cheat sheet

| Task | Where |
|---|---|
| See today sales | Dashboard |
| See month P&L | Reports → Profit & loss |
| See who owes us | Reports → Customer debtors |
| See who we owe | Reports → Supplier payables |
| Add a user | Admin → Users → + New user |
| Disable a user | Admin → Users → Disable |
| Change a role | Admin → Roles → click role |
| Change settings | Admin → Settings |
| See audit log | Admin → Audit Log |
| Backup | Desktop → tiles-backup.command |

---

## 8. Support and escalation

| Issue | Contact |
|---|---|
| Cannot log in | Branch Manager |
| POS not working | Branch Manager, then Owner |
| Suspected fraud / theft | Owner directly |
| System bug or error | Owner, who escalates to IT |
| Backup or restore issue | Owner, who escalates to IT |

**When reporting a problem, include:**
- Your email and role
- The exact page URL
- What you were doing when it happened
- Screenshot of the error
- Approximate time of the issue

---

## 9. Training sign-off

Each staff member should read this guide, complete a practice transaction in their role, and sign below.

| Staff name | Role | Date trained | Signature | Trainer |
|---|---|---|---|---|
| | | | | |
| | | | | |
| | | | | |
| | | | | |
| | | | | |
| | | | | |
| | | | | |
| | | | | |
| | | | | |
| | | | | |

---

## 10. Glossary

| Term | Meaning |
|---|---|
| **SKU** | Stock Keeping Unit — unique product code |
| **PO** | Purchase Order — order to a supplier |
| **GRN** | Goods Received Note — record of received goods |
| **Shift** | A cashier working session from open to close |
| **Variance** | The difference between expected and actual cash at shift close |
| **Transfer** | Moving stock from one branch to another |
| **Discrepancy** | When a transfer was dispatched but not received in full |
| **Receivable** | Money a customer owes the business |
| **Payable** | Money the business owes a supplier |
| **Landed cost** | Product cost plus transport and other acquisition costs |
| **WAC** | Weighted Average Cost — inventory costing method |
| **Draft** | Not yet submitted — can still be edited |
| **Approved** | Reviewed and confirmed — affects stock/money |
| **Audit log** | Record of who did what and when |

---

**End of guide. Print a copy for each staff member and keep it at their workstation.**