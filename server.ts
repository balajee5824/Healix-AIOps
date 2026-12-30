import express from "express";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore, doc, setDoc } from "firebase/firestore";
import firebaseConfig from "./firebase-applet-config.json";

dotenv.config();

const firebaseApp = !getApps().length ? initializeApp(firebaseConfig) : getApp();
const serverDb = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: "2mb" }));

// Gracefully handle malformed JSON request bodies
app.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err && (err.type === "entity.parse.failed" || err instanceof SyntaxError)) {
    return res.status(400).json({
      error: "Invalid JSON payload: request body could not be parsed.",
      code: "INVALID_JSON_PAYLOAD",
      details: "Ensure the request body is valid UTF-8 JSON with double-quoted keys and string values.",
    });
  }
  return next(err);
});

// Lazy-initialized Gemini API client
let genAIClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  if (!genAIClient && process.env.GEMINI_API_KEY) {
    try {
      genAIClient = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: {
          timeout: 10000,
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });
    } catch (err) {
      console.warn("Failed to initialize GoogleGenAI client:", err);
    }
  }
  return genAIClient;
}

const GEMINI_DEFAULT_MODEL = "gemini-helium";
const GEMINI_TEXT_MODELS = ["gemini-helium", "gemini-3.5-flash-lite"] as const;

async function createGeminiInteraction(
  ai: GoogleGenAI,
  params: {
    input: any;
    systemInstruction?: string;
    responseFormat?: any;
    timeoutMs?: number;
  }
): Promise<{ text: string; model: string } | null> {
  const timeoutMs = params.timeoutMs ?? 9000;
  let lastError: string | null = null;

  for (const model of GEMINI_TEXT_MODELS) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const callPromise = ai.interactions.create(
        {
          model,
          input: params.input,
          ...(params.systemInstruction ? { system_instruction: params.systemInstruction } : {}),
          generation_config: { thinking_level: "minimal" },
          ...(params.responseFormat ? { response_format: params.responseFormat } : {}),
          store: false,
        },
        { maxRetries: 0, timeout: timeoutMs }
      );
      const timeoutPromise = new Promise<null>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Timeout after ${timeoutMs}ms for ${model}`)), timeoutMs);
      });
      const interaction: any = await Promise.race([callPromise, timeoutPromise]);
      const text = interaction?.output_text?.trim();
      if (text) {
        return { text, model };
      }
    } catch (err: any) {
      lastError = `${model}: ${err?.message || err}`;
      // Immediately fail over to backup text model when primary hits 429 quota or 503 capacity
      continue;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  if (lastError) {
    console.warn("Gemini interaction fallback:", lastError);
  }
  return null;
}

// Resilient single-turn helper using Interactions API
async function callGemini(
  ai: GoogleGenAI,
  input: string,
  systemInstruction?: string
): Promise<{ text: string; model: string } | null> {
  return createGeminiInteraction(ai, { input, systemInstruction });
}

// Multi-turn chat invoker supporting conversation history and system instructions via Interactions API
async function callGeminiChat(
  ai: GoogleGenAI,
  turns: Array<{ role: "user" | "model"; text: string }>,
  systemInstruction?: string
): Promise<{ text: string; model: string } | null> {
  const inputSteps = turns.map((turn) => ({
    type: turn.role === "model" ? ("model_output" as const) : ("user_input" as const),
    content: [{ type: "text" as const, text: turn.text }],
  }));
  return createGeminiInteraction(ai, { input: inputSteps, systemInstruction });
}

// Health check endpoint
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    service: "healix-aiops-backend",
    version: "2.4.0",
    environment: process.env.NODE_ENV || "development",
    timestamp: new Date().toISOString(),
  });
});

// Helper to safely coerce untrusted request fields to trimmed strings
function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

// Server-side Gemini AIOps diagnostics endpoint
app.post("/api/ai/diagnostics", async (req, res) => {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const moduleKey = asString(body.module, "overview").trim() || "overview";
    const role = asString(body.role, "viewer").trim() || "viewer";
    const tenant = asString(body.tenant, "Apex Global Financial").trim() || "Apex Global Financial";
    const userQuery = asString(body.query, "Diagnose current cluster fleet health").trim() || "Diagnose current cluster fleet health";

    const ai = getGeminiClient();
    if (ai) {
      try {
        const prompt = `You are the Healix AIOps Autonomous Remediation Intelligence Engine.
Analyze the following telemetry inquiry for the enterprise tenant "${tenant}".
Module: ${moduleKey}
User Role: ${role}
Query: ${userQuery}

Provide a high-fidelity, concise 2-sentence AIOps diagnosis with:
1. Root cause or health state status
2. Autonomous remediation action executed or suggested safe blast-radius plan.
Maintain a crisp, professional SRE tone.`;

        const result = await callGemini(ai, prompt);
        if (result) {
          return res.json({
            analysis: result.text,
            status: "success",
            model: result.model,
          });
        }
      } catch (err: any) {
        console.error("Gemini API Error in diagnostics:", err);
      }
    }

    // High-fidelity fallback response if API key is not yet set
    const fallbackResponses: Record<string, string> = {
      overview: `Healix AIOps Diagnostic (${tenant}): Fleet availability at 99.98% across 48 EKS/GKE nodes. Autonomous remediation resolved 34 transient anomalies with 82% MTTR reduction.`,
      observability: `Telemetry Ingest Nominal: Ingesting 2.4M metrics/sec across Istio service mesh. Distributed trace latency percentiles (p95: 18ms, p99: 42ms) within defined SLO targets.`,
      correlation: `Correlation Engine: 87 raw Prometheus alerts clustered into 1 actionable topology incident. Zero cascading alert fatigue detected in current 15-minute window.`,
      remediation: `Autonomous Remediation Engine: Evaluated 14 self-healing playbooks. 2 low-risk automatic thread reconciliations completed; 1 high-risk Kafka partition balance routed to Approver.`,
      ai_governance: `AI Guardrail Verification: 100% of autonomous remediation outputs passed blast-radius simulation constraints. Zero compliance exceptions flagged by SOC2 evaluator.`,
    };

    res.json({
      analysis: fallbackResponses[moduleKey] || `AIOps telemetry analysis for ${moduleKey} completed. All cluster metrics nominal with active autonomous health monitors.`,
      status: "success",
      mode: "autonomous_heuristic",
    });
  } catch (err: any) {
    console.error("Diagnostics route error:", err);
    res.status(500).json({ error: "Failed to run diagnostics" });
  }
});

// Server-side Gemini AIOps Simulation Explanation endpoint
app.post("/api/ai/simulation-explain", async (req, res) => {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const question = asString(body.question, "What is the remediation agent doing?");
    const incidentId = asString(body.incidentId, "INC-042");
    const incidentTitle = asString(body.incidentTitle, "Payment API Latency");
    const activeRole = asString(body.activeRole, "remediation");
    const currentStepIndex = Number.isFinite(Number(body.currentStepIndex)) ? Number(body.currentStepIndex) : 0;
    const totalSteps = Number.isFinite(Number(body.totalSteps)) ? Number(body.totalSteps) : 13;
    const sopName = asString(body.sopName, "Payment API Database Recovery");
    const sopRisk = asString(body.sopRisk, "medium");
    const currentTelemetry = body.currentTelemetry && typeof body.currentTelemetry === "object" ? body.currentTelemetry : {};
    const latestSummary = asString(body.latestSummary, "Executing verified operational procedure");
    const latestDecision = asString(body.latestDecision, "Telemetry within nominal envelope");

    const ai = getGeminiClient();
    if (ai) {
      try {
        const prompt = `You are the Healix AIOps Multi-Agent Incident Response Copilot.
Explain the autonomous remediation simulation context to an SRE or enterprise executive.

Incident: ${incidentId} — ${incidentTitle}
Active Specialized Agent: ${activeRole} Agent
Current Progress: Step ${currentStepIndex + 1} of ${totalSteps}
Matched SOP: ${sopName} (Risk: ${sopRisk})
Current Telemetry: CPU ${currentTelemetry?.cpuPercent ?? 48}%, Latency ${currentTelemetry?.latencyMs ?? 420}ms, Error Rate ${currentTelemetry?.errorRatePercent ?? 0.3}%, Healthy Tasks: ${currentTelemetry?.healthyInstances ?? 6}/${currentTelemetry?.totalInstances ?? 6}
Latest Agent Summary: ${latestSummary}
Latest Agent Decision: ${latestDecision}

User Inquiry: "${question}"

Guidelines:
- Explain what the agent is observing, deciding, and executing step-by-step.
- DO NOT expose raw chain-of-thought. Provide a safe operational reasoning summary.
- If asked about rollback, explain that rollback is only triggered if verification invariants fail.
- Keep response under 3 concise paragraphs, professional SRE tone.`;

        const result = await callGemini(ai, prompt);
        if (result) {
          return res.json({
            explanation: result.text,
            status: "success",
            model: result.model,
          });
        }
      } catch (err: any) {
        console.error("Gemini Simulation Explain API Error:", err);
      }
    }

    // High-fidelity fallback explanation
    const qLower = question.toLowerCase();
    let explanation = `Healix agents have grouped 148 telemetry signals for ${incidentId}, isolated the database connection saturation root cause (94% confidence), and executed approved SOP "${sopName}".`;

    if (qLower.includes("what is the remediation agent doing") || qLower.includes("doing right now")) {
      explanation = `The **Remediation Agent** is in the **${activeRole.toUpperCase()}** phase. It is executing verified operational Skills (scaling ECS desired tasks 3 → 6 and recycling idle Aurora database connections). All actions are constrained by strict blast-radius guardrails.`;
    } else if (qLower.includes("rollback") || qLower.includes("why didn't")) {
      explanation = `Rollback procedures are strictly gated by verification failure. In this workflow, ECS task scaling and connection pool eviction promptly reduced p95 latency to 420ms and error rates to 0.3%. Because all 5 verification gates passed, triggering a destructive rollback was unnecessary and avoided production disruption.`;
    } else if (qLower.includes("did the remediation work") || qLower.includes("verified")) {
      explanation = `Yes! The **Verification Agent** independently confirmed recovery across 5 evaluation criteria: HTTP 5xx error rate dropped to 0.3% (< 0.5% target), p95 latency normalized to 420ms, all 6 container instances are reporting healthy, and automated synthetic checkout probes passed with HTTP 200 OK.`;
    } else if (qLower.includes("policy") || qLower.includes("governed")) {
      explanation = `The execution was verified by the **Policy Agent** under tenant rule #POL-AUTO-MED-24. Because "${sopName}" is pre-authorized with a historical 98.7% success rate over 13 executions, the autonomous engine proceeded without manual roadblocks. High-risk operations require dual sign-off.`;
    }

    res.json({
      explanation,
      status: "success",
      mode: "autonomous_heuristic",
    });
  } catch (err: any) {
    console.error("Simulation explain route error:", err);
    res.status(500).json({ error: "Failed to explain simulation" });
  }
});

// Server-side Gemini Document -> SOP Parsing & Extraction endpoint
app.post("/api/ai/parse-sop-document", async (req, res) => {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const fileName = asString(body.fileName, "Operations_SOP.txt");
    const fileType = asString(body.fileType, "txt");
    const textContent = asString(body.textContent, asString(body.rawText, ""));
    const role = asString(body.role, "ops_engineer");
    const tenant = asString(body.tenant, "Apex Global Financial");

    const ai = getGeminiClient();
    if (ai && textContent && textContent.length > 20) {
      try {
        const prompt = `You are the Healix AIOps SOP & Skill Ingestion Intelligence Engine.
Process the uploaded company SOP document named "${fileName}" (type: ${fileType}) for tenant "${tenant}".

Document Content:
${textContent.slice(0, 8000)}

Extract and generate a structured JSON standard operating procedure (SOP) with these exact keys:
{
  "title": "string (clear descriptive SOP title)",
  "purpose": "string (1-2 sentences on what this SOP achieves)",
  "cloudPlatform": "AWS" | "Kubernetes" | "GCP" | "Azure" | "Hybrid",
  "applicableMonitoringLayer": "Storage/Database" | "Application/Middleware" | "Infrastructure/Virtualization" | "Network" | "Cloud",
  "servicesInvolved": ["string", "string"],
  "triggerConditions": ["string", "string"],
  "preconditions": ["string", "string"],
  "requiredPermissions": ["string", "string"],
  "procedures": [
    {
      "stepNumber": 1,
      "title": "string",
      "action": "string",
      "commandSnippet": "string (CLI or API call)",
      "expectedOutput": "string",
      "decisionPoint": "string (optional)",
      "skillRequired": "string (associated skill name)",
      "risk": "low" | "medium" | "high"
    }
  ],
  "decisionPoints": ["string"],
  "skillsRequired": ["string (e.g. Check RDS Connections, Recover Application Connection Pool)"],
  "validationSteps": ["string", "string"],
  "rollbackProcedure": "string",
  "riskLevel": "low" | "medium" | "high",
  "approvalRequirements": "string (e.g. Dual-Operator Approval for Production)"
}
Return ONLY valid JSON.`;

      const result = await callGemini(ai, prompt);
      if (result && result.text) {
        try {
          const stripped = result.text.replace(/```(?:json)?\s*|\s*```/gi, "").trim();
          const startIdx = stripped.indexOf("{");
          const endIdx = stripped.lastIndexOf("}");
          const jsonText = startIdx !== -1 && endIdx > startIdx ? stripped.slice(startIdx, endIdx + 1) : stripped;
          const parsed = JSON.parse(jsonText);
          return res.json({
            extractedSOP: {
              ...parsed,
              version: "v1.0.0-draft",
              status: "draft",
              source: "uploaded_document",
              sourceDocumentName: fileName,
              approvalRequirements: parsed.approvalRequirements || "Requires Human Review and Dual Sign-off prior to Activation",
              author: `Healix Document Ingestion Engine (${role || 'ops_engineer'})`,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString()
            },
            status: "success",
            model: result.model
          });
        } catch (parseErr) {
          console.warn("Failed to parse Gemini JSON output, falling back to heuristic parser:", parseErr);
        }
      }
    } catch (err: any) {
      console.error("Gemini Document Parse Error:", err);
    }
  }

  // High-fidelity heuristic SOP generation based on fileName & keywords
  const fLower = (fileName || "").toLowerCase();
  const isRDS = fLower.includes("rds") || fLower.includes("aurora") || fLower.includes("database");
  const isK8s = fLower.includes("k8s") || fLower.includes("pod") || fLower.includes("oom") || fLower.includes("kubernetes");
  const isKafka = fLower.includes("kafka") || fLower.includes("lag") || fLower.includes("queue");

  const fallbackSOP = isRDS ? {
    title: "AWS RDS Connection Recovery SOP v1.0",
    purpose: "Rapid mitigation of Aurora PostgreSQL client connection starvation and pool exhaustion.",
    cloudPlatform: "AWS",
    applicableMonitoringLayer: "Storage/Database",
    servicesInvolved: ["AWS RDS Aurora", "AWS ECS Fargate", "CloudWatch", "Secrets Manager"],
    triggerConditions: ["Database connections > 88% limit", "Client wait acquisition latency > 450ms"],
    preconditions: ["Dual-AZ failover target available in us-east-1b", "Replica lag < 120ms"],
    requiredPermissions: ["rds:DescribeDBClusters", "ecs:UpdateService", "cloudwatch:GetMetricData"],
    procedures: [
      {
        stepNumber: 1,
        title: "Check RDS Connections",
        action: "Query CloudWatch DatabaseConnections and pg_stat_activity",
        commandSnippet: "aws rds describe-db-clusters --db-cluster-identifier prod-aurora-cluster-01",
        expectedOutput: "Current connections: 482 / 500 limit",
        skillRequired: "Check RDS Connections",
        risk: "low"
      },
      {
        stepNumber: 2,
        title: "Identify Connection Saturation",
        action: "Pinpoint client IPs and container tasks holding orphaned sockets",
        commandSnippet: "SELECT client_addr, count(*) FROM pg_stat_activity GROUP BY client_addr ORDER BY 2 DESC;",
        expectedOutput: "payment-api-worker tasks holding 340 idle connections",
        skillRequired: "Identify Connection Saturation",
        risk: "medium"
      },
      {
        stepNumber: 3,
        title: "Recover Application Connection Pool",
        action: "Trigger rolling restart of application connection pool with grace period",
        commandSnippet: "aws ecs update-service --cluster prod-core --service payment-api --force-new-deployment",
        expectedOutput: "New tasks established with fresh HikariCP connection pool",
        skillRequired: "Recover Application Connection Pool",
        risk: "medium"
      },
      {
        stepNumber: 4,
        title: "Validate RDS Health",
        action: "Verify connection count dropped below 160 and HTTP latency < 85ms",
        commandSnippet: "curl -I https://api.apexfinancial.internal/health/rds-pool",
        expectedOutput: "HTTP 200 OK, latency: 42ms, active connections: 118",
        skillRequired: "Validate RDS Health",
        risk: "low"
      }
    ],
    decisionPoints: [
      "If replica lag exceeds 500ms during restart, pause rolling deployment and alert SRE",
      "If pool recycling fails within 180s, escalate to vertical Aurora instance scaling"
    ],
    skillsRequired: [
      "Check RDS Connections",
      "Identify Connection Saturation",
      "Recover Application Connection Pool",
      "Validate RDS Health"
    ],
    validationSteps: [
      "RDS CPU utilization drops below 40%",
      "Active connections remain between 100-160 for 5 continuous minutes",
      "Payment synthetic test canary returns 100% success"
    ],
    rollbackProcedure: "Revert ECS service deployment to previous task definition revision and notify Database Reliability Engineer.",
    riskLevel: "medium",
    approvalRequirements: "Dual-Operator Approval for Production Execution (Approver or Super Admin)",
    status: "draft",
    version: "v1.0.0-draft",
    source: "uploaded_document",
    sourceDocumentName: fileName || "AWS_RDS_Incident_Recovery.pdf",
    author: "Healix Ingestion Pipeline",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  } : isK8s ? {
    title: "Kubernetes Workload OOMKilled Recovery SOP v1.0",
    purpose: "Automated mitigation of pod crash looping and cgroup memory saturation.",
    cloudPlatform: "Kubernetes",
    applicableMonitoringLayer: "Application/Middleware",
    servicesInvolved: ["Kubernetes EKS", "Istio Mesh", "Prometheus"],
    triggerConditions: ["Pod exit code 137 (OOMKilled)", "Memory usage > 99% of cgroup limit"],
    preconditions: ["Worker node pool has sufficient allocatable RAM capacity"],
    requiredPermissions: ["apps/v1:deployments/patch", "core/v1:pods/get"],
    procedures: [
      {
        stepNumber: 1,
        title: "Analyze Pod Termination Reason",
        action: "Inspect pod exit code and cgroup memory dump",
        commandSnippet: "kubectl get pod -l app=payment-service -o yaml",
        expectedOutput: "ExitCode: 137, Reason: OOMKilled",
        skillRequired: "Analyze Pod Termination Reason",
        risk: "low"
      },
      {
        stepNumber: 2,
        title: "Scale Workload Memory Limits",
        action: "Apply safety memory limit increment (+25%) within namespace quota",
        commandSnippet: "kubectl set resources deployment payment-service --limits=memory=3.5Gi",
        expectedOutput: "Resource limits updated",
        skillRequired: "Scale Workload Memory Limits",
        risk: "medium"
      },
      {
        stepNumber: 3,
        title: "Execute Canary Workload Rollout",
        action: "Perform staggered canary rollout with readiness probe gates",
        commandSnippet: "kubectl rollout restart deployment payment-service",
        expectedOutput: "Deployment rollout successful",
        skillRequired: "Execute Canary Workload Rollout",
        risk: "low"
      }
    ],
    decisionPoints: ["If node allocatable RAM < 15%, trigger node group scaling before pod restart"],
    skillsRequired: [
      "Analyze Pod Termination Reason",
      "Scale Workload Memory Limits",
      "Execute Canary Workload Rollout"
    ],
    validationSteps: ["All pods reach Running (1/1) state with 0 restarts for 10 minutes"],
    rollbackProcedure: "Rollback deployment via kubectl rollout undo deployment payment-service",
    riskLevel: "medium",
    approvalRequirements: "Ops Engineer can trigger; Auto-approval permitted in Staging",
    status: "draft",
    version: "v1.0.0-draft",
    source: "uploaded_document",
    sourceDocumentName: fileName || "Kubernetes_Pod_OOM_Recovery.docx",
    author: "Healix Ingestion Pipeline",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  } : {
    title: `SOP Draft for ${fileName || 'Operational Procedure'}`,
    purpose: "Operational procedure extracted from uploaded enterprise runbook documentation.",
    cloudPlatform: "AWS",
    applicableMonitoringLayer: "Application/Middleware",
    servicesInvolved: ["AWS Cloud Infrastructure", "Monitoring Agent"],
    triggerConditions: ["Service latency > SLO threshold", "Error rate elevation"],
    preconditions: ["Target services accessible", "Security credentials verified"],
    requiredPermissions: ["cloudwatch:GetMetricData", "autoscaling:DescribeAutoScalingGroups"],
    procedures: [
      {
        stepNumber: 1,
        title: "Execute Diagnostic Probe",
        action: "Collect current telemetry snapshot and assess breach severity",
        commandSnippet: "healix-agent probe --service default",
        expectedOutput: "Telemetry envelope analyzed",
        skillRequired: "Assess Service Telemetry",
        risk: "low"
      },
      {
        stepNumber: 2,
        title: "Apply Remediation Procedure",
        action: "Execute safe state reconciliation and capacity alignment",
        commandSnippet: "healix-agent reconcile --target default",
        expectedOutput: "Reconciliation acknowledged",
        skillRequired: "Reconcile Workload Capacity",
        risk: "medium"
      },
      {
        stepNumber: 3,
        title: "Verify SLO Restoration",
        action: "Confirm service error rate and latency normalize below baseline",
        commandSnippet: "healix-agent verify --service default",
        expectedOutput: "Verification PASSED (100%)",
        skillRequired: "Verify Service SLO",
        risk: "low"
      }
    ],
    decisionPoints: ["If verification fails within 120s, execute rollback"],
    skillsRequired: ["Assess Service Telemetry", "Reconcile Workload Capacity", "Verify Service SLO"],
    validationSteps: ["SLO error budget burn rate drops to zero", "Latency returns to nominal p95"],
    rollbackProcedure: "Revert configuration changes to prior revision in configuration management.",
    riskLevel: "medium",
    approvalRequirements: "Human Review Required prior to Promotion from Draft to Approved",
    status: "draft",
    version: "v1.0.0-draft",
    source: "uploaded_document",
    sourceDocumentName: fileName || "Uploaded_Document.txt",
    author: "Healix Ingestion Pipeline",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  res.json({
    extractedSOP: fallbackSOP,
    status: "success",
    mode: "heuristic_extraction"
  });
  } catch (err: any) {
    console.error("Parse SOP document route error:", err);
    res.status(500).json({ error: "Failed to parse SOP document" });
  }
});

// Server-side Intent-Driven & Context-Aware Healix Copilot endpoint
app.post("/api/ai/copilot", async (req, res) => {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const currentModule = asString(body.currentModule, "overview");
    const activeTenant = body.activeTenant && typeof body.activeTenant === "object" ? body.activeTenant : {};
    const currentIncidentId = asString(body.currentIncidentId, "INC-042");
    const currentIncidentTitle = asString(body.currentIncidentTitle, "Payments API Latency & RDS Connection Starvation");
    const userRole = asString(body.userRole, "ops_engineer");
    const activeSopTitle = asString(body.activeSopTitle, "AWS RDS Connection Recovery SOP");

    const queryClean = asString(body.query, "").trim();
    const qLower = queryClean.toLowerCase();

  // Determine user intent category
  let intent = "general";
  if (qLower.includes("aws") || qLower.includes("cloud") || qLower.includes("infrastructure")) {
    intent = "cloud_status";
  } else if (qLower.includes("payment") || qLower.includes("slow") || qLower.includes("latency") || qLower.includes("incident") || qLower.includes("inc-")) {
    intent = "incident_investigation";
  } else if (qLower.includes("sop") || qLower.includes("runbook") || qLower.includes("procedure")) {
    intent = "sop_recommendation";
  } else if (qLower.includes("skill") || qLower.includes("execute") || qLower.includes("tool")) {
    intent = "skills_inquiry";
  } else if (qLower.includes("fix") || qLower.includes("remediate") || qLower.includes("heal") || qLower.includes("solve")) {
    intent = "remediation_action";
  } else if (qLower.includes("after remediation") || qLower.includes("happen") || qLower.includes("verified")) {
    intent = "verification_summary";
  } else if (qLower.includes("save") || qLower.includes("cost") || qLower.includes("finops") || qLower.includes("spend")) {
    intent = "finops_efficiency";
  } else if (qLower.includes("rds") || qLower.includes("aurora") || qLower.includes("connection")) {
    intent = "database_inquiry";
  }

  const ai = getGeminiClient();
  if (ai) {
    try {
      const prompt = `You are the Healix AIOps Intent-Driven Copilot, the intelligent conversational assistant embedded in an enterprise autonomous SRE and self-healing platform.
Current Platform Context:
- Active Tenant: ${activeTenant?.name || 'Apex Global Financial'} (${activeTenant?.tier || 'Enterprise'})
- Current Screen/Module: ${currentModule || 'overview'}
- Current Active Incident: ${currentIncidentId || 'INC-042'} — ${currentIncidentTitle || 'Payments API Latency & RDS Connection Starvation'}
- User Role: ${userRole || 'ops_engineer'}
- Active SOP in Context: ${activeSopTitle || 'AWS RDS Connection Recovery SOP'}
- Detected User Intent: ${intent}

User Query: "${queryClean}"

Instructions:
1. Provide a direct, authoritative, intent-driven SRE answer grounding your facts in current Healix platform state.
2. If the user asks about an incident or says "we" or "this", reference ${currentIncidentId || 'INC-042'}.
3. If recommending remediation actions, specify the exact SOP and associated Skills.
4. Adhere strictly to RBAC: State whether the action can be executed directly or requires Dual-Operator Approval.
5. Provide a crisp operational activity stream (e.g. "✓ Investigated...", "→ Executing...").
6. Keep the response compact and scannable. Do not output raw internal chain-of-thought.`;

      const result = await callGemini(ai, prompt);
      if (result && result.text) {
        // Construct action and operational stream based on intent
        const isHighRisk = intent === "remediation_action" && (activeTenant?.tier === "Enterprise" || currentIncidentId === "INC-042");
        const requiresApproval = isHighRisk && userRole !== "super_admin" && userRole !== "approver";

        return res.json({
          intent,
          answer: result.text,
          finding: intent === "incident_investigation" || intent === "remediation_action"
            ? "RDS Aurora connection pool saturation detected (482/500 handles allocated) on prod-aurora-01."
            : undefined,
          recommendedSop: {
            title: "AWS RDS Connection Recovery SOP v1.2",
            id: "sop-aws-rds-001",
            risk: "medium"
          },
          skills: [
            "Check RDS Connections",
            "Identify Connection Saturation",
            "Recover Application Connection Pool",
            "Validate RDS Health"
          ],
          risk: "medium",
          actionStatus: requiresApproval ? "approval_required" : "ready_to_execute",
          agentActivity: [
            { status: "done", text: "Investigated application latency telemetry" },
            { status: "done", text: "Queried AWS telemetry and CloudWatch metrics" },
            { status: "done", text: "Identified RDS connection saturation on payment-api-worker" },
            { status: "done", text: "Selected AWS RDS Recovery SOP (v1.2)" },
            { status: "done", text: "Evaluated blast-radius policy #POL-AUTO-MED-24" },
            { status: "active", text: "Ready to execute Recover Application Connection Pool Skill" },
            { status: "pending", text: "Independent telemetry verification (5 criteria)" }
          ],
          model: result.model,
          status: "success"
        });
      }
    } catch (err: any) {
      console.error("Gemini Copilot Error:", err);
    }
  }

  // Fallback intent responses
  let answer = "";
  let finding = "";
  let actionStatus: "ready_to_execute" | "approval_required" | "info_only" = "info_only";
  let recommendedSop = {
    title: "AWS RDS Connection Recovery SOP v1.2",
    id: "sop-aws-rds-001",
    risk: "medium"
  };
  let skills = [
    "Check RDS Connections",
    "Identify Connection Saturation",
    "Recover Application Connection Pool",
    "Validate RDS Health"
  ];
  let agentActivity = [
    { status: "done", text: "Investigated application latency telemetry" },
    { status: "done", text: "Queried AWS telemetry and CloudWatch metrics" },
    { status: "done", text: "Identified RDS connection saturation on payment-api-worker" },
    { status: "done", text: "Selected AWS RDS Recovery SOP (v1.2)" },
    { status: "done", text: "Blast-radius guardrail check passed" },
    { status: "active", text: "Executing Recover Application Connection Pool Skill" },
    { status: "pending", text: "Independent telemetry verification" }
  ];

  if (intent === "cloud_status") {
    answer = `**AWS Infrastructure Status (${activeTenant?.name || 'Apex Global Financial'}):**\n\nOverall AWS fleet health is at **88%**. The primary anomaly is concentrated in \`us-east-1\` on the production RDS Aurora PostgreSQL cluster (\`prod-aurora-01\`), where client connection pool usage is currently at **96.4%** (482 of 500 connections).\n\nOther AWS services (ECS Fargate clusters, DynamoDB, ALB, and CloudWatch) are operating nominally with normal latency profiles.`;
    finding = "RDS connection saturation in us-east-1 (482/500 allocated handles).";
  } else if (intent === "incident_investigation") {
    answer = `**Investigation for ${currentIncidentId || 'INC-042'} — ${currentIncidentTitle || 'Payments API Latency'}:**\n\n• **Symptom:** Payment API p95 latency spiked from 38ms to 420ms, accompanied by an elevated 502/504 Bad Gateway error rate (3.4%).\n• **Root Cause Analysis:** Saturated database connection pool on Amazon Aurora cluster \`prod-aurora-01\`. Backend worker pods in namespace \`prod-banking\` encountered socket acquisition starvation, creating a client backlog queue.\n• **Recommended Resolution:** Execute **AWS RDS Connection Recovery SOP**, utilizing the \`Recover Application Connection Pool\` Skill to trigger zero-downtime rolling container connection drain.`;
    finding = "RDS connection saturation detected on prod-aurora-01.";
    actionStatus = "ready_to_execute";
  } else if (intent === "remediation_action") {
    const isHighRisk = userRole === "viewer" || userRole === "auditor";
    if (isHighRisk) {
      answer = `**Action Proposed:** Fix RDS connection exhaustion for ${currentIncidentId || 'INC-042'}.\n\n🔒 **Human Dual-Approval Required:** Your current role (\`${userRole}\`) does not hold write execution authorization. An Approver, Tenant Admin, or Super Admin must sign off on high-risk production actions.`;
      actionStatus = "approval_required";
    } else {
      answer = `**Finding:** RDS connection saturation detected on \`prod-aurora-01\`.\n\n**Recommended SOP:** \`AWS RDS Connection Recovery SOP v1.2\`\n**Skills:**\n• Check RDS Connections\n• Recover Application Connection Pool\n• Validate Application Health\n\n**Risk:** Medium (Zero-downtime rolling worker recycle)\n**Action:** Ready to execute autonomous remediation pipeline.`;
      actionStatus = "ready_to_execute";
    }
  } else if (intent === "sop_recommendation") {
    answer = `**Matched SOP:** **AWS RDS Connection Recovery SOP** (\`sop-aws-rds-001\`, v1.2.0)\n\n• **Applicable Layer:** Storage / Database + Application Middleware\n• **Cloud Platform:** AWS (RDS Aurora, ECS, CloudWatch)\n• **Approval Gate:** Pre-approved for autonomous execution under Policy #POL-AUTO-MED-24 with blast-radius limits capped at 15% worker pool capacity.\n• **Required Skills:** \`Check RDS Connections\`, \`Identify Connection Saturation\`, \`Recover Application Connection Pool\`, \`Validate RDS Health\`.`;
  } else if (intent === "skills_inquiry") {
    answer = `**Autonomous Skills Sequence for Active Incident:**\n\n1. **Check RDS Connections:** Queries CloudWatch metrics and \`pg_stat_activity\`.\n2. **Identify Connection Saturation:** Correlates client ENIs with Fargate tasks.\n3. **Recover Application Connection Pool:** Gracefully signals workers and drains idle sockets.\n4. **Validate RDS Health:** Probes database CPU, active handles (< 160), and runs synthetic API tests.`;
  } else if (intent === "verification_summary") {
    answer = `**Post-Remediation Verification Report:**\n\n✓ **Connection Pool:** Dropped from 482 → 118 connections (nominal threshold < 160)\n✓ **Latency:** Payment API p95 latency normalized from 420ms → 42ms\n✓ **Error Rate:** HTTP 5xx error rate dropped from 3.4% → 0.02%\n✓ **Synthetic Canaries:** 10 consecutive checkout transactions verified with HTTP 200 OK\n\nIncident ${currentIncidentId || 'INC-042'} recovery verified. MTTR reduced by 82% compared to manual SRE intervention.`;
    actionStatus = "info_only";
  } else if (intent === "finops_efficiency") {
    answer = `**FinOps & Cloud Efficiency Analysis (${activeTenant?.name || 'Apex Global Financial'}):**\n\n• **Current Cloud Run Rate:** $42,300 / mo\n• **Identified Monthly Savings:** **$7,450 / mo (17.6%)**\n• **Top Actionable Opportunities:**\n  1. Rightsize 8 over-provisioned Aurora replica instances in \`us-west-2\` ($3,200/mo)\n  2. Eliminate 14 idle EBS gp2 volumes detached from terminated Jenkins agents ($1,150/mo)\n  3. Convert 6 ECS worker tasks from On-Demand to Fargate Spot ($3,100/mo)`;
  } else if (intent === "database_inquiry") {
    answer = `**RDS Aurora Telemetry (Last 24 Hours):**\n\n• **Cluster:** \`prod-aurora-cluster-01\` (us-east-1)\n• **Active Connections Peak:** 482 / 500 (breached at 07:14 UTC)\n• **Replication Lag:** 42ms (nominal)\n• **Deadlocks:** 0 in last 24h\n• **Autonomous Interventions:** 1 connection pool shed executed, preserving database availability without failover.`;
  } else {
    answer = `I am monitoring tenant **${activeTenant?.name || 'Apex Global Financial'}** on module **${currentModule || 'overview'}**.\n\nCurrent active priority: **${currentIncidentId || 'INC-042'} — ${currentIncidentTitle || 'Payments API Latency'}** (RDS connection saturation in us-east-1).\n\nYou can ask me to explain the incident, recommend an approved SOP, show which Skills the agent would run, or trigger verified remediation.`;
  }

  res.json({
    intent,
    answer,
    finding: finding || undefined,
    recommendedSop,
    skills,
    risk: "medium",
    actionStatus,
    agentActivity,
    status: "success",
    mode: "autonomous_heuristic"
  });
  } catch (err: any) {
    console.error("Copilot route error:", err);
    res.status(500).json({ error: "Failed to process copilot request" });
  }
});

// Helper to generate contextual fallback responses for multi-turn chat if Gemini API is unreachable
function generateFallbackChatResponse(
  message: string,
  history: Array<{ role: string; text?: string; parts?: Array<{ text: string }> }> = [],
  context: any = {}
): string {
  const safeCtx = context && typeof context === "object" ? context : {};
  const q = message.toLowerCase();
  const isLanding = safeCtx.mode === "landing";
  const tenant = asString(safeCtx.tenant, "your workspace");
  const incidentId = typeof safeCtx.incidentId === "string" ? safeCtx.incidentId.trim() : "";
  const incidentTitle = typeof safeCtx.incidentTitle === "string" ? safeCtx.incidentTitle.trim() : "";

  if (isLanding) {
    if (q.includes("integrat") || q.includes("connect") || q.includes("tool")) {
      return `### Supported Integrations\n\nHealix connects directly with:\n- **Telemetry & Logs:** AWS CloudWatch, ADOT, Datadog, Prometheus, Grafana, Splunk, Dynatrace, New Relic\n- **Cloud Workloads:** Amazon EKS, Aurora / RDS, ECS, EC2, EBS\n- **Alerting & Ticketing:** Slack, Microsoft Teams, PagerDuty, Jira, ServiceNow, Webhooks\n\nYou can explore connector status inside the **Observability** and **Integrations** modules.`;
    }
    if (q.includes("rbac") || q.includes("role") || q.includes("approv") || q.includes("permission")) {
      return `### RBAC & Approval Controls\n\nHealix enforces **6 enterprise roles**:\n- **Super Admin** & **Tenant Admin**\n- **Ops Engineer** (remediation execution & SOP uploads)\n- **Approver** (production change sign-off gates)\n- **Auditor** & **Viewer** (read-only governance & reports)\n\nHigh-risk actions require explicit approval before execution.`;
    }
    if (q.includes("compli") || q.includes("soc") || q.includes("iso") || q.includes("hipaa") || q.includes("dora") || q.includes("audit")) {
      return `### Compliance & Audit Ledger\n\nHealix maintains an append-only audit trail and generates evidence reports across **4 compliance frameworks**:\n- **SOC 2**\n- **ISO 27001**\n- **HIPAA**\n- **DORA**\n\nEvery remediation execution, approval, and AI model kill-switch action is logged.`;
    }
    if (q.includes("sop") || q.includes("skill") || q.includes("runbook")) {
      return `### Skills & SOPs Hub\n\nUpload operational documents (PDF, Markdown, DOCX, YAML, JSON) to extract structured SOPs with preconditions, validation checks, rollback safeguards, and linked executable skill packages — all persisted and searchable inside the workspace.`;
    }
    return `### About Healix\n\nHealix brings **12 operational modules** into one cloud ops workspace: Overview, Observability, Incident Correlation, Remediation, Skills & SOPs Hub, AI Governance, Knowledge Base, Integrations, Audit & Compliance, FinOps, Multi-Tenant Admin, and Settings.\n\nClick **Launch Agent Demo** above to step through the live 8-stage autonomous workflow.`;
  }

  // Check recent context from previous turns
  const recentHistoryText = (Array.isArray(history) ? history : [])
    .slice(-4)
    .map((h) => {
      if (!h || typeof h !== "object") return "";
      if (typeof h.text === "string") return h.text;
      if (typeof h.parts?.[0]?.text === "string") return h.parts[0].text;
      return "";
    })
    .join(" ")
    .toLowerCase();
  const isContinuingIncidentContext = Boolean(incidentId) && (recentHistoryText.includes("rds") || recentHistoryText.includes("payment") || recentHistoryText.includes("inc-"));

  if (q.includes("model") || q.includes("who are you") || q.includes("what are you")) {
    return `I am **Healix Copilot**, your autonomous SRE assistant.\n\nI help analyze live telemetry, correlate incidents, extract structured SOPs, review blast-radius safeguards, and surface FinOps savings across your connected AWS and Kubernetes environments.`;
  }

  if (incidentId && (q.includes(incidentId.toLowerCase()) || q.includes("diagnose") || q.includes("root cause") || isContinuingIncidentContext)) {
    return `### Incident Context: ${incidentId}${incidentTitle ? ` — ${incidentTitle}` : ""}\n\n**Next Steps for Investigation:**\n1. Inspect correlated alerts and service dependencies in **Correlation**.\n2. Open the matching runbook inside **Skills & SOPs Hub** to confirm preconditions and rollback safeguards.\n3. Verify approval requirements based on risk level before executing remediation.`;
  }

  if (q.includes("remediat") || q.includes("fix") || q.includes("solve") || q.includes("heal")) {
    return `### Guarded Remediation Workflow\n\nFor **${tenant}**, remediation runs with explicit safety gates:\n1. **Pre-Flight Check:** Confirm scope, blast radius, and rollback snapshot.\n2. **Approval Gate:** High-risk production steps require Approver or Admin sign-off.\n3. **Post-Execution Validation:** Verify latency, error rate, and health checks return within SLO.\n4. **Audit Record:** Every action is recorded in the immutable audit ledger.`;
  }

  if (q.includes("rollback") || q.includes("undo") || q.includes("revert")) {
    return `### Rollback & Safeguard Engine\n\nEvery structured SOP defines explicit rollback criteria and verification checks. If post-remediation health checks fail within the validation window, execution halts and reverts the targeted change while notifying the responsible team.`;
  }

  if (q.includes("cost") || q.includes("finops") || q.includes("save") || q.includes("spend")) {
    return `### FinOps Optimization Summary (${tenant})\n\nUse the **FinOps** module to inspect idle EKS nodes, unattached gp3 volumes, uncached LLM prompt traffic, and cross-AZ NAT egress. You can also export a CSV or JSON report directly from the FinOps header.`;
  }

  if (q.includes("kubernetes") || q.includes("k8s") || q.includes("pod") || q.includes("oom")) {
    return `### Kubernetes / EKS Remediation\n\nFor OOMKilled or crash-looping workloads:\n- Inspect container memory limits vs p99 usage.\n- Apply rolling restart or memory request right-sizing using your approved EKS SOP.\n- Validate pod readiness and ALB target health before closing the incident.`;
  }

  if (q.includes("sop") || q.includes("runbook") || q.includes("skills")) {
    return `### Skills & SOPs Hub\n\nUpload SOP documents in the **Knowledge Base → Skills & SOPs Hub** tab to extract structured procedural steps, map reusable skills, preview formatted Markdown alongside raw source text, and persist approved runbooks to your workspace.`;
  }

  return `### Healix Copilot\n\nI am scoped to **${tenant}**${incidentId ? ` on \`${incidentId}\`` : " in **General platform Q&A** mode"}.\n\n**You can ask me to:**\n- Diagnose an active incident (select one from the Context menu above)\n- Review guarded remediation & rollback steps\n- Explain SOP extraction and skill packages\n- Inspect FinOps spend or AI Governance exports`;
}

// Multi-turn Healix Chatbot endpoint
app.post("/api/ai/chat", async (req, res) => {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const {
      message,
      history = [],
      context = {},
      systemInstruction,
    } = body;

    if (!message || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({ error: "Message is required" });
    }

    const startTime = Date.now();
    const trimmedMessage = message.trim().slice(0, 8000);
    const safeHistory = Array.isArray(history) ? history.slice(-20) : [];
    const safeContext = context && typeof context === "object" ? context : {};

    // Normalize history into Interactions API turns
    const turns: Array<{ role: "user" | "model"; text: string }> = [];

    for (const item of safeHistory) {
      if (!item || typeof item !== "object") continue;
      const role = item.role === "model" || item.role === "assistant" ? "model" : "user";
      const text = typeof item.text === "string" ? item.text : (typeof item.parts?.[0]?.text === "string" ? item.parts[0].text : "");
      if (text && text.trim()) {
        turns.push({
          role,
          text: text.trim().slice(0, 4000),
        });
      }
    }

    // Append latest user message
    turns.push({
      role: "user",
      text: trimmedMessage,
    });

    const isLandingMode = safeContext.mode === "landing";
    const tenantName = asString(safeContext.tenant, isLandingMode ? "Healix" : "Healix Workspace");
    const incidentId = typeof safeContext.incidentId === "string" ? safeContext.incidentId.trim() : "";
    const incidentTitle = typeof safeContext.incidentTitle === "string" ? safeContext.incidentTitle.trim() : "";
    const userRole = asString(safeContext.role, isLandingMode ? "Visitor" : "SRE / Ops Engineer");
    const currentModule = asString(safeContext.module, isLandingMode ? "Landing Page" : "Overview");

    const defaultSystemInstruction = isLandingMode
      ? `You are Healix Guide, a concise product specialist on the public Healix website.
Only describe real implemented Healix capabilities:
- 12 modules: Overview, Observability, Incident Correlation, Remediation, Skills & SOPs Hub, AI Governance, Knowledge Base, Integrations, Audit & Compliance, FinOps, Multi-Tenant Admin, Settings.
- 6 RBAC roles: Super Admin, Tenant Admin, Ops Engineer, Approver, Auditor, Viewer.
- 4 compliance frameworks: SOC 2, ISO 27001, HIPAA, DORA.
- Integrations: AWS CloudWatch, ADOT, Datadog, Prometheus, Grafana, Splunk, Dynatrace, New Relic, Aurora/RDS, EKS, Slack, Teams, PagerDuty, Jira, ServiceNow, Webhooks.
Do not invent fake customers, fake incident IDs, or internal model names. Format answers concisely in Markdown.`
      : `You are Healix Copilot, an autonomous Site Reliability Engineer (SRE) assistant.
You provide concise, accurate guidance on incident triage, AWS/EKS operations, SOP extraction, blast-radius safeguards, AI governance, and FinOps cost optimization.

Current Context:
- Active Tenant: "${tenantName}"
- Active Incident: ${incidentId ? `"${incidentId}"${incidentTitle ? ` — "${incidentTitle}"` : ""}` : "None (General platform Q&A)"}
- User Role: "${userRole}"
- Current Module: "${currentModule}"

Instructions:
1. Format answers clearly in concise Markdown.
2. Maintain multi-turn conversational memory across this thread.
3. When recommending remediation steps, note risk level and rollback safeguards.
4. Never mention internal model codenames.`;

    const ai = getGeminiClient();
    if (ai) {
      try {
        const result = await callGeminiChat(
          ai,
          turns,
          typeof systemInstruction === "string" && systemInstruction.trim()
            ? systemInstruction.trim().slice(0, 4000)
            : defaultSystemInstruction
        );

        if (result) {
          return res.json({
            reply: result.text,
            model: "healix-copilot",
            latencyMs: Date.now() - startTime,
            timestamp: new Date().toISOString(),
            status: "success",
          });
        }
      } catch (err: any) {
        console.error("Gemini Chat API Error:", err);
      }
    }

    // Resilient multi-turn fallback
    const reply = generateFallbackChatResponse(trimmedMessage, turns.slice(0, -1), safeContext);
    return res.json({
      reply,
      model: "healix-copilot",
      latencyMs: Date.now() - startTime,
      timestamp: new Date().toISOString(),
      status: "success",
      mode: "autonomous_heuristic",
    });
  } catch (err: any) {
    console.error("Chat route error:", err);
    return res.status(500).json({ error: "Failed to process chat message" });
  }
});

// Closed-Loop Incident-to-Fix-PR Generator endpoint
app.post("/api/ai/generate-fix-pr", async (req, res) => {
  const startTime = Date.now();
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const incidentId = asString(body.incidentId, "INC-042").trim() || "INC-042";
    const title = asString(body.title, "Production incident remediation").trim();
    const rootCause = asString(body.rootCause, "Resource saturation or pool exhaustion").trim();
    const targetEntity = asString(body.targetEntity, "eks-prod-us-east-1").trim();
    const layer = asString(body.layer, "Application/Middleware").trim();
    const tenant = asString(body.tenant, "Apex Global Financial").trim();

    const fallbackPr = {
      prTitle: `fix(${targetEntity.split(".")[0]}): harden capacity & health guards for ${incidentId}`,
      branchName: `healix/prevent-${incidentId.toLowerCase().replace(/[^a-z0-9-]/g, "-")}`,
      repository: "apex-infra/k8s-terraform-platform",
      targetFile: layer.toLowerCase().includes("network")
        ? "terraform/modules/edge-ingress/main.tf"
        : layer.toLowerCase().includes("ai")
        ? "helm/inference-gateway/values.yaml"
        : "helm/services/checkout-api/values.yaml",
      summary: `Prevents recurrence of "${title}" on ${targetEntity} by enforcing bounded pool ceilings, graceful circuit-breaking, and multi-AZ headroom thresholds derived from root cause: ${rootCause}.`,
      diffPatch: layer.toLowerCase().includes("network")
        ? `--- a/terraform/modules/edge-ingress/main.tf\n+++ b/terraform/modules/edge-ingress/main.tf\n@@ -42,8 +42,12 @@ resource "aws_lb_target_group" "api_ingress" {\n-  deregistration_delay = 300\n+  deregistration_delay = 30\n   health_check {\n-    interval            = 30\n-    unhealthy_threshold = 5\n+    interval            = 10\n+    unhealthy_threshold = 2\n+    healthy_threshold   = 2\n   }\n+  # Healix ${incidentId} guardrail: prevent stale socket buildup\n+  slow_start = 30\n }`
        : `--- a/helm/services/checkout-api/values.yaml\n+++ b/helm/services/checkout-api/values.yaml\n@@ -18,9 +18,15 @@ resources:\n   limits:\n-    memory: 1024Mi\n+    memory: 2048Mi\n+autoscaling:\n+  enabled: true\n+  minReplicas: 4\n+  maxReplicas: 16\n+  targetCPUUtilizationPercentage: 65\n dbPool:\n-  maxConnections: 120\n-  acquireTimeoutMs: 30000\n+  maxConnections: 80\n+  acquireTimeoutMs: 2500\n+  idleTimeoutMs: 15000\n+  circuitBreakerErrorThresholdPct: 25`,
      validationCommands: [
        "terraform fmt -check && terraform validate",
        "helm lint helm/services/checkout-api --strict",
        "kubectl apply --dry-run=server -f rendered-manifests.yaml",
      ],
      rollbackSteps: [
        "Revert PR commit via GitHub/ArgoCD Rollback hook within 30s if p99 latency > 220ms.",
        "Run `kubectl rollout undo deployment/checkout-api -n prod` to restore previous ReplicaSet.",
      ],
      estimatedRiskReduction: "94% lower recurrence probability",
    };

    const ai = getGeminiClient();
    if (ai) {
      try {
        const result = await createGeminiInteraction(ai, {
          input: `Generate a concise, realistic preventive infrastructure Pull Request diff for tenant "${tenant}".
Incident ID: ${incidentId}
Title: ${title}
Target Resource: ${targetEntity}
Layer: ${layer}
Root Cause: ${rootCause}

Return strict JSON matching the schema with a realistic unified git diff (diffPatch) using Kubernetes YAML, Helm values, or Terraform.`,
          systemInstruction:
            "You are a Principal SRE generating safe, production-ready preventive Terraform/Kubernetes PR patches from verified incident root causes.",
          timeoutMs: 7000,
          responseFormat: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                prTitle: { type: "string" },
                branchName: { type: "string" },
                repository: { type: "string" },
                targetFile: { type: "string" },
                summary: { type: "string" },
                diffPatch: { type: "string" },
                validationCommands: { type: "array", items: { type: "string" } },
                rollbackSteps: { type: "array", items: { type: "string" } },
                estimatedRiskReduction: { type: "string" },
              },
              required: [
                "prTitle",
                "branchName",
                "repository",
                "targetFile",
                "summary",
                "diffPatch",
                "validationCommands",
                "rollbackSteps",
                "estimatedRiskReduction",
              ],
            },
          },
        });
        if (result?.text) {
          const parsed = JSON.parse(result.text);
          return res.json({
            ...fallbackPr,
            ...parsed,
            source: "gemini",
            model: result.model,
            latencyMs: Date.now() - startTime,
          });
        }
      } catch (err: any) {
        console.warn("Gemini Fix-PR parse fallback:", err?.message || err);
      }
    }

    return res.json({
      ...fallbackPr,
      source: "deterministic_engine",
      latencyMs: Date.now() - startTime,
    });
  } catch (err: any) {
    console.error("generate-fix-pr error:", err);
    return res.status(500).json({ error: "Failed to generate preventive PR" });
  }
});

// Pre-Deploy Immune System PR / Deployment Gate Check endpoint
app.post("/api/ai/immune-check", async (req, res) => {
  const startTime = Date.now();
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const service = asString(body.service, "checkout-api").trim();
    const changeSummary = asString(body.changeSummary, "").trim();
    const targetCluster = asString(body.targetCluster, "eks-prod-us-east-1").trim();

    const lower = `${service} ${changeSummary}`.toLowerCase();
    const isHighRiskDb =
      lower.includes("pool") ||
      lower.includes("pgbouncer") ||
      lower.includes("max_client_conn") ||
      lower.includes("connection") ||
      lower.includes("idle_transaction") ||
      lower.includes("aurora") ||
      lower.includes("rds") ||
      lower.includes("migration") ||
      lower.includes("schema");
    const isNetworkOrTimeout =
      lower.includes("timeout") ||
      lower.includes("ingress") ||
      lower.includes("bgp") ||
      lower.includes("nginx") ||
      lower.includes("memory") ||
      lower.includes("oom");

    const fallbackResult = {
      verdict: isHighRiskDb ? "BLOCKED" : isNetworkOrTimeout ? "CANARY_REQUIRED" : "PASS",
      confidencePercent: isHighRiskDb ? 96 : isNetworkOrTimeout ? 89 : 94,
      matchedIncidentId: isHighRiskDb ? "INC-042" : isNetworkOrTimeout ? "INC-039" : null,
      matchedPatternName: isHighRiskDb
        ? "Aurora / PgBouncer Connection Pool Saturation"
        : isNetworkOrTimeout
        ? "Ingress Worker Saturation & Tail-Latency Spike"
        : "No historical outage fingerprint matched",
      attachedGuardrail: isHighRiskDb
        ? "SOP-001 Canary DB Pool Guard (max 10% traffic shift, auto-abort if active_connections > 82%)"
        : isNetworkOrTimeout
        ? "Progressive 5% -> 25% -> 100% Argo Rollout with p99 < 220ms gate"
        : "Standard health check gate",
      rationale: isHighRiskDb
        ? `Change on "${service}" alters connection pooling or database locking semantics linked to prior P1 incident INC-042 on ${targetCluster}.`
        : isNetworkOrTimeout
        ? `Change on "${service}" modifies runtime limits or ingress routing with moderate blast-radius exposure on ${targetCluster}.`
        : `Static + incident-memory scan cleared "${service}" on ${targetCluster} with zero known failure signatures.`,
    };

    const ai = getGeminiClient();
    if (ai && changeSummary.length > 8) {
      try {
        const result = await createGeminiInteraction(ai, {
          input: `Evaluate this pending production change against AIOps incident memory:
Service: ${service}
Cluster: ${targetCluster}
Change Description: ${changeSummary}

Known recent incidents in fleet:
- INC-042: RDS Aurora connection pool saturation during schema/pool changes
- INC-039: Ingress NGINX worker_connections & memory OOM under burst load
- INC-034: Redis eviction storm after TTL policy update

Return JSON classifying verdict as PASS, CANARY_REQUIRED, or BLOCKED.`,
          timeoutMs: 7000,
          responseFormat: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                verdict: { type: "string" },
                confidencePercent: { type: "integer" },
                matchedIncidentId: { type: "string" },
                matchedPatternName: { type: "string" },
                attachedGuardrail: { type: "string" },
                rationale: { type: "string" },
              },
              required: [
                "verdict",
                "confidencePercent",
                "matchedPatternName",
                "attachedGuardrail",
                "rationale",
              ],
            },
          },
        });
        if (result?.text) {
          const parsed = JSON.parse(result.text);
          const normalizedVerdict =
            parsed.verdict === "BLOCKED" || parsed.verdict === "CANARY_REQUIRED" || parsed.verdict === "PASS"
              ? parsed.verdict
              : fallbackResult.verdict;
          return res.json({
            ...fallbackResult,
            ...parsed,
            verdict: normalizedVerdict,
            source: "gemini",
            model: result.model,
            latencyMs: Date.now() - startTime,
          });
        }
      } catch (err: any) {
        console.warn("Gemini immune-check parse fallback:", err?.message || err);
      }
    }

    return res.json({
      ...fallbackResult,
      source: "deterministic_engine",
      latencyMs: Date.now() - startTime,
    });
  } catch (err: any) {
    console.error("immune-check error:", err);
    return res.status(500).json({ error: "Failed to run immune gate evaluation" });
  }
});

// =============================================================================
// LIVE ALERT WEBHOOK INGESTION + SHADOW MODE CORRELATION ENGINE
// Accepts real PagerDuty v3, Prometheus Alertmanager, Datadog, AWS CloudWatch,
// or generic JSON alert payloads, correlates root cause & matches SOPs via
// Gemini, and optionally dispatches a Shadow Mode summary to Slack.
// =============================================================================

type WebhookProvider = "pagerduty" | "prometheus" | "datadog" | "cloudwatch" | "zabbix" | "vcenter" | "generic";
type WebhookSeverity = "disaster" | "critical" | "warning" | "info";
type WebhookAlertStatus = "shadow_analyzed" | "promoted" | "dismissed";

interface LiveWebhookAlertRecord {
  id: string;
  tenantId: string;
  provider: WebhookProvider;
  title: string;
  service: string;
  severity: WebhookSeverity;
  layer: string;
  rawSummary: string;
  receivedAt: string;
  status: WebhookAlertStatus;
  shadowMode: boolean;
  analysis: {
    rootCause: string;
    confidencePercent: number;
    matchedSopId: string;
    matchedSopTitle: string;
    proposedActions: string[];
    blastRadiusRisk: "low" | "medium" | "high";
    estimatedMttrSavedMin: number;
    model: string;
    source: "gemini" | "heuristic";
  };
  slackDelivery?: {
    attempted: boolean;
    ok: boolean;
    detail: string;
  };
}

const MAX_LIVE_WEBHOOK_ALERTS = 50;
const liveWebhookAlertsStore: LiveWebhookAlertRecord[] = [];

function sanitizeBoundedText(input: unknown, maxLen: number, fallback = ""): string {
  if (typeof input !== "string") return fallback;
  const cleaned = input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ").trim();
  if (!cleaned) return fallback;
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1)}…` : cleaned;
}

function verifyWebhookSecretIfConfigured(req: express.Request): boolean {
  const expected = process.env.HEALIX_WEBHOOK_SECRET?.trim();
  if (!expected) return true;
  const headerSecret = req.header("x-healix-webhook-secret")?.trim() || "";
  const authHeader = req.header("authorization")?.trim() || "";
  const bearerSecret = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const provided = headerSecret || bearerSecret;
  if (!provided) return false;

  const expectedHash = crypto.createHash("sha256").update(expected).digest();
  const providedHash = crypto.createHash("sha256").update(provided).digest();
  return crypto.timingSafeEqual(expectedHash, providedHash);
}

function validateSlackWebhookUrl(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "https:") return null;
    if (parsed.hostname !== "hooks.slack.com") return null;
    if (parsed.port && parsed.port !== "443") return null;
    if (parsed.username || parsed.password) return null;
    if (!parsed.pathname.startsWith("/services/") || parsed.pathname.length < 18) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function normalizeSeverity(raw: unknown): WebhookSeverity {
  const val = String(raw || "").toLowerCase();
  if (val.includes("p0") || val.includes("sev0") || val.includes("disaster") || val.includes("emergency")) {
    return "disaster";
  }
  if (val.includes("p1") || val.includes("sev1") || val.includes("crit") || val.includes("high") || val.includes("alarm") || val.includes("error") || val === "red") {
    return "critical";
  }
  if (val.includes("p2") || val.includes("sev2") || val.includes("warn") || val.includes("med") || val === "yellow") {
    return "warning";
  }
  return "info";
}

function inferLayerFromText(text: string): string {
  const lower = text.toLowerCase();
  if (lower.includes("rds") || lower.includes("aurora") || lower.includes("postgres") || lower.includes("mysql") || lower.includes("database")) {
    return "Database";
  }
  if (lower.includes("alb") || lower.includes("dns") || lower.includes("vpc") || lower.includes("nat") || lower.includes("ingress") || lower.includes("504") || lower.includes("502") || lower.includes("network") || lower.includes("bgp") || lower.includes("nexus") || lower.includes("directconnect") || lower.includes("snmp")) {
    return "Network";
  }
  if (lower.includes("esxi") || lower.includes("vmware") || lower.includes("vcenter") || lower.includes("hypervisor") || lower.includes("balloon") || lower.includes("pod") || lower.includes("eks") || lower.includes("openshift")) {
    return "Compute";
  }
  if (lower.includes("cpu") || lower.includes("kernel") || lower.includes("inode") || lower.includes("systemd") || lower.includes("linux") || lower.includes("disk") || lower.includes("nvme") || lower.includes("ebs") || lower.includes("netapp") || lower.includes("san") || lower.includes("lun")) {
    return "Operating System";
  }
  if (lower.includes("llm") || lower.includes("token") || lower.includes("gpu") || lower.includes("inference") || lower.includes("bedrock") || lower.includes("h100")) {
    return "AI/LLM Workloads";
  }
  return "Application/Middleware";
}

function normalizeIncomingAlertPayload(body: Record<string, any>): {
  provider: WebhookProvider;
  title: string;
  service: string;
  severity: WebhookSeverity;
  rawSummary: string;
  layer: string;
} {
  const explicitProvider = String(body.provider || "").toLowerCase();

  // 1. PagerDuty v3 webhook format
  if (explicitProvider === "pagerduty" || body?.event?.data || body?.messages?.[0]?.incident) {
    const data = body?.event?.data || body?.messages?.[0]?.incident || body;
    const title = sanitizeBoundedText(data.title || data.summary || body.title, 220, "PagerDuty Production Incident");
    const service = sanitizeBoundedText(
      data.service?.summary || data.service?.name || body.service,
      120,
      "payments-api"
    );
    const severity = normalizeSeverity(data.urgency || data.priority?.summary || body.severity || "critical");
    const rawSummary = sanitizeBoundedText(
      data.body?.details || data.description || body.summary || `${title} triggered on ${service}`,
      480,
      `${title} on ${service}`
    );
    return {
      provider: "pagerduty",
      title,
      service,
      severity,
      rawSummary,
      layer: inferLayerFromText(`${title} ${service} ${rawSummary}`),
    };
  }

  // 2. Prometheus Alertmanager webhook format
  if (explicitProvider === "prometheus" || Array.isArray(body.alerts)) {
    const first = Array.isArray(body.alerts) && body.alerts[0] ? body.alerts[0] : body;
    const labels = first.labels || {};
    const annotations = first.annotations || {};
    const alertName = labels.alertname || body.commonLabels?.alertname || body.title || "Prometheus Firing Alert";
    const service = sanitizeBoundedText(
      labels.service || labels.deployment || labels.pod || labels.namespace || body.service,
      120,
      "eks-worker-cluster"
    );
    const title = sanitizeBoundedText(
      annotations.summary || `${alertName} (${service})`,
      220,
      String(alertName)
    );
    const severity = normalizeSeverity(labels.severity || body.severity || "critical");
    const rawSummary = sanitizeBoundedText(
      annotations.description || annotations.summary || body.summary || `Alertmanager fired ${alertName} for ${service}`,
      480,
      title
    );
    return {
      provider: "prometheus",
      title,
      service,
      severity,
      rawSummary,
      layer: inferLayerFromText(`${title} ${service} ${rawSummary}`),
    };
  }

  // 3. AWS CloudWatch Alarm / SNS payload format
  if (explicitProvider === "cloudwatch" || body.AlarmName || body.NewStateReason) {
    const title = sanitizeBoundedText(body.AlarmName || body.title, 220, "CloudWatch Alarm Triggered");
    const dimVal = Array.isArray(body.Trigger?.Dimensions) && body.Trigger.Dimensions[0]?.value
      ? body.Trigger.Dimensions[0].value
      : undefined;
    const service = sanitizeBoundedText(
      dimVal || body.Trigger?.Namespace || body.service,
      120,
      "aws-rds-prod"
    );
    const severity = normalizeSeverity(body.NewStateValue || body.severity || "critical");
    const rawSummary = sanitizeBoundedText(
      body.NewStateReason || body.AlarmDescription || body.summary || title,
      480,
      title
    );
    return {
      provider: "cloudwatch",
      title,
      service,
      severity,
      rawSummary,
      layer: inferLayerFromText(`${title} ${service} ${rawSummary}`),
    };
  }

  // 4. Datadog Webhook payload format
  if (explicitProvider === "datadog" || body.alert_title || body.alert_transition || body.event_type === "metric_alert_monitor") {
    const title = sanitizeBoundedText(body.alert_title || body.title, 220, "Datadog Monitor Alert");
    const tags = Array.isArray(body.tags) ? body.tags.join(",") : String(body.tags || "");
    const serviceMatch = tags.match(/service:([a-zA-Z0-9._-]+)/);
    const service = sanitizeBoundedText(serviceMatch?.[1] || body.service, 120, "checkout-service");
    const severity = normalizeSeverity(body.alert_priority || body.alert_transition || body.severity || "critical");
    const rawSummary = sanitizeBoundedText(
      body.text_only_msg || body.body || body.summary || title,
      480,
      title
    );
    return {
      provider: "datadog",
      title,
      service,
      severity,
      rawSummary,
      layer: inferLayerFromText(`${title} ${service} ${rawSummary}`),
    };
  }

  // 5. Zabbix / SNMP On-Premises payload format
  if (explicitProvider === "zabbix" || body.event_name || (body.host && body.item_value)) {
    const title = sanitizeBoundedText(body.event_name || body.title, 220, "Zabbix On-Premises Alert");
    const service = sanitizeBoundedText(body.host || body.service, 120, "onprem-edge-switch");
    const severity = normalizeSeverity(body.severity || "critical");
    const rawSummary = sanitizeBoundedText(
      [body.item_value, body.message || body.summary].filter(Boolean).join(" — ") || title,
      480,
      title
    );
    return {
      provider: "zabbix",
      title,
      service,
      severity,
      rawSummary,
      layer: inferLayerFromText(`${title} ${service} ${rawSummary}`),
    };
  }

  // 6. VMware vCenter On-Premises Alarm payload format
  if (explicitProvider === "vcenter" || body.alarmName || body.entityName) {
    const title = sanitizeBoundedText(body.alarmName || body.title, 220, "VMware vCenter Host Alarm");
    const service = sanitizeBoundedText(body.entityName || body.service, 120, "esxi-cluster-host");
    const severity = normalizeSeverity(body.newStatus || body.severity || "critical");
    const rawSummary = sanitizeBoundedText(body.summary || body.message || title, 480, title);
    return {
      provider: "vcenter",
      title,
      service,
      severity,
      rawSummary,
      layer: inferLayerFromText(`${title} ${service} ${rawSummary}`),
    };
  }

  // 7. Generic JSON webhook payload
  const title = sanitizeBoundedText(body.title || body.alert || body.name, 220, "Live Production Alert");
  const service = sanitizeBoundedText(body.service || body.target || body.resource, 120, "core-platform");
  const severity = normalizeSeverity(body.severity || body.priority || "warning");
  const rawSummary = sanitizeBoundedText(body.summary || body.message || body.description || title, 480, title);
  return {
    provider: "generic",
    title,
    service,
    severity,
    rawSummary,
    layer: inferLayerFromText(`${title} ${service} ${rawSummary}`),
  };
}

function buildHeuristicShadowAnalysis(alert: {
  title: string;
  service: string;
  severity: WebhookSeverity;
  rawSummary: string;
}): LiveWebhookAlertRecord["analysis"] {
  const combined = `${alert.title} ${alert.service} ${alert.rawSummary}`.toLowerCase();
  if (combined.includes("rds") || combined.includes("connection") || combined.includes("postgres") || combined.includes("aurora") || combined.includes("pool")) {
    return {
      rootCause: `Database connection pool saturation on ${alert.service} caused by long-running idle-in-transaction sessions exceeding max_connections threshold.`,
      confidencePercent: 94,
      matchedSopId: "sop-rds-conn-recovery",
      matchedSopTitle: "AWS RDS Connection Recovery SOP",
      proposedActions: [
        "Inspect pg_stat_activity for idle-in-transaction connections older than 120s",
        "Evict leaked idle sessions safely while preserving active checkout transactions",
        "Verify p95 query latency returns below 250ms and ALB 5xx rate drops under 0.5%",
      ],
      blastRadiusRisk: "medium",
      estimatedMttrSavedMin: 34,
      model: "healix-fast-triage",
      source: "heuristic",
    };
  }
  if (combined.includes("esxi") || combined.includes("vcenter") || combined.includes("vmware") || combined.includes("balloon")) {
    return {
      rootCause: `On-premises VMware ESXi host memory contention on ${alert.service} triggered vmmemctl balloon driver reclamation (>85% active RAM).`,
      confidencePercent: 95,
      matchedSopId: "sop-onprem-esxi-vmotion",
      matchedSopTitle: "On-Prem VMware ESXi vMotion & DRS Rebalance SOP",
      proposedActions: [
        "Verify healthy capacity headroom on sibling ESXi hosts in the same on-premises rack cluster",
        "Evacuate top non-latency-sensitive batch VMs via live vMotion over dedicated 25GbE vMotion VLAN",
        "Confirm ballooned memory drops below 15% and VMFS datastore read latency returns under 3ms",
      ],
      blastRadiusRisk: "medium",
      estimatedMttrSavedMin: 42,
      model: "healix-fast-triage",
      source: "heuristic",
    };
  }
  if (combined.includes("bgp") || combined.includes("nexus") || combined.includes("directconnect") || combined.includes("optical") || combined.includes("snmp")) {
    return {
      rootCause: `On-premises edge switch ${alert.service} experienced optical transceiver Rx degradation causing hybrid BGP DirectConnect session flaps.`,
      confidencePercent: 93,
      matchedSopId: "sop-onprem-dx-bgp-failover",
      matchedSopTitle: "Hybrid BGP DirectConnect Graceful Traffic Drain SOP",
      proposedActions: [
        "Inspect DOM optical Rx power and CRC error counters on the degraded 100G QSFP28 interface",
        "Prepend AS-PATH on primary DX-VIF-1 and shift hybrid east-west traffic to redundant secondary DX-VIF-2",
        "Verify zero packet loss across on-prem to cloud peering and open carrier fiber replacement ticket",
      ],
      blastRadiusRisk: "high",
      estimatedMttrSavedMin: 46,
      model: "healix-fast-triage",
      source: "heuristic",
    };
  }
  if (combined.includes("oom") || combined.includes("crashloop") || combined.includes("pod") || combined.includes("memory") || combined.includes("kube")) {
    return {
      rootCause: `Container memory leak triggered OOMKilled (Exit 137) crash loop on ${alert.service} pods following recent traffic burst or heap retention.`,
      confidencePercent: 92,
      matchedSopId: "sop-k8s-oom-recovery",
      matchedSopTitle: "Kubernetes Pod OOMKilled Recovery SOP",
      proposedActions: [
        "Capture heap profile & last 200 log lines from failing pod container",
        "Apply guarded canary memory limit bump (+25%) or roll back offending deployment revision",
        "Verify pod readiness probes remain green across 3 consecutive intervals",
      ],
      blastRadiusRisk: "low",
      estimatedMttrSavedMin: 28,
      model: "healix-fast-triage",
      source: "heuristic",
    };
  }
  if (combined.includes("kafka") || combined.includes("lag") || combined.includes("consumer") || combined.includes("queue")) {
    return {
      rootCause: `Consumer group rebalance storm and stalled partition offset commits driving message queue backlog on ${alert.service}.`,
      confidencePercent: 91,
      matchedSopId: "sop-kafka-lag-recovery",
      matchedSopTitle: "Kafka Consumer Group Rebalance Lag SOP",
      proposedActions: [
        "Identify stalled consumer pod holding partition leases beyond max.poll.interval.ms",
        "Cycle stalled worker replica and scale consumer deployment within HPA bounds",
        "Confirm consumer lag trends down continuously over 2-minute verification window",
      ],
      blastRadiusRisk: "medium",
      estimatedMttrSavedMin: 31,
      model: "healix-fast-triage",
      source: "heuristic",
    };
  }
  return {
    rootCause: `Elevated error and latency anomaly detected on ${alert.service}: ${alert.rawSummary}`,
    confidencePercent: 87,
    matchedSopId: "sop-upstream-circuit-recovery",
    matchedSopTitle: "Upstream Latency & Circuit Breaker Recovery SOP",
    proposedActions: [
      `Correlate recent deployments and upstream error spikes affecting ${alert.service}`,
      "Shift 20% canary traffic to healthy availability zone while checking saturation metrics",
      "Await Approver sign-off before applying automated rollback or capacity scale-out",
    ],
    blastRadiusRisk: alert.severity === "disaster" || alert.severity === "critical" ? "high" : "low",
    estimatedMttrSavedMin: 24,
    model: "healix-fast-triage",
    source: "heuristic",
  };
}

app.post("/api/ai/generate-postmortem", async (req, res) => {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const incident = body.incident && typeof body.incident === "object" ? body.incident : null;
    if (!incident || !asString(incident.id).trim() || !asString(incident.title).trim()) {
      return res.status(400).json({
        error: "Missing required incident payload (id and title).",
        code: "INVALID_INCIDENT_PAYLOAD",
      });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: "Gemini API key is not configured on the server. Configure GEMINI_API_KEY in Settings > Secrets to generate AI postmortems.",
        code: "GEMINI_NOT_CONFIGURED",
      });
    }

    const incId = asString(incident.id);
    const incTitle = asString(incident.title);
    const incSeverity = asString(incident.severity, "warning");
    const incLayer = asString(incident.layer, "Application");
    const incCluster = asString(incident.cluster, "production");
    const incServices = Array.isArray(incident.affectedServices) ? incident.affectedServices.join(", ") : asString(incident.service, "core-service");
    const detectedAt = asString(incident.detectedAt, "Unknown");
    const resolvedAt = asString(incident.resolvedAt, new Date().toISOString());
    const rootCauseSummary = asString(incident.rootCauseSummary, "Not provided");
    const impactSummary = asString(incident.impactSummary, "Service degradation observed");
    const sopTitle = asString(incident.matchedSopTitle, "Standard remediation playbook");
    const remediationSummary = asString(incident.remediationSummary, "Automated recovery executed");
    const estimatedCostUSD = Number.isFinite(Number(incident.estimatedCostUSD)) ? Number(incident.estimatedCostUSD).toFixed(2) : "0.00";
    const timelineText = Array.isArray(incident.timeline)
      ? incident.timeline
          .slice(0, 12)
          .map((t: any) => `- [${asString(t.relativeTime || t.timestamp, "T+")}] ${asString(t.title)}: ${asString(t.description)}`)
          .join("\n")
      : "No detailed timeline steps provided.";

    const prompt = `You are a Principal SRE writing an executive, blameless incident postmortem document strictly grounded in the real incident telemetry provided below.

Incident ID: ${incId}
Title: ${incTitle}
Severity: ${incSeverity}
Layer: ${incLayer}
Cluster: ${incCluster}
Affected Services: ${incServices}
Detected At: ${detectedAt}
Resolved At: ${resolvedAt}
Estimated Cost: $${estimatedCostUSD}
Matched SOP / Runbook: ${sopTitle}
Remediation Actions Taken: ${remediationSummary}
Root Cause Summary: ${rootCauseSummary}
Impact Summary: ${impactSummary}
Chronological Timeline:
${timelineText}

Produce a concise, concrete, blameless postmortem strictly referencing these facts, services, and actions.`;

    const result = await createGeminiInteraction(ai, {
      input: prompt,
      systemInstruction:
        "You are an enterprise SRE postmortem author. Return strictly valid JSON matching the requested schema. Cite actual incident IDs, services, timestamps, SOPs, and remediation actions. Do not invent fake unrelated incidents.",
      responseFormat: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            title: { type: "string" },
            summary: { type: "string" },
            rootCause: { type: "string" },
            rootCauseCategory: { type: "string" },
            impact: { type: "string" },
            timeline: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  timestamp: { type: "string" },
                  event: { type: "string" },
                  actor: { type: "string" },
                },
                required: ["timestamp", "event"],
              },
            },
            actionItems: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  text: { type: "string" },
                  suggestedRole: { type: "string" },
                  priority: { type: "string" },
                },
                required: ["text"],
              },
            },
          },
          required: ["title", "summary", "rootCause", "impact", "timeline", "actionItems"],
        },
      },
      timeoutMs: 12000,
    });

    if (!result || !result.text) {
      return res.status(502).json({
        error: "Gemini API did not return a postmortem response. Please retry shortly.",
        code: "GEMINI_UPSTREAM_FAILURE",
      });
    }

    const cleaned = result.text.replace(/```(?:json)?\s*|\s*```/gi, "").trim();
    const startIdx = cleaned.indexOf("{");
    const endIdx = cleaned.lastIndexOf("}");
    const jsonSlice = startIdx !== -1 && endIdx > startIdx ? cleaned.slice(startIdx, endIdx + 1) : cleaned;
    const parsed = JSON.parse(jsonSlice);

    return res.json({
      status: "success",
      model: result.model,
      postmortem: {
        title: asString(parsed.title, `Postmortem: ${incTitle}`),
        summary: asString(parsed.summary, rootCauseSummary),
        rootCause: asString(parsed.rootCause, rootCauseSummary),
        rootCauseCategory: asString(parsed.rootCauseCategory, `${incLayer} Failure`),
        impact: asString(parsed.impact, impactSummary),
        timeline: Array.isArray(parsed.timeline) ? parsed.timeline : [],
        actionItems: Array.isArray(parsed.actionItems) ? parsed.actionItems : [],
      },
    });
  } catch (err: any) {
    console.error("Generate postmortem route error:", err);
    return res.status(500).json({
      error: err?.message || "Failed to generate postmortem from Gemini.",
      code: "POSTMORTEM_GENERATION_FAILED",
    });
  }
});

app.get("/api/webhooks/alerts", (req, res) => {
  const tenantFilter = sanitizeBoundedText(req.query.tenantId, 128);
  const alerts = tenantFilter
    ? liveWebhookAlertsStore.filter((a) => a.tenantId === tenantFilter)
    : liveWebhookAlertsStore;
  const totalMttrSavedMin = alerts.reduce((sum, item) => sum + item.analysis.estimatedMttrSavedMin, 0);
  res.json({
    alerts,
    totalCount: alerts.length,
    totalMttrSavedMin,
    secretConfigured: Boolean(process.env.HEALIX_WEBHOOK_SECRET?.trim()),
    endpointPath: "/api/webhooks/alerts",
  });
});

app.post("/api/webhooks/alerts", async (req, res) => {
  try {
    if (!verifyWebhookSecretIfConfigured(req)) {
      return res.status(401).json({ error: "Invalid or missing X-Healix-Webhook-Secret" });
    }

    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return res.status(400).json({
        error: "Malformed webhook payload: expected a non-empty JSON object.",
        code: "INVALID_WEBHOOK_PAYLOAD",
        details: "Arrays, primitives, or empty request bodies are rejected by Healix webhook ingestion.",
      });
    }

    const body = req.body as Record<string, any>;
    const recognizedFields = [
      "event",
      "alerts",
      "AlarmName",
      "alert_title",
      "alert_transition",
      "event_type",
      "event_name",
      "alarmName",
      "entityName",
      "title",
      "alert",
      "name",
      "summary",
      "message",
      "description",
      "item_value",
      "host",
      "service",
      "target",
      "resource",
      "commonAnnotations",
      "commonLabels",
    ];
    const hasRecognizedSignal = recognizedFields.some((key) => {
      const value = body[key];
      if (value === undefined || value === null) return false;
      if (typeof value === "string") return value.trim().length > 0;
      if (Array.isArray(value)) return value.length > 0;
      if (typeof value === "object") return Object.keys(value).length > 0;
      return true;
    });

    if (!hasRecognizedSignal) {
      return res.status(400).json({
        error: "Invalid webhook payload: missing alert title, summary, or provider-specific signal fields.",
        code: "INVALID_WEBHOOK_PAYLOAD",
        details: "Include at least one of: title, summary, message, event, alerts, AlarmName, alert_title, event_name, or alarmName.",
      });
    }

    const tenantId = sanitizeBoundedText(
      body.tenantId || req.header("x-healix-tenant-id"),
      128,
      "tenant-global-fintech"
    );
    const normalized = normalizeIncomingAlertPayload(body);
    const fallbackAnalysis = buildHeuristicShadowAnalysis(normalized);

    let analysis = fallbackAnalysis;
    const ai = getGeminiClient();
    if (ai) {
      try {
        const prompt = `You are the Healix Shadow Mode AIOps Correlation & SOP Matching Engine.
Analyze this live incoming production alert payload and propose a SAFE READ-ONLY Shadow Mode diagnosis (zero writes executed).

Provider: ${normalized.provider}
Service: ${normalized.service}
Severity: ${normalized.severity}
Title: ${normalized.title}
Summary: ${normalized.rawSummary}

Available Healix SOP Catalog:
1. sop-rds-conn-recovery — AWS RDS Connection Recovery SOP
2. sop-k8s-oom-recovery — Kubernetes Pod OOMKilled Recovery SOP
3. sop-kafka-lag-recovery — Kafka Consumer Group Rebalance Lag SOP
4. sop-disk-volume-recovery — NVMe & Log Volume Recovery SOP
5. sop-upstream-circuit-recovery — Upstream Latency & Circuit Breaker Recovery SOP
6. sop-onprem-esxi-vmotion — On-Prem VMware ESXi vMotion & DRS Rebalance SOP
7. sop-onprem-dx-bgp-failover — Hybrid BGP DirectConnect Graceful Traffic Drain SOP

Return strict JSON matching the schema. Keep rootCause concise (1-2 sentences) and proposedActions to 3 concrete safe SRE steps.`;

        const result = await createGeminiInteraction(ai, {
          input: prompt,
          timeoutMs: 8000,
          responseFormat: {
            type: "json_schema",
            schema: {
              type: "object",
              properties: {
                rootCause: { type: "string" },
                confidencePercent: { type: "number" },
                matchedSopId: { type: "string" },
                matchedSopTitle: { type: "string" },
                proposedActions: { type: "array", items: { type: "string" } },
                blastRadiusRisk: { type: "string", enum: ["low", "medium", "high"] },
                estimatedMttrSavedMin: { type: "number" },
              },
              required: [
                "rootCause",
                "confidencePercent",
                "matchedSopId",
                "matchedSopTitle",
                "proposedActions",
                "blastRadiusRisk",
                "estimatedMttrSavedMin",
              ],
            },
          },
        });

        if (result?.text) {
          const parsed = JSON.parse(result.text);
          const risk =
            parsed.blastRadiusRisk === "low" || parsed.blastRadiusRisk === "medium" || parsed.blastRadiusRisk === "high"
              ? parsed.blastRadiusRisk
              : fallbackAnalysis.blastRadiusRisk;
          analysis = {
            rootCause: sanitizeBoundedText(parsed.rootCause, 420, fallbackAnalysis.rootCause),
            confidencePercent: Math.min(99, Math.max(55, Math.round(Number(parsed.confidencePercent) || fallbackAnalysis.confidencePercent))),
            matchedSopId: sanitizeBoundedText(parsed.matchedSopId, 80, fallbackAnalysis.matchedSopId),
            matchedSopTitle: sanitizeBoundedText(parsed.matchedSopTitle, 160, fallbackAnalysis.matchedSopTitle),
            proposedActions: Array.isArray(parsed.proposedActions) && parsed.proposedActions.length > 0
              ? parsed.proposedActions.slice(0, 4).map((s: unknown) => sanitizeBoundedText(s, 220)).filter(Boolean)
              : fallbackAnalysis.proposedActions,
            blastRadiusRisk: risk,
            estimatedMttrSavedMin: Math.min(180, Math.max(5, Math.round(Number(parsed.estimatedMttrSavedMin) || fallbackAnalysis.estimatedMttrSavedMin))),
            model: result.model,
            source: "gemini",
          };
        }
      } catch (err: any) {
        console.warn("Webhook Gemini shadow analysis fallback:", err?.message || err);
      }
    }

    // Optional SSRF-hardened Slack Shadow Mode Block Kit card (strictly https://hooks.slack.com/services/*)
    let slackDelivery: LiveWebhookAlertRecord["slackDelivery"];
    if (body.slackWebhookUrl) {
      const safeSlackUrl = validateSlackWebhookUrl(body.slackWebhookUrl);
      if (!safeSlackUrl) {
        slackDelivery = {
          attempted: false,
          ok: false,
          detail: "Blocked: only https://hooks.slack.com/services/... webhook URLs are permitted.",
        };
      } else {
        try {
          const blockKitPayload = buildSlackIncidentCardPayload({
            title: normalized.title,
            service: normalized.service,
            severity: normalized.severity,
            provider: normalized.provider,
            rootCause: analysis.rootCause,
            matchedSopTitle: analysis.matchedSopTitle,
            confidencePercent: analysis.confidencePercent,
            blastRadiusRisk: analysis.blastRadiusRisk,
            estimatedMttrSavedMin: analysis.estimatedMttrSavedMin,
            proposedActions: analysis.proposedActions,
            tenantName: tenantId,
          });
          const slackResp = await fetch(safeSlackUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            redirect: "error",
            signal: AbortSignal.timeout(5000),
            body: JSON.stringify(blockKitPayload),
          });
          slackDelivery = {
            attempted: true,
            ok: slackResp.ok,
            detail: slackResp.ok ? "Posted Shadow Mode Block Kit card to Slack" : `Slack responded HTTP ${slackResp.status}`,
          };
        } catch (err: any) {
          slackDelivery = {
            attempted: true,
            ok: false,
            detail: sanitizeBoundedText(err?.message || "Slack webhook request timed out", 160),
          };
        }
      }
    }

    const record: LiveWebhookAlertRecord = {
      id: `wh-${Date.now().toString(36)}-${crypto.randomBytes(2).toString("hex")}`,
      tenantId,
      provider: normalized.provider,
      title: normalized.title,
      service: normalized.service,
      severity: normalized.severity,
      layer: normalized.layer,
      rawSummary: normalized.rawSummary,
      receivedAt: new Date().toISOString(),
      status: "shadow_analyzed",
      shadowMode: true,
      analysis,
      ...(slackDelivery ? { slackDelivery } : {}),
    };

    const cleanTenant = tenantId.replace(/[^a-zA-Z0-9_\-.]/g, "_");
    const docId = `${cleanTenant}__${record.id}`;
    try {
      await setDoc(doc(serverDb, "live_webhook_alerts", docId), record, { merge: true });
    } catch (dbErr) {
      console.warn("Server-side Firestore webhook persistence warning:", dbErr);
    }

    liveWebhookAlertsStore.unshift(record);
    if (liveWebhookAlertsStore.length > MAX_LIVE_WEBHOOK_ALERTS) {
      liveWebhookAlertsStore.length = MAX_LIVE_WEBHOOK_ALERTS;
    }

    return res.status(201).json({
      status: "accepted",
      mode: "shadow_read_only",
      alert: record,
    });
  } catch (err: any) {
    console.error("Live webhook ingestion error:", err);
    return res.status(500).json({ error: "Failed to process incoming alert webhook" });
  }
});

app.post("/api/webhooks/alerts/:id/status", (req, res) => {
  if (!verifyWebhookSecretIfConfigured(req)) {
    return res.status(401).json({ error: "Invalid or missing X-Healix-Webhook-Secret" });
  }
  const id = sanitizeBoundedText(req.params.id, 128);
  const nextStatus = req.body?.status;
  if (nextStatus !== "promoted" && nextStatus !== "dismissed" && nextStatus !== "shadow_analyzed") {
    return res.status(400).json({ error: "Invalid status value" });
  }
  const target = liveWebhookAlertsStore.find((a) => a.id === id);
  if (!target) {
    return res.status(404).json({ error: "Webhook alert not found" });
  }
  target.status = nextStatus;
  return res.json({ status: "updated", alert: target });
});

function buildSlackIncidentCardPayload(params: {
  title: string;
  service: string;
  severity: string;
  provider?: string;
  rootCause: string;
  matchedSopTitle: string;
  confidencePercent: number;
  blastRadiusRisk: string;
  estimatedMttrSavedMin: number;
  proposedActions: string[];
  tenantName: string;
}) {
  const sevUpper = params.severity.toUpperCase();
  const actionsBullets = params.proposedActions
    .slice(0, 4)
    .map((s, idx) => `${idx + 1}. ${s}`)
    .join("\n");

  return {
    text: `[Healix Shadow Mode] ${sevUpper} · ${params.title} (${params.service}) — Matched SOP: ${params.matchedSopTitle} (${params.confidencePercent}% confidence).`,
    blocks: [
      {
        type: "header",
        text: {
          type: "plain_text",
          text: `Healix Shadow Mode · ${sevUpper} Incident Triage`,
          emoji: false,
        },
      },
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: `*${params.title}*\n${params.rootCause}`,
        },
      },
      {
        type: "section",
        fields: [
          { type: "mrkdwn", text: `*Service*\n\`${params.service}\`` },
          { type: "mrkdwn", text: `*Tenant*\n${params.tenantName}` },
          { type: "mrkdwn", text: `*Matched SOP*\n${params.matchedSopTitle}` },
          {
            type: "mrkdwn",
            text: `*Confidence & ROI*\n${params.confidencePercent}% · saves ~${params.estimatedMttrSavedMin}m MTTR`,
          },
        ],
      },
      ...(actionsBullets
        ? [
            {
              type: "section",
              text: {
                type: "mrkdwn",
                text: `*Proposed Safe Remediation Plan (${params.blastRadiusRisk.toUpperCase()} risk — read-only shadow preview)*\n${actionsBullets}`,
              },
            },
          ]
        : []),
      {
        type: "context",
        elements: [
          {
            type: "mrkdwn",
            text: `Source: ${(params.provider || "webhook").toUpperCase()} · Zero production writes executed · Approve or dismiss in Healix Console`,
          },
        ],
      },
    ],
  };
}

// Live Slack ChatOps Incident Card delivery (strictly allowlisted to hooks.slack.com/services/*)
app.post("/api/integrations/slack/notify", async (req, res) => {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const dryRun = Boolean(body.dryRun);
    const title = sanitizeBoundedText(body.title, 200, "Aurora RDS Connection Pool Saturation");
    const service = sanitizeBoundedText(body.service, 100, "payments-rds-primary");
    const severity = normalizeSeverity(body.severity || "critical");
    const provider = sanitizeBoundedText(body.provider, 40, "healix");
    const rootCause = sanitizeBoundedText(
      body.rootCause,
      420,
      "Connection pool utilization hit 98% due to leaked idle-in-transaction sessions after checkout traffic surge."
    );
    const matchedSopTitle = sanitizeBoundedText(body.matchedSopTitle, 140, "AWS RDS Connection Recovery SOP");
    const confidencePercent = Math.min(99, Math.max(50, Math.round(Number(body.confidencePercent) || 94)));
    const blastRadiusRisk = sanitizeBoundedText(body.blastRadiusRisk, 20, "medium");
    const estimatedMttrSavedMin = Math.min(180, Math.max(5, Math.round(Number(body.estimatedMttrSavedMin) || 34)));
    const tenantName = sanitizeBoundedText(body.tenantName, 120, "Apex Global Financial");
    const proposedActions = Array.isArray(body.proposedActions)
      ? body.proposedActions.slice(0, 4).map((s: unknown) => sanitizeBoundedText(s, 200)).filter(Boolean)
      : [
          "Inspect pg_stat_activity for idle-in-transaction sessions older than 120s",
          "Drain stale connection pool safely while preserving active checkout queries",
          "Verify p95 latency returns under 250ms and ALB 5xx rate drops below 0.5%",
        ];

    const payload = buildSlackIncidentCardPayload({
      title,
      service,
      severity,
      provider,
      rootCause,
      matchedSopTitle,
      confidencePercent,
      blastRadiusRisk,
      estimatedMttrSavedMin,
      proposedActions,
      tenantName,
    });

    if (dryRun) {
      return res.json({
        delivered: false,
        dryRun: true,
        detail: "Validated Slack Block Kit payload (preview only — no webhook URL provided).",
        payload,
      });
    }

    const safeSlackUrl = validateSlackWebhookUrl(body.webhookUrl);
    if (!safeSlackUrl) {
      return res.status(400).json({
        error: "Invalid Slack webhook URL. Must begin with https://hooks.slack.com/services/...",
      });
    }

    const slackResp = await fetch(safeSlackUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(6000),
      body: JSON.stringify(payload),
    });

    if (!slackResp.ok) {
      return res.status(502).json({
        error: `Slack rejected the webhook delivery (HTTP ${slackResp.status}). Verify your webhook URL is still active.`,
        payload,
      });
    }

    return res.json({
      delivered: true,
      dryRun: false,
      detail: "Live Slack Block Kit incident card delivered successfully.",
      payload,
    });
  } catch (err: any) {
    return res.status(502).json({
      error: sanitizeBoundedText(err?.message || "Failed to reach Slack Incoming Webhook.", 180),
    });
  }
});

// Live GitHub Preventive Fix PR creation via official GitHub REST API (hardcoded api.github.com)
app.post("/api/integrations/github/create-pr", async (req, res) => {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const repository = sanitizeBoundedText(body.repository, 140).trim();
    if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repository)) {
      return res.status(400).json({
        error: "Invalid repository format. Use owner/repo (for example: acme-corp/platform-infra).",
      });
    }

    const [owner, repo] = repository.split("/");
    const baseBranch = sanitizeBoundedText(body.baseBranch, 80, "main").trim();
    if (!/^[a-zA-Z0-9._\/-]+$/.test(baseBranch) || baseBranch.includes("..") || baseBranch.startsWith("/")) {
      return res.status(400).json({ error: "Invalid base branch name." });
    }

    const rawBranch = sanitizeBoundedText(
      body.branchName,
      100,
      `healix/fix-${Date.now().toString(36)}`
    )
      .trim()
      .replace(/[^a-zA-Z0-9._\/-]/g, "-")
      .replace(/\.{2,}/g, "-")
      .replace(/^\/+|\/+$/g, "");
    const branchName = `${rawBranch}-${crypto.randomBytes(2).toString("hex")}`;

    const prTitle = sanitizeBoundedText(body.prTitle, 180, "fix(healix): preventive infrastructure guardrail patch");
    const summary = sanitizeBoundedText(body.summary, 1500, "Preventive patch generated by Healix AIOps.");
    const incidentId = sanitizeBoundedText(body.incidentId, 60, "INC-LIVE");
    const diffPatch = sanitizeBoundedText(body.diffPatch, 16000, "# Preventive Healix patch");
    const rawTargetFile = sanitizeBoundedText(body.targetFile, 160, "healix-patches/preventive-fix.patch")
      .replace(/^\/+/, "")
      .replace(/\.\./g, "");
    const patchFilePath = `.healix/patches/${incidentId.toLowerCase().replace(/[^a-z0-9_-]/g, "-")}-${Date.now().toString(36)}.patch`;

    const token =
      (typeof body.githubToken === "string" && body.githubToken.trim()) ||
      process.env.GITHUB_TOKEN?.trim() ||
      "";
    if (!token) {
      return res.status(400).json({
        error: "A GitHub Personal Access Token (with Contents + Pull Requests write permissions) is required to open a live PR.",
      });
    }

    const ghHeaders = {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "healix-aiops-platform",
      "Content-Type": "application/json",
    };

    const encodedOwner = encodeURIComponent(owner);
    const encodedRepo = encodeURIComponent(repo);

    // 1. Resolve base branch HEAD SHA
    const refResp = await fetch(
      `https://api.github.com/repos/${encodedOwner}/${encodedRepo}/git/ref/heads/${encodeURIComponent(baseBranch)}`,
      { headers: ghHeaders, redirect: "error", signal: AbortSignal.timeout(8000) }
    );
    if (!refResp.ok) {
      const errJson: any = await refResp.json().catch(() => ({}));
      const msg = sanitizeBoundedText(errJson?.message || `HTTP ${refResp.status}`, 180);
      return res.status(refResp.status === 401 || refResp.status === 403 ? 401 : 400).json({
        error: `Unable to read branch "${baseBranch}" on ${repository}: ${msg}`,
      });
    }
    const refData: any = await refResp.json();
    const baseSha = refData?.object?.sha;
    if (typeof baseSha !== "string" || !/^[a-f0-9]{40}$/i.test(baseSha)) {
      return res.status(502).json({ error: "GitHub returned an unexpected commit SHA for the base branch." });
    }

    // 2. Create feature branch
    const createRefResp = await fetch(
      `https://api.github.com/repos/${encodedOwner}/${encodedRepo}/git/refs`,
      {
        method: "POST",
        headers: ghHeaders,
        redirect: "error",
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ ref: `refs/heads/${branchName}`, sha: baseSha }),
      }
    );
    if (!createRefResp.ok) {
      const errJson: any = await createRefResp.json().catch(() => ({}));
      return res.status(400).json({
        error: `Unable to create branch "${branchName}": ${sanitizeBoundedText(errJson?.message || `HTTP ${createRefResp.status}`, 180)}`,
      });
    }

    // 3. Commit preventive patch artifact safely under .healix/patches/
    const fileContent = `# Healix Preventive Fix Patch (${incidentId})\n# Target File: ${rawTargetFile}\n# Summary: ${summary}\n\n${diffPatch}\n`;
    const commitResp = await fetch(
      `https://api.github.com/repos/${encodedOwner}/${encodedRepo}/contents/${patchFilePath
        .split("/")
        .map(encodeURIComponent)
        .join("/")}`,
      {
        method: "PUT",
        headers: ghHeaders,
        redirect: "error",
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          message: `${prTitle} [${incidentId}]`,
          content: Buffer.from(fileContent, "utf8").toString("base64"),
          branch: branchName,
        }),
      }
    );
    if (!commitResp.ok) {
      const errJson: any = await commitResp.json().catch(() => ({}));
      return res.status(400).json({
        error: `Unable to commit patch file: ${sanitizeBoundedText(errJson?.message || `HTTP ${commitResp.status}`, 180)}`,
      });
    }

    // 4. Open Pull Request
    const prBody = [
      `## Healix Autonomous Preventive Fix (${incidentId})`,
      "",
      summary,
      "",
      `**Target Infrastructure File:** \`${rawTargetFile}\``,
      `**Patch Artifact:** \`${patchFilePath}\``,
      "",
      "### Proposed Diff",
      "```diff",
      diffPatch.slice(0, 6000),
      "```",
      "",
      "_Generated in Guarded Mode by Healix AIOps — requires human code review before merge._",
    ].join("\n");

    const prResp = await fetch(
      `https://api.github.com/repos/${encodedOwner}/${encodedRepo}/pulls`,
      {
        method: "POST",
        headers: ghHeaders,
        redirect: "error",
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          title: prTitle,
          head: branchName,
          base: baseBranch,
          body: prBody,
        }),
      }
    );

    if (!prResp.ok) {
      const errJson: any = await prResp.json().catch(() => ({}));
      return res.status(400).json({
        error: `Branch created, but Pull Request failed: ${sanitizeBoundedText(errJson?.message || `HTTP ${prResp.status}`, 180)}`,
      });
    }

    const prJson: any = await prResp.json();
    const prUrl = typeof prJson?.html_url === "string" && prJson.html_url.startsWith("https://github.com/")
      ? prJson.html_url
      : "";

    return res.status(201).json({
      created: true,
      prNumber: Number(prJson?.number) || 0,
      prUrl,
      branchName,
      patchFilePath,
      repository,
    });
  } catch (err: any) {
    return res.status(502).json({
      error: sanitizeBoundedText(err?.message || "GitHub API request failed.", 180),
    });
  }
});

// Return clean JSON 404 for unknown API routes
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API route not found" });
});

// Avoid unnecessary 404 favicon retries
app.get("/favicon.ico", (_req, res) => {
  res.status(204).end();
});

async function startServer() {
  const distPath = path.join(process.cwd(), "dist");
  const distIndexPath = path.join(distPath, "index.html");
  const useBundledDist =
    process.env.SERVE_DEV_MIDDLEWARE !== "true" && fs.existsSync(distIndexPath);

  if (useBundledDist) {
    // Serve hashed build assets with immutable browser caching
    app.use(
      "/assets",
      express.static(path.join(distPath, "assets"), {
        maxAge: "1y",
        immutable: true,
        fallthrough: true,
      })
    );
    // Never fall back to index.html for missing or stale hashed asset requests
    app.use("/assets", (_req, res) => {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
      res.status(404).type("text/plain").send("Asset not found");
    });
    app.use(
      express.static(distPath, {
        index: false,
        maxAge: "1h",
      })
    );
    app.get("*", (_req, res) => {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Expires", "0");
      res.sendFile(distIndexPath);
    });
  } else {
    // Prevent SPA HTML fallback when a browser requests stale hashed build chunks in dev mode
    app.use("/assets", (req, res, next) => {
      const publicAssetPath = path.join(process.cwd(), "public", "assets", req.path);
      if (fs.existsSync(publicAssetPath)) {
        return next();
      }
      if (/\.(js|mjs|css|map)$/i.test(req.path)) {
        res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
        return res.status(404).type("text/plain").send("Asset not found");
      }
      return next();
    });

    // Fallback to Vite middleware when dist/ has not been built yet
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(
      `Healix AIOps Server running on http://0.0.0.0:${PORT} (${useBundledDist ? "bundled" : "vite-dev"})`
    );
  });
}

startServer();
