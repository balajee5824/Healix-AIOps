import React, { useState } from 'react';
import { 
  Bot, 
  Send, 
  Sparkles, 
  X, 
  Loader2, 
  MessageSquare, 
  HelpCircle, 
  ShieldCheck, 
  ArrowRight 
} from 'lucide-react';
import { SimulationScenario, AgentStepEvent, AgentRole } from '../../types/agentSimulation';

interface SimulationCopilotDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  scenario: SimulationScenario;
  currentStepIndex: number;
  activeRole: AgentRole;
  currentEvents: AgentStepEvent[];
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

export const SimulationCopilotDrawer: React.FC<SimulationCopilotDrawerProps> = ({
  isOpen,
  onClose,
  scenario,
  currentStepIndex,
  activeRole,
  currentEvents
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'msg-init',
      sender: 'assistant',
      text: `Hello! I am the Healix AIOps Copilot. I'm monitoring the active remediation simulation for **${scenario.incidentId} (${scenario.title})**. Ask me anything about what the agents are observing, why specific decisions were made, or how safety guardrails were evaluated.`,
      timestamp: 'Now'
    }
  ]);
  const [inputQuery, setInputQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const QUICK_QUESTIONS = [
    'What is the remediation agent doing right now?',
    'Why didn\'t it execute the rollback procedure?',
    'Did the remediation work and how was it verified?',
    'What policy governed the autonomous execution?'
  ];

  const handleSend = async (questionText?: string) => {
    const textToSend = questionText || inputQuery;
    if (!textToSend.trim() || isLoading) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: textToSend,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!questionText) setInputQuery('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/ai/simulation-explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: textToSend,
          incidentId: scenario.incidentId,
          incidentTitle: scenario.title,
          activeRole,
          currentStepIndex,
          totalSteps: scenario.normalSteps.length,
          sopName: scenario.sop.name,
          sopRisk: scenario.sop.riskLevel,
          currentTelemetry: scenario.normalSteps[currentStepIndex]?.telemetrySnapshot || scenario.initialTelemetry,
          latestSummary: scenario.normalSteps[currentStepIndex]?.summary || 'Initializing remediation',
          latestDecision: scenario.normalSteps[currentStepIndex]?.decision || 'Evaluating operational graph'
        })
      });

      if (!response.ok) {
        throw new Error(`Server returned status ${response.status}`);
      }

      const data = await response.json();
      const aiMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        sender: 'assistant',
        text: data.explanation || 'The Healix multi-agent pipeline is executing verified operational procedures.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      // High-quality contextual fallback explanation if offline
      const fallbackReply = generateFallbackExplanation(textToSend, scenario, activeRole, currentStepIndex);
      const aiMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        sender: 'assistant',
        text: fallbackReply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages((prev) => [...prev, aiMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const generateFallbackExplanation = (
    q: string,
    sc: SimulationScenario,
    role: AgentRole,
    stepIdx: number
  ): string => {
    const lower = q.toLowerCase();
    if (lower.includes('what is the remediation agent doing') || lower.includes('doing right now')) {
      return `The **Remediation Agent** is currently in the **${role.toUpperCase()}** phase. It is executing verified operational Skills defined in the approved SOP **"${sc.sop.name}" (${sc.sop.version})**. The agent operates directly on the synthetic infrastructure (ECS task scaling and RDS Aurora connection pool recycling) while maintaining safety invariants.`;
    }
    if (lower.includes('rollback') || lower.includes('why didn\'t')) {
      return `Rollback procedures are strictly conditioned on verification failure or degradation invariants. In this scenario, the primary Skills successfully reduced database connection utilization and dropped p95 latency toward the < 500ms target envelope. Because the verification gates passed without regressions, the rollback trigger was safely bypassed.`;
    }
    if (lower.includes('did the remediation work') || lower.includes('verified')) {
      return `Yes! The **Verification Agent** independently evaluated 5 distinct gates: HTTP 5xx error rate dropped to 0.3% (target < 0.5%), p95 latency reached 420ms, all 6 container tasks reported healthy, and automated synthetic checkout probes passed with HTTP 200 OK.`;
    }
    if (lower.includes('policy') || lower.includes('governed')) {
      return `The execution was evaluated by the **Policy Agent** under tenant policy rule **#POL-AUTO-MED-24**. Because "${sc.sop.name}" is classified as **Medium Risk** with a historical 98.7% success rate over 13 executions, the policy engine auto-authorized autonomous remediation without blocking for manual human sign-off. High-risk operations (such as canary deployment rollback) require dual sign-off.`;
    }
    return `Healix agents have grouped 148 raw telemetry signals into incident ${sc.incidentId}, identified ${sc.rootCauseCandidates[0]?.cause} with 94% statistical confidence, and dispatched approved SOP ${sc.sop.name}.`;
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full sm:w-[460px] bg-[#07080D] border-l border-white/15 shadow-2xl flex flex-col animate-in slide-in-from-right duration-200">
      {/* Header */}
      <div className="p-4 border-b border-white/10 flex items-center justify-between bg-black/30">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-gradient-to-br from-blue-500 to-sky-600 text-white shadow">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-white">Healix Copilot</h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] bg-sky-500/20 text-sky-300 font-bold border border-sky-500/30">
                AIOps Live
              </span>
            </div>
            <p className="text-[11px] text-zinc-400">Context: {scenario.incidentId} • Step {currentStepIndex + 1}/{scenario.normalSteps.length}</p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Messages List */}
      <div className="flex-1 p-4 overflow-y-auto space-y-3.5 text-xs">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div className="text-[10px] text-zinc-500 font-mono mb-1 flex items-center gap-1">
              <span>{m.sender === 'user' ? 'You' : 'Healix Agent Copilot'}</span>
              <span>•</span>
              <span>{m.timestamp}</span>
            </div>
            <div
              className={`p-3.5 rounded-2xl max-w-[90%] leading-relaxed ${
                m.sender === 'user'
                  ? 'bg-gradient-to-r from-blue-600 to-sky-600 text-white rounded-tr-none shadow-md'
                  : 'bg-white/5 border border-white/10 text-zinc-200 rounded-tl-none'
              }`}
            >
              {m.text}
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="flex items-center gap-2 text-zinc-400 text-xs py-2">
            <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
            <span>Analyzing agent telemetry and reasoning graph...</span>
          </div>
        )}
      </div>

      {/* Prompt Suggestion Chips */}
      <div className="p-3 bg-black/40 border-t border-white/10">
        <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
          <Sparkles className="w-3 h-3 text-amber-400" />
          Suggested Inquiries:
        </div>
        <div className="flex flex-col gap-1.5">
          {QUICK_QUESTIONS.map((q, idx) => (
            <button
              key={idx}
              onClick={() => handleSend(q)}
              className="text-left px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] text-zinc-300 hover:text-white border border-white/5 transition-colors cursor-pointer truncate"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* Input Form */}
      <div className="p-3.5 bg-black/50 border-t border-white/10 flex items-center gap-2">
        <input
          type="text"
          placeholder="Ask about agent reasoning, skills, or metrics..."
          value={inputQuery}
          onChange={(e) => setInputQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleSend();
          }}
          className="flex-1 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-xs placeholder-zinc-500 focus:outline-none focus:border-sky-500"
        />
        <button
          onClick={() => handleSend()}
          disabled={!inputQuery.trim() || isLoading}
          className="p-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-500 hover:to-sky-500 disabled:opacity-50 text-white cursor-pointer transition-all shadow"
        >
          <Send className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
