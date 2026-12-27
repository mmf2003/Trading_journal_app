Changelog
[1.0.0] - 2026-12-27
First frontend coursework release of Trading Journal.
Added

- React and TypeScript application with Redux Toolkit, async thunks and React Router.
- Complete local trade journal with validated input, calculated metrics, screenshots, search, filtering, sorting and pagination.
- Dashboard, equity curve, drawdown, performance charts and advanced analytics.
- Trading calendar and strategy playbook with performance comparison.
- Local preferences, CSV export, versioned JSON backup and safe merge/restore.
- Repeatable synthetic demo dataset: 40 trades and three example strategies.
- Vercel production deployment and SPA route rewrites.
  Quality
- Route-level code splitting, separate chart chunks and bundle-size checks.
- 42 automated test files and 525 passing tests at the final QA baseline.
- 91.97% line coverage at the final QA baseline.
- Production smoke test: navigation, demo import, analytics, persistence and duplicate prevention.
  Current limitations
- Browser-local persistence only in the published demo.
- Authentication, server storage and remote screenshot storage are planned for the backend release.
- Demo records are synthetic; the app does not execute trades or receive live market prices.
  Live demo
