# Healix — System Architecture & Technical Design Reference

This document provides a technical architectural reference for **Healix**, documenting its as-built implementation across the client, backend server, database security rules, and AI processing pipelines.

---

## 1. High-Level Architecture Diagram

```mermaid
graph TD
    Client[React 19 / Vite SPA] --> API[Express / server.ts]
    Client --> Firestore[(Firebase Firestore DB)]
    API --> Gemini[Google GenAI SDK @google/genai]
    Ext[PagerDuty, Prometheus, Datadog, CloudWatch] --> API
    API --> Slack[Slack / GitHub Actions]
```

---

## 2. Frontend Architecture
- **Framework & Build:** React 19 SPA powered by Vite (`vite.config.ts`), TypeScript, and Tailwind CSS v4 (`src/index.css`).
- **State & Context:** `AuthContext.tsx` handles Firebase authentication, tenant state (`tenantId`), and persona simulation. `ThemeContext.tsx` manages light/dark styling.
- **Modules & Navigation:** Modular components under `src/components/`, navigated via `AppShell.tsx` with `sessionStorage` state persistence (`healix_nav_state_v1`).

---

## 3. Data Layer & Seeding Pattern
- **Seed-Then-Persist (`firestoreSeed.ts`, `tenantBootstrapSeed.ts`):** On login, empty Firestore collections are seeded once with `INITIAL_*` arrays in atomic batches (`writeBatch`), using tenant-scoped document IDs (`scopedDocId`).
- **Security Rules (`firestore.rules`):** Global default-deny with 40 tenant-scoped collections. `audit_logs` and `decision_policy_changelog` are strictly **append-only** (`allow update, delete: if false;`).

---

## 4. RBAC & Multi-Tenancy
- **Tenants:** Multi-tenant scoping via `tenantId` across all records.
- **Roles:** `super_admin`, `tenant_admin`, `ops_engineer`, `approver`, `auditor`, `viewer`. Gated by both UI helper functions (`canAccessAuditModule`, `canToggleKillSwitch`) and database rules in `firestore.rules`.

---

## 5. AI & Webhook Integration Points
- **Gemini AI (`server.ts`):** Server-side `@google/genai` client powers `/api/ai/diagnostics`, `/api/ai/copilot`, `/api/ai/chat`, `/api/ai/generate-fix-pr`, and `/api/ai/generate-postmortem`.
- **Webhook Pipeline (`server.ts`, `liveWebhookAlerts.ts`):** Ingests alerts from PagerDuty, Prometheus, Datadog, CloudWatch, Zabbix, and vCenter via `POST /api/webhooks/alerts`.

---

## 6. Security Model & Known Gaps
- **Security:** Secrets (`GEMINI_API_KEY`, `GITHUB_TOKEN`, `HEALIX_WEBHOOK_SECRET`) reside in server env vars. Payloads are sanitized with `cleanFirestoreData()`.
- **Known Gaps:** Operational executions (runbooks, shadow mode) simulate traces rather than mutating live infrastructure; incoming webhook buffers in `server.ts` are in-memory; Super Admin global policy settings in `SettingsModule.tsx` update local UI state only.
