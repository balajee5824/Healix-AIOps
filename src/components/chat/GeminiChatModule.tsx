import React, { useState, useRef, useEffect } from 'react';
import { copyToClipboard } from '../../lib/clipboard';
import {
  Sparkles,
  Bot,
  User,
  Send,
  Loader2,
  RotateCcw,
  Copy,
  Check,
  Download,
  Terminal,
  Zap,
  Shield,
  Activity,
  Server,
  DollarSign,
  Cpu,
  Layers,
  HelpCircle,
  ArrowRight,
  ChevronRight,
  Info
} from 'lucide-react';
import { ChatMarkdown } from './ChatMarkdown';
import { UserRole } from '../../types';

interface Message {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  model?: string;
  latencyMs?: number;
}

interface ChatIncidentOption {
  id: string;
  title: string;
}

interface GeminiChatModuleProps {
  tenantName?: string;
  userRole?: UserRole;
  currentIncidentId?: string;
  currentIncidentTitle?: string;
  availableIncidents?: ChatIncidentOption[];
  onSelectIncident?: (incidentId: string) => void;
}

type Persona = 'incident_commander' | 'sre_remediation' | 'finops_architect' | 'k8s_specialist';

const PERSONAS: Record<Persona, { title: string; subtitle: string; icon: any; systemPrompt: string }> = {
  incident_commander: {
    title: 'Incident Commander',
    subtitle: 'High-urgency root cause analysis and blast-radius mitigation',
    icon: Activity,
    systemPrompt: 'You are the Healix Incident Commander. Focus on rapid triage, root cause isolation, business impact assessment, and coordinated multi-team recovery steps.'
  },
  sre_remediation: {
    title: 'Autonomous Remediation SRE',
    subtitle: 'Runbook generation, AWS/ECS script execution, and rollback safety',
    icon: Zap,
    systemPrompt: 'You are the Healix Autonomous Remediation SRE. Focus on precise operational procedures, CLI commands, AWS ECS/RDS API calls, and verification test gates.'
  },
  finops_architect: {
    title: 'FinOps Cloud Architect',
    subtitle: 'Rightsizing, underutilized resource elimination, and spend efficiency',
    icon: DollarSign,
    systemPrompt: 'You are the Healix FinOps Cloud Architect. Analyze cloud spending across AWS and Kubernetes (EKS) to identify rightsizing opportunities and cost reductions.'
  },
  k8s_specialist: {
    title: 'Kubernetes Platform Specialist',
    subtitle: 'Pod crashlooping, cgroup memory quotas, and EKS cluster health',
    icon: Cpu,
    systemPrompt: 'You are the Healix Kubernetes Specialist. Focus on kubectl debugging, OOMKilled resolution, HPA autoscaling, and EKS workload resilience.'
  }
};

const MODULE_STORAGE_KEY = 'healix_gemini_module_chat_v2';

function buildModuleWelcome(
  tenantName: string,
  incidentId: string,
  incidentTitle?: string
): Message {
  return {
    id: 'init-msg',
    sender: 'assistant',
    text: incidentId
      ? `### Healix Copilot\n\nI am scoped to **${tenantName}**.\n\n**Active Incident Context:** \`${incidentId}\`${incidentTitle ? ` — ${incidentTitle}` : ''}\n\nSelect a specialist persona on the left, switch incidents, or pick **General platform Q&A** anytime.`
      : `### Healix Copilot\n\nI am scoped to **${tenantName}** in **General platform Q&A** mode.\n\nSelect an active incident from the left panel to scope troubleshooting, or ask about runbooks, SOP extraction, blast-radius policies, and FinOps savings.`,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    model: 'healix-copilot'
  };
}

export const GeminiChatModule: React.FC<GeminiChatModuleProps> = ({
  tenantName = 'Healix Workspace',
  userRole = 'ops_engineer',
  currentIncidentId = '',
  currentIncidentTitle = '',
  availableIncidents = [],
  onSelectIncident
}) => {
  const [selectedPersona, setSelectedPersona] = useState<Persona>('incident_commander');
  const [selectedIncidentId, setSelectedIncidentId] = useState<string>(currentIncidentId);
  const [inputQuery, setInputQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedIncidentId(currentIncidentId);
  }, [currentIncidentId]);

  const activeIncident = availableIncidents.find((i) => i.id === selectedIncidentId)
    || (selectedIncidentId
      ? { id: selectedIncidentId, title: currentIncidentTitle || selectedIncidentId }
      : undefined);

  const SUGGESTED_PROMPTS = [
    {
      category: activeIncident ? 'Active Incident' : 'Platform Overview',
      icon: Activity,
      prompt: activeIncident
        ? `Diagnose the root cause of ${activeIncident.id} (${activeIncident.title}) and suggest a guarded recovery plan.`
        : `Summarize recommended next steps for ${tenantName} operations and monitoring posture.`
    },
    {
      category: 'Remediation SOP',
      icon: Zap,
      prompt: 'Explain how uploaded SOP documents are parsed into structured steps and linked skills.'
    },
    {
      category: 'Safety & Blast Radius',
      icon: Shield,
      prompt: 'Explain how Healix verification checks trigger an automatic rollback.'
    },
    {
      category: 'FinOps Savings',
      icon: DollarSign,
      prompt: 'Outline the highest-impact AWS and EKS rightsizing opportunities to review in FinOps.'
    }
  ];

  const [messages, setMessages] = useState<Message[]>(() => {
    try {
      const saved = localStorage.getItem(MODULE_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }

    return [buildModuleWelcome(tenantName, selectedIncidentId, activeIncident?.title)];
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(MODULE_STORAGE_KEY, JSON.stringify(messages));
    } catch (e) {}
  }, [messages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend || inputQuery).trim();
    if (!text || isLoading) return;

    const userMsg: Message = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInputQuery('');
    setIsLoading(true);

    const historyPayload = messages
      .filter((m) => m.id !== 'init-msg')
      .map((m) => ({
        role: m.sender === 'assistant' ? 'model' : 'user',
        text: m.text
      }));

    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: historyPayload,
          systemInstruction: PERSONAS[selectedPersona].systemPrompt,
          context: {
            mode: 'console',
            tenant: tenantName,
            module: 'Healix Copilot',
            incidentId: activeIncident?.id || '',
            incidentTitle: activeIncident?.title || '',
            role: userRole
          }
        })
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      const aiMsg: Message = {
        id: `assistant-${Date.now()}`,
        sender: 'assistant',
        text: data.reply || 'Analysis completed with nominal telemetry metrics.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        model: 'healix-copilot',
        latencyMs: data.latencyMs
      };

      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      console.error('Healix Chat Module request error:', err);
      const fallbackMsg: Message = {
        id: `err-${Date.now()}`,
        sender: 'assistant',
        text: activeIncident
          ? `### Investigation Notes for "${text}"\n\nScoped to **${activeIncident.id}** (${activeIncident.title}). Review correlated alerts in **Correlation**, verify the linked SOP in **Skills & SOPs Hub**, and confirm rollback safeguards before executing remediation.`
          : `### Healix Copilot\n\nRegarding "${text}":\n\nSelect a specific incident on the left for targeted triage, or explore **Skills & SOPs Hub**, **FinOps**, and **AI Governance** for operational context.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        model: 'healix-copilot'
      };
      setMessages((prev) => [...prev, fallbackMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleClearHistory = () => {
    setMessages([buildModuleWelcome(tenantName, selectedIncidentId, activeIncident?.title)]);
    try {
      localStorage.removeItem(MODULE_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const handleExportChat = () => {
    const markdown = messages
      .map(
        (m) =>
          `### ${m.sender === 'user' ? 'User' : 'Healix Chatbot'} (${m.timestamp})\n\n${m.text}\n\n---`
      )
      .join('\n\n');

    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Healix_Chat_${new Date().toISOString().slice(0, 10)}.md`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCopy = (id: string, text: string) => {
    void copyToClipboard(text);
    setCopiedMessageId(id);
    setTimeout(() => setCopiedMessageId(null), 2000);
  };

  return (
    <div className="flex flex-col lg:flex-row min-h-[calc(100vh-11.5rem)] lg:h-[calc(100vh-11.5rem)] rounded-xl border border-white/[0.08] overflow-hidden bg-[#07080D] text-white">
      {/* Left Sidebar: Personas & Platform Telemetry Context */}
      <div className="w-full lg:w-80 shrink-0 border-b lg:border-b-0 lg:border-r border-white/[0.08] bg-[#0D0E14] flex flex-col">
        {/* Module Header */}
        <div className="p-4 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#006CFF]/15 border border-[#006CFF]/30 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-[#38BDF8]" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">Healix Chatbot</h2>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                <span className="text-xs text-zinc-400">Healix AI Engine</span>
              </div>
            </div>
          </div>
        </div>

        {/* Telemetry Status & Dynamic Incident Selector */}
        <div className="p-4 border-b border-white/[0.08] space-y-2.5">
          <label
            htmlFor="copilot-module-incident-select"
            className="text-xs font-medium text-zinc-400 block"
          >
            Incident Context
          </label>
          <select
            id="copilot-module-incident-select"
            value={selectedIncidentId}
            onChange={(e) => {
              setSelectedIncidentId(e.target.value);
              onSelectIncident?.(e.target.value);
            }}
            className="w-full bg-[#07080D] border border-white/[0.12] rounded-lg px-2.5 py-2 text-xs text-zinc-200 focus:outline-none focus:border-sky-400/60 cursor-pointer"
          >
            <option value="">General platform Q&amp;A</option>
            {availableIncidents.map((inc) => (
              <option key={inc.id} value={inc.id}>
                {inc.id} — {inc.title}
              </option>
            ))}
          </select>

          {activeIncident ? (
            <div className="p-3 rounded-xl bg-amber-500/[0.08] border border-amber-500/20 text-xs">
              <div className="flex items-center justify-between font-medium text-amber-300">
                <span className="font-mono">{activeIncident.id}</span>
                <span className="text-[11px] bg-amber-500/15 px-1.5 py-0.5 rounded-md">Scoped</span>
              </div>
              <p className="text-zinc-300 mt-1.5 line-clamp-2 text-xs leading-relaxed">
                {activeIncident.title}
              </p>
              <button
                type="button"
                onClick={() =>
                  void handleSendMessage(
                    `Analyze ${activeIncident.id} (${activeIncident.title}) and explain the recommended guarded recovery plan.`
                  )
                }
                className="mt-2.5 w-full h-8 flex items-center justify-center gap-1 text-xs font-medium text-amber-200 hover:text-white bg-amber-500/15 hover:bg-amber-500/25 rounded-lg transition-colors cursor-pointer"
              >
                <span>Ask About Incident</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.08] text-xs text-zinc-400 leading-relaxed">
              General mode active. Pick any live incident above to scope diagnostics.
            </div>
          )}
        </div>

        {/* Persona Selector */}
        <div className="p-4 flex-1 overflow-y-auto space-y-2">
          <div className="text-[11px] uppercase font-mono tracking-wider text-zinc-400 font-semibold mb-2">
            AI Persona Mode
          </div>
          {(Object.keys(PERSONAS) as Persona[]).map((key) => {
            const p = PERSONAS[key];
            const isSelected = selectedPersona === key;
            const IconComponent = p.icon;

            return (
              <button
                key={key}
                onClick={() => setSelectedPersona(key)}
                className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer flex items-start gap-2.5 ${
                  isSelected
                    ? 'bg-gradient-to-r from-blue-600/20 to-sky-600/20 border-sky-500/50 text-white'
                    : 'bg-white/[0.02] border-white/5 hover:bg-white/[0.05] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <div
                  className={`p-2 rounded-lg mt-0.5 shrink-0 ${
                    isSelected ? 'bg-sky-500 text-white' : 'bg-white/5 text-zinc-400'
                  }`}
                >
                  <IconComponent className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold">{p.title}</div>
                  <div className="text-[11px] opacity-70 line-clamp-2 mt-0.5 leading-tight">
                    {p.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer info */}
        <div className="p-3 border-t border-white/10 text-[11px] text-zinc-500 flex items-center justify-between font-mono">
          <span>Tenant: {tenantName}</span>
          <span>Role: {userRole}</span>
        </div>
      </div>

      {/* Main Chat Interface */}
      <div className="flex-1 flex flex-col h-full overflow-hidden">
        {/* Top Chat Bar */}
        <div className="px-4 py-3 border-b border-white/10 bg-[#0D0E14] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-white">
              {PERSONAS[selectedPersona].title}
            </span>
            <span className="text-xs text-zinc-500">·</span>
            <span className="text-xs text-zinc-400 hidden sm:inline">
              Multi-turn reasoning session
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={handleExportChat}
              title="Export Conversation as Markdown"
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-zinc-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export</span>
            </button>
            <button
              onClick={handleClearHistory}
              title="Reset Conversation"
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-zinc-300 hover:text-rose-400 bg-white/5 hover:bg-white/10 border border-white/10 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          </div>
        </div>

        {/* Message Stream */}
        <div className="flex-1 p-4 lg:p-6 overflow-y-auto space-y-4">
          {messages.map((msg) => {
            const isUser = msg.sender === 'user';
            return (
              <div
                key={msg.id}
                className={`flex gap-3 max-w-4xl mx-auto ${
                  isUser ? 'justify-end' : 'justify-start'
                }`}
              >
                {!isUser && (
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-500 via-blue-600 to-sky-600 p-[1px] shrink-0 mt-0.5">
                    <div className="w-full h-full rounded-[11px] bg-[#0D0E14] flex items-center justify-center">
                      <Sparkles className="w-4 h-4 text-cyan-400" />
                    </div>
                  </div>
                )}

                <div
                  className={`rounded-2xl p-4 relative group max-w-[85%] ${
                    isUser
                      ? 'bg-gradient-to-r from-blue-600 to-blue-600 text-white shadow-lg'
                      : 'bg-white/[0.03] border border-white/10 text-zinc-200 shadow-sm'
                  }`}
                >
                  <div className="flex items-center justify-between gap-4 text-[11px] text-zinc-400 mb-1.5 pb-1 border-b border-white/5">
                    <span className="font-semibold text-zinc-300">
                      {isUser ? 'You' : 'Healix Chatbot'}
                    </span>
                    <div className="flex items-center gap-2">
                      {msg.latencyMs && (
                        <span className="font-mono text-cyan-400 text-[10px] bg-cyan-500/10 px-1.5 py-0.5 rounded border border-cyan-500/20">
                          {msg.latencyMs}ms
                        </span>
                      )}
                      <span className="text-[10px] opacity-70">{msg.timestamp}</span>
                      <button
                        onClick={() => handleCopy(msg.id, msg.text)}
                        title="Copy text"
                        className="opacity-0 group-hover:opacity-100 transition-opacity p-0.5 hover:text-white"
                      >
                        {copiedMessageId === msg.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <ChatMarkdown content={msg.text} />
                </div>

                {isUser && (
                  <div className="w-8 h-8 rounded-xl bg-blue-600/30 border border-blue-500/40 flex items-center justify-center shrink-0 mt-0.5">
                    <User className="w-4 h-4 text-blue-300" />
                  </div>
                )}
              </div>
            );
          })}

          {isLoading && (
            <div className="flex gap-3 max-w-4xl mx-auto justify-start items-center">
              <div className="w-8 h-8 rounded-xl bg-sky-600/20 border border-sky-500/30 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-cyan-300 animate-spin" />
              </div>
              <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 text-xs text-zinc-400 flex items-center gap-2.5">
                <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                <span>Healix Chatbot is executing multi-turn reasoning...</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Suggested Prompts Banner */}
        <div className="px-4 py-2 border-t border-white/5 bg-black/20 overflow-x-auto no-scrollbar shrink-0">
          <div className="flex items-center gap-2 max-w-4xl mx-auto">
            <span className="text-[10px] uppercase font-bold text-zinc-500 tracking-wider shrink-0">
              Suggestions:
            </span>
            {SUGGESTED_PROMPTS.map((item, idx) => (
              <button
                key={idx}
                onClick={() => handleSendMessage(item.prompt)}
                disabled={isLoading}
                className="text-xs px-3 py-1 rounded-full bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white border border-white/10 transition-colors whitespace-nowrap cursor-pointer shrink-0 disabled:opacity-50"
              >
                {item.prompt}
              </button>
            ))}
          </div>
        </div>

        {/* Input Bar */}
        <div className="p-4 border-t border-white/10 bg-[#0B0D16] shrink-0">
          <div className="max-w-4xl mx-auto">
            <div className="relative flex items-end bg-white/[0.05] border border-white/15 focus-within:border-blue-500/60 rounded-2xl p-2.5 shadow-lg transition-all">
              <textarea
                ref={textareaRef}
                rows={1}
                value={inputQuery}
                onChange={(e) => setInputQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
                placeholder="Ask Healix Chatbot anything (e.g. explain rollback triggers, generate AWS RDS recovery SOP)..."
                disabled={isLoading}
                className="flex-1 bg-transparent text-sm text-white placeholder-zinc-500 outline-none resize-none max-h-36 min-h-[28px] p-1.5 leading-relaxed selection:bg-sky-500/30"
              />
              <button
                id="healix-module-send-btn"
                onClick={() => handleSendMessage()}
                disabled={!inputQuery.trim() || isLoading}
                className="p-2.5 rounded-xl bg-gradient-to-r from-blue-600 via-blue-600 to-sky-600 hover:from-blue-500 hover:to-sky-500 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shadow-md shrink-0 ml-2"
                title="Send Message"
              >
                {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </button>
            </div>

            <div className="flex items-center justify-between text-[11px] text-zinc-500 mt-2 px-1 font-mono">
              <span>Enter to send · Shift+Enter for newline</span>
              <span className="text-cyan-400 font-semibold flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 text-cyan-300" />
                Healix Autonomous Engine
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
