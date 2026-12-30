# Healix — Autonomous AIOps Decision Engine

Healix is a full-stack web application for hybrid and multi-cloud IT operations. Rather than functioning purely as a passive monitoring dashboard, Healix is structured around a closed-loop **decision engine pipeline** (**signals → correlation & reasoning → governed action**) that ingests alerts, correlates root causes across infrastructure layers, matches them against structured SOPs and runbooks, evaluates safety guardrails, and routes or executes guarded remediation with role-based approvals and audit trails.

**Who it is for:**
- **SRE & Operations Engineers** triaging multi-layer alert storms across public cloud (AWS/EKS/RDS) and on-premises/hybrid infrastructure (VMware vCenter, bare-metal, SAN, Zabbix).
- **Approvers & Engineering Leads** governing high-blast-radius remediations, decision policies, and AI model budgets/kill-switches.
- **Security & Compliance Auditors** inspecting immutable action logs and generating framework compliance reports (SOC 2 Type II, ISO 27001, HIPAA, FedRAMP High, DORA, PCI-DSS v4).
- **Platform & Tenant Administrators** managing multi-tenant workspaces, persona RBAC policies, and webhook/notification integrations.

---

## 1. Core Modules

Navigation is orchestrated by `src/components/AppShell.tsx` under two sidebar groups (**Core Operations** and **Governance & Admin**), with session navigation state persisted in `sessionStorage` (`healix_nav_state_v1`).

### Overview / Hybrid Operations Console
Unified operational command view showing cross-layer system health (`Application`, `Middleware`, `Cloud/Infra`, `Network`, `AI Workloads`), KPI cards, active incident queue, analytics charts, pilot activation checklist, and pilot value reporting.
- **Primary files:** `src/components/OverviewModule.tsx`, `src/components/overview/OverviewAnalyticsPanel.tsx`, `src/components/overview/PilotActivationBanner.tsx`, `src/components/overview/PilotValueReportModal.tsx`, `src/components/IncidentDetailView.tsx`, `src/lib/overviewData.ts`, `src/lib/pilotActivation.ts`

### Decision Engine
Standalone top-level module positioned directly under Overview. Implements four primary tabs: **Live Flow** (interactive signal-to-action routing graph with animated particle throughput and vendor/service icons), **Policies** (editable decision routing policies with immutable changelog), **Simulator** (replay existing incidents or run synthetic signal scenarios against current policies), and **Scorecard** (autonomy accuracy and routing metrics).
- **Primary files:** `src/components/DecisionEngineModule.tsx`, `src/components/decision_engine/LiveFlowTab.tsx`, `src/components/decision_engine/PoliciesTab.tsx`, `src/components/decision_engine/SimulatorTab.tsx`, `src/components/decision_engine/ScorecardTab.tsx`, `src/components/icons/PlatformBrandIcon.tsx`, `src/lib/decisionEngine.ts`

### Incidents & Correlation (incl. AI Router, Immune Gate & Telemetry)
Multi-layer incident correlation workbench that consolidates raw alerts into correlated incidents, explains causal chains, computes incident cost attribution, and surfaces sub-tabs for **Alert Storm & SLM Router**, **Known Patterns**, **SLA Matrix**, **Immune Gate** (pre-execution safety verification), **Live Telemetry & Traces**, and **Fix PR Generator** (creates live GitHub PRs or dry-run diffs).
- **Primary files:** `src/components/CorrelationModule.tsx`, `src/components/correlation/ImmuneGatePanel.tsx`, `src/components/correlation/FixPRGeneratorModal.tsx`, `src/components/AIIncidentIntelligenceModule.tsx`, `src/components/ai_router/*`, `src/components/ObservabilityModule.tsx`, `src/lib/correlationData.ts`, `src/lib/correlationExplain.ts`, `src/lib/immuneGateData.ts`, `src/lib/slmRouterData.ts`, `src/lib/observabilityData.ts`, `src/lib/costAttribution.ts`

### Skills & SOPs (Knowledge Base & Living SOP Drift)
Central repository for postmortems, verified engineering runbooks, structured Standard Operating Procedures (SOPs), uploadable SOP document parsing (via Gemini), reusable skill packages, and **Living SOP Drift Detection** that compares documented SOP steps against remediation execution logs to propose versioned updates.
- **Primary files:** `src/components/KnowledgeBaseModule.tsx`, `src/components/sop/SOPLibraryView.tsx`, `src/components/sop/LivingSOPDriftPanel.tsx`, `src/components/sop/DocumentProcessingWorkflow.tsx`, `src/components/sop/SOPDocumentUploadModal.tsx`, `src/components/sop/SOPDocumentViewerModal.tsx`, `src/components/sop/SkillUploadModal.tsx`, `src/lib/knowledgeData.ts`, `src/lib/sopAndSkillsData.ts`, `src/lib/sopDriftData.ts`, `src/lib/sopVersioning.ts`, `src/lib/postmortemData.ts`

### Shadow & Remediation
Autonomous and approval-gated remediation hub featuring a runbook library, **Shadow Mode** dry-run evaluations (comparing Healix's proposed fix against human resolution without touching production), a visual **Playbook Editor**, **Custom Autonomous Agents** registry & deployment wizard, and a multi-agent remediation simulation control center.
- **Primary files:** `src/components/RemediationModule.tsx`, `src/components/remediation/ShadowModePanel.tsx`, `src/components/remediation/PlaybookEditorPanel.tsx`, `src/components/remediation/CustomAgentsRegistryPanel.tsx`, `src/components/remediation/DeployCustomAgentWizardModal.tsx`, `src/components/simulation/*`, `src/lib/remediationData.ts`, `src/lib/shadowModeData.ts`, `src/lib/playbookEditorData.ts`, `src/lib/customAgentsData.ts`, `src/lib/agentSimulationData.ts`

### Integrations & Webhooks
Configures inbound live alert webhooks (supporting PagerDuty v3, Prometheus Alertmanager, Datadog, AWS CloudWatch/SNS, Zabbix, VMware vCenter, and generic JSON payloads) and outbound notification connectors/routing rules (Slack Block Kit delivery, PagerDuty, Teams, Jira, ServiceNow, webhooks). Also includes an AWS Account onboarding flow.
- **Primary files:** `src/components/IntegrationsModule.tsx`, `src/components/integrations/LiveWebhookOnboardingPanel.tsx`, `src/components/AWSAccountOnboardingModal.tsx`, `src/lib/integrationsData.ts`, `src/lib/liveWebhookAlerts.ts`

### Governance & Audit (AI Governance, Audit & Compliance, FinOps)
Consolidates three governance pillars behind top-level tabs (`guardrails`, `audit`, `finops`):
- **AI Governance & Guardrails:** Tracks LLM/SLM model quality scores, latency drift, spend caps, prompt-injection blocks, and per-model emergency kill-switches.
- **Audit & Compliance Ledger:** Append-only tenant audit log viewer with CSV export, evidence pack export, and compliance report generation.
- **FinOps & Token Economics:** Cloud + AI token spend analytics, waste reclamation recommendations, budget guardrails, and emergency capacity auto-reclaim leases.
- **Primary files:** `src/components/AIGovernanceModule.tsx`, `src/components/AuditComplianceModule.tsx`, `src/components/audit/EvidencePackModal.tsx`, `src/components/FinOpsModule.tsx`, `src/components/finops/AutoReclaimPanel.tsx`, `src/lib/aiGovernanceData.ts`, `src/lib/auditData.ts`, `src/lib/finopsData.ts`, `src/lib/finopsReclaimData.ts`, `src/lib/evidencePack.ts`, `src/lib/exportReport.ts`

### Additional Built-In Modules
- **On-Call & Escalation:** Shift schedules, rotation overrides, and escalation policies (`src/components/OnCallModule.tsx`, `src/lib/onCallData.ts`).
- **Status Page:** Live component health derived automatically from active Overview and Correlated incidents, 48-segment uptime history strips, SLA trend charts, and stakeholder update composer (`src/components/StatusPageModule.tsx`, `src/lib/statusPageData.ts`).
- **Onboarding & RBAC:** Persona configuration matrix (customizable module/action overrides per role), interactive platform tour, and onboarding checklists (`src/components/OnboardingModule.tsx`, `src/components/tour/PlatformTourOverlay.tsx`, `src/lib/onboardingData.ts`, `src/lib/platformTourData.ts`).
- **Multi-Tenant Admin (`super_admin` only):** Tenant provisioning, tenant switching, and cross-tenant user/role management (`src/components/MultiTenantModule.tsx`, `src/lib/multiTenantData.ts`).
- **Healix AI Copilot & Command Palette:** Floating/drawer Gemini-backed chat assistant scoped to active incidents and a global `Cmd/Ctrl+K` quick launcher (`src/components/chat/GeminiChatbotWidget.tsx`, `src/components/chat/GeminiChatModule.tsx`, `src/components/copilot/FloatingHealixCopilot.tsx`, `src/components/CommandPalette.tsx`).
- **Settings:** User profile preferences, light/dark theme syncing (persisted to `users/{uid}` in Firestore), and a Super Admin Global Policies tab (`src/components/SettingsModule.tsx`, `src/context/ThemeContext.tsx`).

---

## 2. Tech Stack

Pulled directly from `package.json`, `vite.config.ts`, `server.ts`, and project config files:

| Layer | Technology / Package | Notes |
| --- | --- | --- |
| **Frontend Framework** | `react` (`^19.0.1`), `react-dom` (`^19.0.1`), `typescript` (`~5.8.2`) | Modular functional components, lazy-loaded routes via `src/lib/lazyWithRetry.ts` |
| **Build & Bundler** | `vite` (`^6.2.3`), `@vitejs/plugin-react` (`^5.0.4`), `esbuild` (`^0.25.0`) | Client built with Vite; server bundled to `dist/server.cjs` with `esbuild` |
| **Styling & Motion** | `tailwindcss` (`^4.1.14`), `@tailwindcss/vite` (`^4.1.14`), `motion` (`^12.23.24`), `lucide-react` (`^0.546.0`) | Tailwind CSS v4 via `@import "tailwindcss";` in `src/index.css` |
| **Charts & 3D Visuals** | `recharts` (`^3.10.1`), `three` (`^0.185.1`) | Recharts for SLA/FinOps/telemetry analytics; Three.js for landing page visuals |
| **Backend Server** | `express` (`^4.21.2`), `tsx` (`^4.21.0`), `dotenv` (`^17.2.3`) | `server.ts` mounts Vite middleware in dev (`tsx server.ts`) and serves `dist/` + `/api/*` proxy/webhook/AI routes on port `3000` |
| **Database & Auth** | `firebase` (`^12.18.0`) | Firebase Auth (Google popup, Email/Password, Anonymous fallback) + Firestore (`firebase-applet-config.json`, `src/lib/firebase.ts`, `firestore.rules`) |
| **AI Integration** | `@google/genai` (`^2.4.0`) | Server-side Gemini client initialized in `server.ts` using `GEMINI_API_KEY` (models: `gemini-helium`, fallback `gemini-3.5-flash-lite`) |
| **Package Management** | `bun.lock` & `package-lock.json` present | Both lockfiles exist in the repo root; scripts run via Node/npm (`npm run dev` / `tsx`) or Bun |

### Role of `server.ts`
`server.ts` is the Express entry point that runs on port `3000` (or `process.env.PORT`):
- **AI Proxy Routes (server-side `GEMINI_API_KEY`):** `/api/ai/diagnostics`, `/api/ai/simulation-explain`, `/api/ai/parse-sop-document`, `/api/ai/copilot`, `/api/ai/chat`, `/api/ai/generate-fix-pr`, `/api/ai/immune-check`, `/api/ai/generate-postmortem`.
- **Live Webhook Ingestion:** `GET /api/webhooks/alerts`, `POST /api/webhooks/alerts` (normalizes PagerDuty, Prometheus, Datadog, CloudWatch, Zabbix, vCenter, and generic JSON payloads), and `POST /api/webhooks/alerts/:id/status`.
- **Outbound Integrations:** `POST /api/integrations/slack/notify` (validates `https://hooks.slack.com/services/...` URLs and posts Block Kit alerts) and `POST /api/integrations/github/create-pr` (opens real GitHub Pull Requests when `GITHUB_TOKEN` is configured, or returns a structured dry-run preview).
- **Frontend Serving:** Serves built assets from `dist/` when present (unless `SERVE_DEV_MIDDLEWARE=true`), or mounts `vite.middlewares` in dev mode.

---

## 3. Data Architecture

Healix uses a **one-time tenant-scoped seed-then-persist** pattern across its operational data libraries (`src/lib/*Data.ts`) backed by Firestore:

1. **Bootstrap Seeding (`src/lib/tenantBootstrapSeed.ts` & `src/lib/firestoreSeed.ts`):**
   - When an authenticated Firebase user (non-`demo-*` UID) with an operational/admin role signs in or switches tenants, `AppShell.tsx` invokes `ensureAllTenantDomainsSeeded(tenantId, role)`.
   - `ensureTenantDomainSeeded(tenantId, domain, seedFn)` checks a persistent Firestore sentinel document at `tenant_seed_state/{tenantId}` (map field `seededDomains.{domain}`) plus an in-flight promise deduplicator.
   - `seedTenantCollectionIfEmpty(...)` queries Firestore (`where('tenantId', '==', tenantId), limit(1)`) and only writes the domain's `INITIAL_*` or `DEFAULT_*` seed records (in atomic `writeBatch` chunks of up to 400 docs) if the collection has **0 documents** for that tenant.
   - Document IDs are deterministically tenant-scoped via `scopedDocId(tenantId, rawId)` (`{tenantId}__{rawId}`, capped at 128 chars to satisfy `firestore.rules`).

2. **Firestore as Ongoing Source of Truth:**
   - Once seeded, authenticated sessions read and subscribe directly to Firestore collections via bounded `onSnapshot` listeners (`where('tenantId', '==', tenantId), limit(...)`) and persist mutations with `setDoc` / `updateDoc` / `deleteDoc` after sanitizing payloads through `cleanFirestoreData(...)` in `src/lib/firebase.ts`.
   - `INITIAL_*` / `DEFAULT_*` exports serve strictly as one-time seed templates (or offline/unauthenticated preview fallbacks).

3. **Firestore Collections & Security Rules (`firestore.rules`):**
   - `firestore.rules` enforces a global default-deny (`match /{document=**} { allow read, write: if false; }`) with 40 explicitly defined collections (`users`, `tenants`, `role_permissions`, `incidents`, `system_health`, `kpis`, `observability_connectors`, `correlated_incidents`, `known_patterns`, `sla_matrix`, `runbooks`, `remediations`, `ai_governance_models`, `knowledge_articles`, `audit_logs`, `integration_connectors`, `integration_routing_rules`, `integration_outbound_logs`, `compliance_reports`, `finops_summaries`, `structured_sops`, `uploaded_sop_documents`, `skill_packages`, `autonomous_agents`, `on_call_schedules`, `status_updates`, `tenant_seed_state`, `decision_policies`, `decision_policy_changelog`, `decision_simulations`, `live_webhook_alerts`, `observability_metrics`, `ai_router_configs`, `remediation_playbooks`, `shadow_evaluations`, `immune_gate_checks`, `sop_drift_findings`, `postmortem_actions`, `pilot_activation`, `persona_configs`).
   - `audit_logs` and `decision_policy_changelog` are enforced as **append-only** at the database rule level (`allow update, delete: if false;`).
   - Tenant isolation is enforced in `firestore.rules` via `canReadTenantDoc` / `canWriteTenantDoc` comparing `data.tenantId` against `users/{request.auth.uid}.tenantId` (with `super_admin` granted cross-tenant access).

---

## 4. RBAC Model

Roles are defined in `src/lib/rbac.ts` (`ROLE_DEFINITIONS`) and dynamically overridable per persona via `persona_configs` (`src/lib/onboardingData.ts`). Enforcement exists in both UI permission helpers (`src/lib/*.ts`) and Firestore security rules (`firestore.rules`).

### Role Summary

| Role (`UserRole`) | Scope & Summary | Firestore Write Tier (`firestore.rules`) |
| --- | --- | --- |
| **`super_admin`** | Global system control across all tenants (`multi_tenant`), user/role management, delete permissions, high-risk approvals, AI kill-switches, audit & compliance. | `isSuperAdmin()` (full read/write/delete across tenants) |
| **`tenant_admin`** | Full admin within assigned `tenantId`: manages tenant users, SLA policies, runbooks, integrations, AI models/budgets, decision policies, FinOps, audit/compliance. Cannot manage other tenants (`multi_tenant` excluded). | `isTenantAdmin()` & `isAdminOrOps()` (scoped to own `tenantId`) |
| **`ops_engineer`** | Operational read/write on Observability, Correlation, Remediation (standard trigger/runbooks), Knowledge Base/SOPs, On-Call, Status Page. Read-only on Decision Engine, AI Governance, Integrations, Settings. No Audit or FinOps access by default. | `isAdminOrOps()` (create/update operational docs in own `tenantId`) |
| **`approver`** | Ops Engineer capabilities **plus** high-blast-radius remediation approval, Decision Engine policy editing, AI Governance kill-switch & budget configuration, and FinOps optimization. No Audit module access by default. | `isAdminOrOps()` |
| **`auditor`** | Read-only across operational/governance modules, with full access to Audit & Compliance Ledger, compliance report generation, and CSV/evidence exports. Cannot mutate operational resources or trigger seeding. | Read-only on operational collections; `create` allowed on `audit_logs` and `compliance_reports` |
| **`viewer`** | Executive read-only access to `overview`, `gemini_chat`, `knowledge_base`, `integrations`, `settings`, and `status_page`. Cannot mutate state or seed collections. | Read-only on operational collections |

### Code-Level Permission Helpers

| Function | File | Allowed Roles |
| --- | --- | --- |
| `checkModuleAccess(role, module)` / `canPerformAction(role, module, action)` | `src/lib/rbac.ts` | Driven by `ROLE_DEFINITIONS` + `persona_configs` overrides |
| `canAccessAuditModule` / `canGenerateComplianceReport` / `canExportAuditLogs` | `src/lib/auditData.ts` | `auditor`, `tenant_admin`, `super_admin` |
| `canAccessFinOpsModule` / `canOptimizeFinOpsResources` | `src/lib/rbac.ts` | Module access: `super_admin`, `tenant_admin`, `approver`, `auditor`; Write: `super_admin`, `tenant_admin`, `approver` |
| `canToggleKillSwitch` / `canConfigureAIBudget` | `src/lib/aiGovernanceData.ts` | `approver`, `tenant_admin`, `super_admin` |
| `canManageAIModels` | `src/lib/aiGovernanceData.ts` | `tenant_admin`, `super_admin` |
| `canEditDecisionPolicies` | `src/lib/decisionEngine.ts` | `approver`, `tenant_admin`, `super_admin` |
| `canModifyIncidentStatus` | `src/lib/correlationData.ts` | `ops_engineer`, `approver`, `tenant_admin`, `super_admin` |
| `canEditSlaPolicies` | `src/lib/correlationData.ts` | `tenant_admin`, `super_admin` |
| `canTriggerRemediation` / `canManageRunbooks` | `src/lib/remediationData.ts` | `ops_engineer`, `approver`, `tenant_admin`, `super_admin` |
| `canApproveHighRisk` | `src/lib/remediationData.ts` | `approver`, `tenant_admin`, `super_admin` |
| `canToggleAutoApprove` / `canDeleteRunbook` | `src/lib/remediationData.ts` | `tenant_admin`, `super_admin` |
| `canCreateEditKnowledge` | `src/lib/knowledgeData.ts` | `ops_engineer`, `approver`, `tenant_admin`, `super_admin` |
| `canDeleteKnowledge` | `src/lib/knowledgeData.ts` | `tenant_admin`, `super_admin` |
| `canConfigureObservability` | `src/lib/observabilityData.ts` | `ops_engineer`, `tenant_admin`, `super_admin` |
| `canPostStatusUpdate` | `src/lib/statusPageData.ts` | `ops_engineer`, `approver`, `tenant_admin`, `super_admin` |
| `canCurrentRoleSeedOperationalData` | `src/lib/firestoreSeed.ts` | `ops_engineer`, `approver`, `tenant_admin`, `super_admin` (plus verified bootstrap admin) |

---

## 5. Environment Variables & Secrets

Defined in `.env.example` and referenced in `server.ts` and `vite.config.ts`:

| Variable | Required? | What It Gates |
| --- | --- | --- |
| `GEMINI_API_KEY` | Required for live AI | Authenticates the server-side `@google/genai` client in `server.ts` for Copilot, chat, diagnostics, SOP parsing, Fix PR generation, Immune Gate analysis, and postmortem generation. Without it, AI routes return structured fallback responses or errors. |
| `APP_URL` | Optional | Public base URL where the application is hosted (used for link/callback references). |
| `HEALIX_WEBHOOK_SECRET` | Optional | Shared secret validated against the `X-Healix-Webhook-Secret` request header on incoming `POST /api/webhooks/alerts` requests in `server.ts`. If unset, webhook ingestion accepts unsigned requests. |
| `GITHUB_TOKEN` | Optional | Server-side GitHub Personal Access Token gating live Pull Request creation in `POST /api/integrations/github/create-pr`. Without it, Fix PR generation operates in dry-run preview mode. |
| `PORT` | Optional (default `3000`) | HTTP port bound by Express in `server.ts`. |
| `DISABLE_HMR` | Optional | Used in `vite.config.ts`; set to `"true"` to disable Vite HMR and file watching. |
| `SERVE_DEV_MIDDLEWARE` | Optional | In `server.ts`, set to `"true"` to force Vite dev middleware even when `dist/index.html` already exists. |

> **Firebase Configuration:** Client-side Firebase project configuration (API key, auth domain, project ID, and `firestoreDatabaseId`) is loaded from `firebase-applet-config.json` in `src/lib/firebase.ts`. No Firebase Admin SDK or service-account private keys are used.

---

## 6. Local Setup

### Prerequisites
- **Node.js 20+** (or **Bun**, given `bun.lock` is present in the repository)
- A configured Firebase project referenced in `firebase-applet-config.json` with Firestore and Authentication enabled (and `firestore.rules` deployed)
- A Gemini API key (`GEMINI_API_KEY`) for live AI endpoints

### Installation & Running Locally

1. **Install dependencies:**
   ```bash
   npm install
   # or: bun install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and populate at least `GEMINI_API_KEY` (plus `HEALIX_WEBHOOK_SECRET` and `GITHUB_TOKEN` if testing authenticated webhooks or live GitHub PRs):
   ```bash
   cp .env.example .env
   ```

3. **Start the development server (port 3000):**
   ```bash
   npm run dev
   ```
   This runs `tsx server.ts`, starting Express on `http://localhost:3000` with Vite middleware (or serving `dist/` if already built—run `npm run clean` or set `SERVE_DEV_MIDDLEWARE=true` if you want live Vite transforms after a prior build).

4. **Type-check & production build:**
   ```bash
   npm run lint    # Runs tsc --noEmit
   npm run build   # Builds client (vite build) and server bundle (dist/server.cjs)
   npm run start   # Runs node dist/server.cjs
   ```

---

## 7. Known Limitations & Honest Readiness Assessment

While core operational data domains now seed once and persist to Firestore per tenant, several areas remain **demo-seeded, simulated, or client-side** and should not be mistaken for production infrastructure automation:

1. **Simulated Remediation & Infrastructure Execution:**
   - Executing runbooks, shadow mode runs, multi-agent simulations (`src/lib/agentSimulationData.ts`, `src/components/simulation/*`), AWS account onboarding (`AWSAccountOnboardingModal.tsx`), and FinOps resource reclamation (`src/lib/finopsReclaimData.ts`) do **not** run real `kubectl`, SSH, AWS SDK, or VMware API commands against live clusters. They simulate execution traces and persist state transitions to Firestore.
   - The only real external outbound HTTP integrations implemented in `server.ts` are **Slack Incoming Webhooks** (`POST /api/integrations/slack/notify`), **GitHub Pull Request creation** (`POST /api/integrations/github/create-pr`), and **Gemini API calls** (`@google/genai`).

2. **Server-Side Webhook Buffer Is In-Memory:**
   - `server.ts` stores incoming webhook alerts in a process-level in-memory array (`liveWebhookAlertsStore`, capped at `MAX_LIVE_WEBHOOK_ALERTS`). Server restarts clear this server-side buffer. When a user views the Integrations panel while signed in, the client (`src/lib/liveWebhookAlerts.ts`) persists received alerts into Firestore (`live_webhook_alerts`), so persistence currently depends on an active authenticated client syncing or writing the alert.

3. **Settings Super Admin Global Policies Are Local UI State Only:**
   - In `src/components/SettingsModule.tsx`, user preferences and theme sync to Firestore (`users/{uid}`). However, the **Super Admin Global Policies** form (`adminConfig` — SSO provider/metadata URL, KMS key ARN, audit retention days, and the global emergency kill-switch toggle) only updates React component state and displays a toast; it is **not** persisted to Firestore or enforced by the backend.

4. **Dynamic Compliance Metrics:**
   - `buildDynamicComplianceReport` in `src/lib/auditData.ts` synthesizes summary counts, MTTR trends, and sample approvals using date-range multipliers and `Math.random()` rather than aggregating all live Firestore incidents/audit logs. (Note: Audit log creation via `createAuditLogEntry` uses real cryptographic SHA-256 Web Crypto hashing with `previousEntryHash` chaining).

5. **Synthetic Telemetry, Cost Formulas & Illustrative Charts:**
   - Observability time-series telemetry, SLA history charts on `StatusPageModule.tsx` (labeled `Sample` / `Illustrative`), and `src/lib/costAttribution.ts` (computed from fixed severity impact fractions and a `$145/hr` SRE rate against tenant FinOps summary data) are heuristic/illustrative rather than live Prometheus/CloudWatch metric queries.

6. **Quick Role Preview (`demo-*`) & Role Simulation Mode:**
   - `AuthContext.tsx` supports instant persona switching (`simulateRole`) and unauthenticated `demo-*` preview sessions for evaluation. In `demo-*` sessions, Firestore seeding is skipped and modules fall back to `INITIAL_*` arrays and `localStorage`. In authenticated sessions, simulated UI roles change UI gating, while Firestore security rules continue evaluating the real role stored on `users/{uid}`.
   - Read-only roles (`viewer`, `auditor`) cannot seed an empty tenant database on first login (`canCurrentRoleSeedOperationalData()` returns `false`); an Admin, Ops Engineer, or Approver must sign in once per tenant to trigger initial Firestore seeding.
