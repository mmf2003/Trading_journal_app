Trading Journal
A responsive trading journal and performance analytics application built with React, TypeScript, Vite and Redux Toolkit. It helps traders record completed trades, evaluate results, review trading decisions and maintain a personal strategy playbook.

Course project — Frontend release v1.0.0

Live demo · GitHub repository · [Changelog](CHANGELOG.md)

The hosted application runs in local mode. No account, API server or database installation is required to try it.
Demo in 30 seconds

1. Open the live demo.
2. Go to Settings → Data management → Demo data.
3. Click Preview demo data, review the counts and click Confirm import.
4. Open Dashboard, Trades, Analytics, Calendar and Strategies. Select demo-account-v1 · USD in analytics when necessary.
   The demo generates 40 synthetic trades and three example strategies with completed dates relative to the import date. Existing records and settings are preserved. Stable identifiers prevent duplicate imports.
   Demo metric Expected result
   Total trades 40
   Wins / losses / breakeven 20 / 16 / 4
   Net P&L +1,494.00 USD
   Win rate 50.00%
   Profit factor 2.07
   Expectancy +37.35 USD
   These are artificial test records, not historical market prices, live executions or investment recommendations.
   Features
   Module Capabilities
   Dashboard Net P&L, win rate, profit factor, expectancy, average R, planned risk/reward, equity curve, drawdown, daily/monthly P&L, trade distribution and long/short comparison
   Trade journal Create, view, edit and delete completed trades; search, filters, sorting, pagination and account/currency identification
   Trade form React Hook Form and Zod validation; long/short direction, entry/exit, lot and contract size, stop loss, take profit, commissions, swap, currency conversion, strategy, session, psychology and notes
   Screenshots Attach, preview and remove up to five PNG, JPEG or WebP images per trade; resize images and save them in IndexedDB in local mode
   Advanced analytics Group performance by strategy, setup, session, emotion and trading-plan compliance; filter by closing date and account/currency
   Trading calendar Monthly heatmap, daily P&L, weekly and weekday statistics
   Strategies Strategy catalog, playbook, entry/exit rules, checklists and performance comparison
   Settings Default account currency, initial balance, date format, notifications and compact table layout
   Data management CSV export, versioned JSON backup and non-destructive restore with a preview; local demo data generation
   Technology stack

- Frontend: React 19, TypeScript 6, Vite 8, React Router 7
- State: Redux Toolkit 2, React Redux, slices, async thunks, memoized selectors
- Forms: React Hook Form, Zod
- Charts: Recharts
- HTTP: Axios, a shared API client and normalized API errors
- Persistence: LocalStorage and IndexedDB
- UI: CSS, Lucide icons, React Toastify, date-fns
- Quality: Vitest, React Testing Library, jsdom, V8 coverage, ESLint and Prettier
- Hosting: Vercel, GitHub
  Getting started
  Requirements
- Node.js 24.x (recommended and used for verification)
- npm
- Git
  Installation
  git clone https://github.com/mmf2003/Trading_journal_app.git
  cd Trading_journal_app
  npm ci
  Create an environment file from the example:

# macOS / Linux / Git Bash

cp .env.example .env

# Windows PowerShell

Copy-Item .env.example .env
The default configuration works without an API server.
npm run dev
Open the URL shown by Vite, usually http://localhost:5173.
Environment variables
Variable Default Description
VITE_APP_NAME Trading Journal Application name
VITE_APP_VERSION 1.0.0 Application version metadata
VITE_API_MODE local local or remote data adapter
VITE_API_URL http://localhost:3000/api Future backend base URL
VITE_API_TIMEOUT 10000 HTTP timeout in milliseconds
VITE_MOCK_DELAY 300 Simulated local request delay in milliseconds
Vite embeds VITE_* variables into the client bundle. Never put secrets, database credentials or private tokens into them. The local .env file is ignored by Git.
Project architecture
Domain-oriented, modular structure inspired by Feature-Sliced Design:
Trading_journal_app/
├── public/ # Static icons and assets
├── scripts/ # Production bundle audit
├── src/
│ ├── app/ # Store, layouts and route configuration
│ ├── entities/
│ │ ├── trade/ # Types, validation, calculations, API, screenshots
│ │ ├── strategy/ # Strategy schema, API and Redux model
│ │ └── analytics/ # Financial metrics and memoized selectors
│ ├── features/
│ │ ├── create-trade/ # Reusable trade form
│ │ ├── data-management/ # Export, backup, import and demo data
│ │ └── settings/ # Preferences and persistence
│ ├── pages/ # Route-level views
│ ├── shared/ # API, config, storage and reusable UI
│ ├── widgets/ # Header and sidebar
│ ├── test/ # Shared test setup
│ ├── App.tsx
│ └── main.tsx
├── .env.example
├── package.json
├── package-lock.json
├── vite.config.ts
├── vercel.json
├── CHANGELOG.md
└── README.md
Data flow

```mermaid
flowchart LR
    UI[React components] --> D[Redux dispatch]
    D --> T[Async thunks / slices]
    T --> A[Domain API adapters]
    A -->|local mode| S[LocalStorage / IndexedDB]
    A -->|future remote mode| H[Axios / HTTP API]
    T --> R[Redux store]
    R --> M[Memoized selectors]
    M --> UI
```

Business logic, pure calculations and validation are separated from presentation components. Route-level lazy loading and separate chart chunks reduce the initial JavaScript download.
Routes
Route Purpose
/ Redirect to Dashboard
/dashboard Performance overview
/trades Trading history
/trades/new Create a trade
/trades/:id Trade details
/trades/:id/edit Edit a trade
/analytics Advanced analytics
/calendar Trading calendar
/strategies Strategy playbook
/settings Preferences and data management
/login, /register Authentication placeholders for the backend release
Storage and future backend integration
The current frontend uses local adapters that return promises and support asynchronous Redux workflows without a server.

- Trade records, strategy records and preferences use versioned LocalStorage keys.
- Trade screenshots use IndexedDB in local mode; images are not uploaded to Vercel.
- Analytics are scoped by account and currency to avoid adding amounts expressed in different currencies.
- Backup imports validate schemas, recalculate trade metrics, preview additions and skip existing records. The backup format is versioned independently of the application version.
- Export a JSON backup regularly. Browser data is specific to the browser profile and origin. Clearing site data, changing devices or opening a different domain can make the journal appear empty.
  A shared Axios client and domain adapters provide a future remote mode. To enable it, a compatible server must implement the following HTTP contract:
  Resource Methods
  /trades GET, POST
  /trades/:id PATCH, DELETE
  /strategies GET, POST
  /strategies/:id PATCH, DELETE
  Successful list and mutation responses must match the corresponding Zod schemas in src/entities/trade/model/ and src/entities/strategy/model/. The backend must implement authentication, authorization, validation, persistence and appropriate CORS rules. Remote screenshot storage also needs a server-side design.

Scope of v1.0: no backend, user authentication, cloud synchronization, broker integrations or live market data. Login and registration are explicitly marked as placeholders. Backup/restore and demo imports are available in local mode only.
Financial calculations
The application processes completed trades rather than mark-to-market positions. Direction, contract size and the recorded conversion rate are used to calculate gross P&L in account currency. Net P&L accounts for commissions and signed swap. Risk/reward metrics use recorded initial stop and target levels. Win rate includes breakeven trades in the denominator; profit factor divides the sum of profitable trades’ net P&L by the absolute sum of losing trades’ net P&L. Undefined ratios are represented as unavailable when the denominator is zero. Equity and drawdown are based on closed-trade history, not live broker balances.
Available scripts
Command Description
npm run dev Local Vite development server
npm run build TypeScript check and production build
npm run preview Preview the production build locally
npm run lint ESLint checks
npm run format Format source files with Prettier
npm test Run the complete test suite
npm run test:watch Run Vitest in watch mode
npm run test:coverage Generate code coverage
npm run analyze:bundle Audit the built JavaScript and lazy routes (after build)
Testing and quality
Verification baseline from the final development stage:
Check Result
Test files 42 passed
Tests 525 passed
Statement coverage 89.91%
Branch coverage 87.76%
Function coverage 88.85%
Line coverage 91.97%
Initial JavaScript 464.67 kB (minified, before gzip)
Largest JavaScript chunk 456.13 kB (minified, before gzip)
To reproduce the checks:
npm test
npm run test:coverage
npm run lint
npm run build
npm run analyze:bundle
After coverage runs, open coverage/index.html for the detailed report. Coverage and build output are generated locally and are not committed.

The public deployment was checked in an isolated browser: direct navigation, demo import, dashboard metrics, analytics, calendar, strategy comparison, trade details, edit-form rendering, reload persistence and duplicate detection. This smoke test does not replace complete browser end-to-end or cross-device testing.
Deployment
The project is deployed on Vercel.

To deploy a fork:

1. Import the repository into Vercel using the Vite preset.
2. Keep the root directory at the project root. Build settings are defined in vercel.json: npm ci, npm run build, output dist.
3. Use Node.js 24.x and set VITE_API_MODE=local, VITE_APP_NAME=Trading Journal, VITE_APP_VERSION=1.0.0 for Production and Preview.
4. Deploy. The SPA rewrite in vercel.json enables direct navigation and refresh on nested React Router routes.
5. Verify the public URL, load the demo and refresh a nested route.
   With GitHub integration, pushing to the configured production branch triggers another deployment. Changing a Vite environment variable requires a new build/deployment.
   Roadmap

- Backend authentication and account management
- Persistent server database and authenticated API integration
- Cross-device synchronization and server-managed screenshot storage
- Additional import formats and broker integration
- More advanced analytics and automated end-to-end tests
  Author
  Developed by mmf2003 as a frontend course project.
