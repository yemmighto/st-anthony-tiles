# ST ANTHONY BUILDERS EXIMPS COMPANY — ERP

[![CI](https://github.com/yemmighto/st-anthony-tiles/actions/workflows/ci.yml/badge.svg)](https://github.com/yemmighto/st-anthony-tiles/actions/workflows/ci.yml)

Multi-branch inventory, POS, purchasing and business management system for a tiles and sanitary wares business.

## Features

- **Multi-branch inventory** — independent stock per shop/warehouse, append-only stock ledger
- **Retail POS** — manual product search, split payments, credit sales, receipt printing
- **Purchasing** — purchase orders, goods receipts, landed cost allocation, weighted-average costing
- **Inter-branch transfers** — dispatch, receive, discrepancy resolution, in-transit report
- **Customers & suppliers** — statements, credit limits, FIFO payment allocation, credit notes
- **Returns** — customer returns (restock/damage/write-off) and supplier returns
- **Sale reversal** — reverse a finalized sale with full audit trail
- **Stock counts & adjustments** — full approval workflow with audit trail
- **Cashier shifts** — open/close with expected-cash calculation and variance review
- **Expenses** — categorized, branch-aware, with approval
- **Reports** — sales, P&L, debtors, payables, inventory valuation, expenses, in-transit (CSV export)
- **Audit log** — every sensitive action traceable to a user and reason
- **Notifications** — low-stock, transfer events, shift variance, approval requests

## Tech stack

- **Next.js 15** (App Router, React 19, Server Components)
- **PostgreSQL** via Prisma ORM
- **TypeScript** throughout
- **CSS Modules** for styling
- **Gmail SMTP** for password reset emails
- **CI** — GitHub Actions runs type-check and build on every push

## Local development

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env — set DATABASE_URL, AUTH_SECRET, GMAIL_USER, GMAIL_APP_PASSWORD

# 3. Prepare database
npx prisma migrate dev
npm run prisma:seed

# 4. Run
npm run dev
```

Open http://localhost:3000

## First login

After `npm run prisma:seed`, log in with:

- Email: `owner@example.com`
- Password: `owner123`

**Change this password immediately on first login.**

## Documentation

- [Go-live checklist](docs/01-go-live-checklist.md)
- [Operations runbook](docs/02-operations-runbook.md)
- [Staff training guide](docs/03-staff-training-guide.md)

## Acceptance tests

```bash
npm run test:acceptance
```

Runs 18 spec-derived tests (17 automated + 1 manual backup drill).

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start development server |
| `npm run build` | Production build |
| `npm run start` | Run production build |
| `npm run type-check` | TypeScript check (no emit) |
| `npm run prisma:generate` | Regenerate Prisma client |
| `npm run prisma:migrate` | Run pending migrations |
| `npm run prisma:seed` | Seed default roles, permissions, demo data |
| `npm run db:studio` | Open Prisma Studio (visual DB browser) |
| `npm run test:acceptance` | Run acceptance tests against local server |

## License

Proprietary — all rights reserved.
