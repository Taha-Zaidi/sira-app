# SIRA SOC Console (Frontend)

React 18 + Vite 5 + Tailwind CSS v4 + React Router 7.

## Setup

```bash
npm install
cp .env.example .env      # VITE_API_URL=http://localhost:3000
npm run dev               # http://localhost:5173
npm run build             # production build in dist/
```

The old `recharts` and `framer-motion` dependencies are gone; charts are lightweight custom SVG.
Run a fresh `npm install` (delete the old `node_modules` and `package-lock.json` first).

## Structure

```
src/
  api/          client.js (fetch wrapper, auth header, 401 handling), endpoints.js
  components/
    ui/         reusable kit: Button, Badge, Field, Layout, Overlay, Menu,
                DataTable, Pagination, DateRange, Section, Severity, Feedback
    charts/     SeverityBarChart, RankList
    layout/     AppLayout, Sidebar, NotificationBell, ProfileDrawer, HelpCenter
    cases/      CaseFilters, CaseTable, CaseToolbar, CreateCaseDrawer, AlertDrawer
  constant/     roles.js (permissions), options.js (severities, statuses, colours)
  context/      Auth, Toast, Notification (SSE)
  hooks/        useApi, useQueryState (URL filters), useCaseList, useDebounce, ...
  pages/        Login, Dashboard, Cases, CaseDetail, IncidentManagement,
                ThreatIntel, Integrations, Reports, admin/*
  utils/        cn, format, sse
  index.css     design tokens (@theme) + component classes
```

## Design tokens

All colours live in `src/index.css` under `@theme static` and are used everywhere as Tailwind
classes (`bg-panel`, `text-sev-high`) or CSS variables (`var(--color-sev-high)`).
Change a colour once there and the whole app follows.

| Token | Value | Use |
|---|---|---|
| `base` / `panel` / `tile` | #15171c / #1c1f26 / #23272f | surfaces |
| `brand` | #3b8ef0 | actions, focus |
| `sev-critical` / `high` / `medium` / `low` | #e5484d / #f76b15 / #f5c451 / #3dd68c | severity |

Badges take any colour through `--tone` (see `components/ui/Badge.jsx`).

## Backend endpoints added for this UI

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/stats/dashboard?from&to&scope=mine\|all` | dashboard counts by severity, stage, breakdowns |
| GET | `/api/stats/monthly?type=alert\|investigation\|incident&months` | 12-month trend chart |
| GET | `/api/tickets/meta` | filter options |
| GET | `/api/tickets/export` | CSV export (filters apply) |
| PATCH | `/api/tickets/bulk/status` | bulk status change (leads) |
| PATCH | `/api/tickets/:id` | edit details, analysis, remediation |
| PATCH | `/api/tickets/:id/stage` | investigation ↔ incident |
| PATCH | `/api/auth/me` | update own name |

`GET /api/tickets` now also accepts `stage`, `category`, `source`, `status=active|closed`,
`from`, `to`, `q`, `assignedTo=me`, `unassigned=true`, `sort`.
`GET /api/alerts` accepts `severity`, `q`, `from`, `to`, `ticketed`.
