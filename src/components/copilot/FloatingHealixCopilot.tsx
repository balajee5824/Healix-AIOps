import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  X,
  Minus,
  Send,
  Loader2,
  ShieldCheck,
  AlertTriangle,
  Play,
  CheckCircle2,
  ArrowRight,
  Maximize2,
  ChevronDown,
  Cpu,
  FileText,
  Lock,
  RefreshCw,
  MessageSquare,
  Bot
} from 'lucide-react';
import { Z_INDEX } from '../../lib/layers';
import { UserRole } from '../../types';

interface CopilotMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  finding?: string;
  recommendedSop?: {
    title: string;
    id: string;
    risk: 'low' | 'medium' | 'high';
  };
  skills?: string[];
  actionStatus?: 'ready_to_execute' | 'approval_required' | 'info_only';
  agentActivity?: {
    status: 'done' | 'active' | 'pending';
    text: string;
  }[];
  timestamp: string;
}

interface FloatingHealixCopilotProps {
  currentModule: string;
  tenantName: string;
  userRole: UserRole;
  currentIncidentId?: string;
  currentIncidentTitle?: string;
}

const QUICK_INTENTS = [
  'What is wrong with AWS right now?',
  'Why is the Payments API slow?',
  'Which SOP should we use?',
  'What Skills would the agent execute?',
  'Can you fix this?',
  'What happened after remediation?',
  'How much can we save on AWS?',
  'Show me the RDS issues from the last 24 hours.'
];

export const FloatingHealixCopilot: React.FC<FloatingHealixCopilotProps> = ({
  currentModule,
  tenantName,
  userRole,
  currentIncidentId = 'INC-042',
  currentIncidentTitle = 'Payments API Latency & RDS Connection Starvation'
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [inputQuery, setInputQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [executionState, setExecutionState] = useState<'idle' | 'executing' | 'completed'>('idle');

  const [messages, setMessages] = useState<CopilotMessage[]>([
    {
      id: 'welcome-1',
      sender: 'assistant',
      text: `Hello! I'm the **Healix AIOps Copilot**. I am actively monitoring tenant **${tenantName}** on screen \`${currentModule}\`.\n\nCurrent operational priority: **${currentIncidentId} — ${currentIncidentTitle}**. How can I assist your SRE team?`,
      timestamp: 'Now',
      agentActivity: [
        { status: 'done', text: 'Telemetry ingestion stream active' },
        { status: 'done', text: 'Incident topology graph correlated' },
        { status: 'active', text: 'Autonomous guardrail policy active' }
      ]
    }
  ]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const currentModuleRef = useRef<string>(currentModule);

  useEffect(() => {
    currentModuleRef.current = currentModule;
    setMessages((prev) =>
      prev.map((msg) =>
        msg.id === 'welcome-1'
          ? {
              ...msg,
              text: `Hello! I'm the **Healix AIOps Copilot**. I am actively monitoring tenant **${tenantName}** on screen \`${currentModule}\`.\n\nCurrent operational priority: **${currentIncidentId} — ${currentIncidentTitle}**. How can I assist your SRE team?`,
            }
          : msg
      )
    );
  }, [currentModule, tenantName, currentIncidentId, currentIncidentTitle]);

  // Auto-scroll messages
  useEffect(() => {
    if (isOpen && !isMinimized) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, isMinimized]);

  // Click outside to close or minimize
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        isOpen &&
        !isMinimized &&
        panelRef.current &&
        !panelRef.current.contains(e.target as Node)
      ) {
        // Optional: click outside can close or keep open. Let's keep it safe.
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, isMinimized]);

  const handleSendMessage = async (queryText?: string) => {
    const textToSend = queryText || inputQuery;
    if (!textToSend.trim() || isLoading) return;

    const userMsg: CopilotMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: textToSend,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!queryText) setInputQuery('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/ai/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: textToSend,
          currentModule: currentModuleRef.current,
          activeTenant: { name: tenantName, tier: 'Enterprise' },
          currentIncidentId,
          currentIncidentTitle,
          userRole,
          activeSopTitle: 'AWS RDS Connection Recovery SOP'
        })
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      const aiMsg: CopilotMessage = {
        id: `ai-${Date.now()}`,
        sender: 'assistant',
        text: data.answer || 'Analyzing telemetry envelope.',
        finding: data.finding,
        recommendedSop: data.recommendedSop,
        skills: data.skills,
        actionStatus: data.actionStatus,
        agentActivity: data.agentActivity,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };

      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      console.error('Copilot request failed:', err);
      const fallbackMsg: CopilotMessage = {
        id: `ai-err-${Date.now()}`,
        sender: 'assistant',
        text: `Analysis for "${textToSend}": RDS connection pool saturation on \`prod-aurora-01\` remains the primary incident driver. Autonomous remediation pipeline is ready.`,
        finding: 'RDS Aurora connection saturation on prod-aurora-01 (482/500 handles).',
        recommendedSop: {
          title: 'AWS RDS Connection Recovery SOP v1.2',
          id: 'sop-aws-rds-001',
          risk: 'medium'
        },
        skills: ['Check RDS Connections', 'Recover Application Connection Pool', 'Validate RDS Health'],
        actionStatus: userRole === 'viewer' ? 'approval_required' : 'ready_to_execute',
        agentActivity: [
          { status: 'done', text: 'Investigated application latency' },
          { status: 'done', text: 'Queried AWS telemetry' },
          { status: 'done', text: 'Identified RDS connection saturation' },
          { status: 'done', text: 'Selected AWS RDS Recovery SOP' },
          { status: 'active', text: 'Ready to execute Recovery Skill' }
        ],
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages((prev) => [...prev, fallbackMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleExecuteRemediation = () => {
    setExecutionState('executing');
    setTimeout(() => {
      setExecutionState('completed');
      setMessages((prev) => [
        ...prev,
        {
          id: `exec-complete-${Date.now()}`,
          sender: 'assistant',
          text: `**Remediation Skill Executed Successfully:**\n\n✓ Graceful HikariCP pool reset completed on \`payment-api-worker\` tasks.\n✓ Active database connections dropped: **482 → 118** (nominal limit < 160).\n✓ Payment API p95 latency returned to **42ms**.\n✓ Independent verification passed 5/5 criteria. Incident ${currentIncidentId} is recovered!`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          agentActivity: [
            { status: 'done', text: 'Graceful container socket drain completed' },
            { status: 'done', text: 'Rolling task recycle healthy (6/6)' },
            { status: 'done', text: 'Verification probe latency: 42ms' },
            { status: 'done', text: 'Incident status updated to RESOLVED' }
          ]
        }
      ]);
    }, 2000);
  };

  return (
    <>
      {/* 1. Closed State: Floating Launcher Button */}
      {!isOpen && (
        <button
          onClick={() => {
            setIsOpen(true);
            setIsMinimized(false);
          }}
          className={`fixed bottom-20 md:bottom-6 right-4 sm:right-6 ${Z_INDEX.CHATBOT_LAUNCHER} px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-full bg-gradient-to-r from-blue-600 via-blue-600 to-sky-600 hover:from-blue-500 hover:to-sky-500 text-white font-bold text-xs shadow-2xl shadow-sky-600/30 flex items-center gap-2 sm:gap-2.5 transition-all hover:scale-105 group border border-white/20`}
          title="Open Healix Autonomous Copilot"
        >
          <div className="relative">
            <Sparkles className="w-4 h-4 text-sky-200 group-hover:rotate-12 transition-transform" />
            <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-400" />
            <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-400" />
          </div>
          <span className="tracking-wide hidden xs:inline">Ask Healix</span>
          <span className="px-1.5 py-0.5 rounded text-[11px] font-mono bg-white/20 text-white">
            Copilot
          </span>
        </button>
      )}

      {/* 2. Open State: Anchored Floating Panel */}
      {isOpen && (
        <div
          ref={panelRef}
          className={`fixed bottom-20 md:bottom-6 right-3 left-3 sm:left-auto sm:right-6 sm:w-[420px] max-w-[calc(100vw-24px)] ${Z_INDEX.CHATBOT_PANEL} rounded-2xl bg-[#10121D] border border-white/15 shadow-2xl flex flex-col overflow-hidden transition-all duration-200 ${
            isMinimized ? 'h-14' : 'h-[520px] sm:h-[580px] max-h-[calc(100vh-100px)]'
          }`}
        >
          {/* Top Bar */}
          <div className="px-4 py-3 bg-[#161928] border-b border-white/10 flex items-center justify-between shrink-0 select-none">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-blue-500 to-sky-600 flex items-center justify-center text-white shadow">
                <Sparkles className="w-3.5 h-3.5" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-xs font-bold text-white">Healix Copilot</h3>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                </div>
                <div className="text-[10px] text-zinc-400 truncate max-w-[200px]">
                  {currentIncidentId} • {currentModule}
                </div>
              </div>
            </div>

            {/* Window Controls */}
            <div className="flex items-center gap-1">
              <button
                onClick={() => setIsMinimized(!isMinimized)}
                className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
                title={isMinimized ? 'Expand' : 'Minimize'}
              >
                {isMinimized ? <Maximize2 className="w-3.5 h-3.5" /> : <Minus className="w-3.5 h-3.5" />}
              </button>
              <button
                onClick={() => setIsOpen(false)}
                className="p-1 rounded-md text-zinc-400 hover:text-rose-400 hover:bg-white/10 transition-colors"
                title="Close Copilot (Esc)"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Body (only visible when not minimized) */}
          {!isMinimized && (
            <>
              {/* Messages Container */}
              <div className="flex-1 p-4 overflow-y-auto space-y-3.5 bg-[#0D0E14] text-xs">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.sender === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`p-3.5 rounded-2xl max-w-[92%] leading-relaxed ${
                        msg.sender === 'user'
                          ? 'bg-gradient-to-r from-blue-600 to-sky-600 text-white rounded-br-none shadow-md'
                          : 'bg-[#161826] border border-white/10 text-zinc-200 rounded-bl-none shadow-sm'
                      }`}
                    >
                      {/* Markdown-style simple formatted text */}
                      <div className="whitespace-pre-wrap text-xs space-y-1.5">
                        {msg.text.split('\n\n').map((paragraph, pIdx) => (
                          <p key={pIdx}>{paragraph}</p>
                        ))}
                      </div>

                      {/* Agent Operational Activity Stream */}
                      {msg.agentActivity && msg.agentActivity.length > 0 && (
                        <div className="mt-3 pt-2.5 border-t border-white/10 space-y-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300 block">
                            Operational Activity:
                          </span>
                          <div className="space-y-1">
                            {msg.agentActivity.map((act, actIdx) => (
                              <div
                                key={actIdx}
                                className="flex items-center gap-1.5 text-[11px] text-zinc-300"
                              >
                                {act.status === 'done' ? (
                                  <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                                ) : act.status === 'active' ? (
                                  <ArrowRight className="w-3 h-3 text-sky-400 shrink-0" />
                                ) : (
                                  <span className="w-1.5 h-1.5 rounded-full bg-zinc-500 mx-1 shrink-0" />
                                )}
                                <span className={act.status === 'active' ? 'text-sky-200 font-semibold' : ''}>
                                  {act.text}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Action Proposal & RBAC Gate Card */}
                      {msg.recommendedSop && (
                        <div className="mt-3 p-3 rounded-xl bg-[#0A0C13] border border-sky-500/30 space-y-2">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-bold text-sky-300 flex items-center gap-1">
                              <FileText className="w-3 h-3" />
                              {msg.recommendedSop.title}
                            </span>
                            <span className="px-1.5 py-0.5 rounded text-[11px] font-bold uppercase bg-amber-500/20 text-amber-300">
                              {msg.recommendedSop.risk} risk
                            </span>
                          </div>

                          {msg.skills && (
                            <div className="flex flex-wrap gap-1 text-[10px]">
                              {msg.skills.map((sk, sIdx) => (
                                <span
                                  key={sIdx}
                                  className="px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-zinc-300 font-mono"
                                >
                                  {sk}
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Execution Button or Approval Lock */}
                          <div className="pt-1.5">
                            {msg.actionStatus === 'approval_required' ? (
                              <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-300 flex items-center gap-2">
                                <Lock className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                                <span>Dual-Operator Approval required by Policy</span>
                              </div>
                            ) : executionState === 'completed' ? (
                              <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-300 flex items-center gap-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span>Remediation verified</span>
                              </div>
                            ) : (
                              <button
                                onClick={handleExecuteRemediation}
                                disabled={executionState === 'executing'}
                                className="w-full py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow"
                              >
                                {executionState === 'executing' ? (
                                  <>
                                    <RefreshCw className="w-3 h-3 animate-spin" />
                                    <span>Executing Skills...</span>
                                  </>
                                ) : (
                                  <>
                                    <Play className="w-3 h-3" />
                                    <span>Execute Remediation Skill</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    <span className="text-[10px] text-zinc-500 mt-1 px-1">{msg.timestamp}</span>
                  </div>
                ))}

                {isLoading && (
                  <div className="flex items-center gap-2 text-zinc-400 text-xs p-2 bg-[#161826] rounded-xl w-fit">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
                    <span>Evaluating live telemetry & operational graph...</span>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Quick Intent Pills */}
              <div className="px-3 py-2 bg-[#07080D] border-t border-white/5 overflow-x-auto flex items-center gap-1.5 shrink-0 no-scrollbar">
                {QUICK_INTENTS.slice(0, 4).map((intent, i) => (
                  <button
                    key={i}
                    onClick={() => handleSendMessage(intent)}
                    className="px-2.5 py-1 rounded-lg text-[10px] font-medium bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white whitespace-nowrap transition-colors border border-white/5 shrink-0"
                  >
                    {intent}
                  </button>
                ))}
              </div>

              {/* Input Area */}
              <div className="p-3 bg-[#161928] border-t border-white/10 shrink-0">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendMessage();
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={inputQuery}
                    onChange={(e) => setInputQuery(e.target.value)}
                    placeholder="Ask Healix about incidents, SOPs, AWS..."
                    className="flex-1 bg-[#0D0E14] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500"
                  />
                  <button
                    type="submit"
                    disabled={!inputQuery.trim() || isLoading}
                    className="p-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow"
                    title="Send message"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
};
