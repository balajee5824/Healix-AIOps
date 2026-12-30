import React, { useState, useRef, useEffect, useMemo } from 'react';
import { copyToClipboard } from '../../lib/clipboard';
import {
  Sparkles,
  X,
  Minus,
  Maximize2,
  Send,
  RotateCcw,
  Loader2,
  Bot,
  User,
  Copy,
  Check,
  Volume2,
  VolumeX,
  Play,
  ChevronDown,
  AlertCircle
} from 'lucide-react';
import { ChatMarkdown } from './ChatMarkdown';

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  model?: string;
  latencyMs?: number;
  isError?: boolean;
  retryQuery?: string;
}

export interface ChatbotIncidentOption {
  id: string;
  title: string;
}

interface GeminiChatbotWidgetProps {
  mode?: 'console' | 'landing';
  variant?: 'floating' | 'drawer';
  tenantName?: string;
  currentModule?: string;
  incidentId?: string;
  incidentTitle?: string;
  availableIncidents?: ChatbotIncidentOption[];
  onSelectIncident?: (incidentId: string) => void;
  onLaunchAgentDemo?: () => void;
  userRole?: string;
  initialOpen?: boolean;
  controlledOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

const CONSOLE_GENERAL_SUGGESTIONS = [
  'Summarize active workspace posture',
  'How blast-radius guardrails work',
  'AWS spend optimization ideas',
  'Kubernetes OOMKilled self-healing',
  'Explain SOP extraction pipeline',
];

const LANDING_SUGGESTIONS = [
  'What does Healix automate?',
  'Which cloud tools integrate?',
  'How do RBAC approvals work?',
  'What compliance reports exist?',
  'How does the SOP hub work?',
];

const STORAGE_KEY_CONSOLE = 'healix_copilot_console_history_v2';
const STORAGE_KEY_LANDING = 'healix_copilot_landing_history_v2';

function buildWelcomeMessage(
  mode: 'console' | 'landing',
  tenantName: string,
  currentModule: string,
  activeIncident?: ChatbotIncidentOption
): ChatMessage {
  if (mode === 'landing') {
    return {
      id: 'welcome',
      sender: 'assistant',
      text: `### Welcome to Healix\n\nAsk anything about the **12 platform modules**, **6 RBAC roles**, **Skills & SOPs Hub**, **integrations**, or **SOC 2 / ISO 27001 / HIPAA / DORA** compliance reporting.\n\nWant to see the autonomous workflow live? Click **Launch Agent Demo** above to step through all 8 stages.`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      model: 'healix-copilot',
    };
  }

  if (activeIncident) {
    return {
      id: 'welcome',
      sender: 'assistant',
      text: `### Welcome to Healix Copilot\n\nI am scoped to **${tenantName}** (${currentModule}).\n- **Selected Incident:** \`${activeIncident.id}\` — ${activeIncident.title}\n- **Tip:** Switch to any incident or **General platform Q&A** using the selector above.\n\nHow can I help investigate, remediate, or review safeguards?`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      model: 'healix-copilot',
    };
  }

  return {
    id: 'welcome',
    sender: 'assistant',
    text: `### Welcome to Healix Copilot\n\nYou are in **General platform Q&A** mode for **${tenantName}** (${currentModule}).\n\nAsk about runbooks, SOP extraction, blast-radius policies, FinOps savings, or select a specific incident from the dropdown above.`,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    model: 'healix-copilot',
  };
}

export const GeminiChatbotWidget: React.FC<GeminiChatbotWidgetProps> = ({
  mode = 'console',
  variant = 'floating',
  tenantName = 'Healix Workspace',
  currentModule = 'Overview',
  incidentId,
  incidentTitle,
  availableIncidents = [],
  onSelectIncident,
  onLaunchAgentDemo,
  userRole = 'Ops Engineer',
  initialOpen = false,
  controlledOpen,
  onOpenChange,
}) => {
  const resolvedMode: 'console' | 'landing' = mode === 'landing' ? 'landing' : 'console';
  const storageKey = resolvedMode === 'landing' ? STORAGE_KEY_LANDING : STORAGE_KEY_CONSOLE;
  const [internalOpen, setInternalOpen] = useState(initialOpen);
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setIsOpen = (next: boolean) => {
    setInternalOpen(next);
    onOpenChange?.(next);
  };
  const [isMinimized, setIsMinimized] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [selectedIncidentId, setSelectedIncidentId] = useState<string>(
    mode === 'landing' ? '' : incidentId || ''
  );

  // Sync external incident prop updates in console mode when provided
  useEffect(() => {
    if (mode === 'console' && incidentId !== undefined) {
      setSelectedIncidentId(incidentId);
    }
  }, [mode, incidentId]);

  const incidentOptions = useMemo<ChatbotIncidentOption[]>(() => {
    if (mode === 'landing') return [];
    const list = [...availableIncidents];
    if (incidentId && !list.some((item) => item.id === incidentId)) {
      list.unshift({
        id: incidentId,
        title: incidentTitle || incidentId,
      });
    }
    return list;
  }, [mode, availableIncidents, incidentId, incidentTitle]);

  const activeIncident = useMemo<ChatbotIncidentOption | undefined>(() => {
    if (mode === 'landing' || !selectedIncidentId) return undefined;
    return (
      incidentOptions.find((item) => item.id === selectedIncidentId) || {
        id: selectedIncidentId,
        title: incidentTitle || selectedIncidentId,
      }
    );
  }, [mode, selectedIncidentId, incidentOptions, incidentTitle]);

  const suggestionChips = useMemo(() => {
    if (mode === 'landing') return LANDING_SUGGESTIONS;
    if (activeIncident) {
      return [
        `Root cause of ${activeIncident.id}`,
        `Remediation plan for ${activeIncident.id}`,
        ...CONSOLE_GENERAL_SUGGESTIONS.slice(1, 4),
      ];
    }
    return CONSOLE_GENERAL_SUGGESTIONS;
  }, [mode, activeIncident]);

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // Ignore storage read error
    }
    return [buildWelcomeMessage(resolvedMode, tenantName, currentModule, activeIncident)];
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const currentModuleRef = useRef<string>(currentModule);

  // Always keep live ref synced to active module/route even while drawer stays open
  useEffect(() => {
    currentModuleRef.current = currentModule;
    setMessages((prev) =>
      prev.map((msg) =>
        msg.id === 'welcome'
          ? buildWelcomeMessage(resolvedMode, tenantName, currentModule, activeIncident)
          : msg
      )
    );
  }, [currentModule, tenantName, resolvedMode, activeIncident?.id, activeIncident?.title]);

  // Sync messages to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(messages));
    } catch {
      // Ignore storage write error
    }
  }, [messages, storageKey]);

  // Auto-scroll on new message
  useEffect(() => {
    if (isOpen && !isMinimized) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, isMinimized]);

  // Focus input when opened & support Escape to close
  useEffect(() => {
    if (!isOpen) return;
    if (!isMinimized) {
      const timer = setTimeout(() => inputRef.current?.focus(), 150);
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          setIsOpen(false);
        }
      };
      window.addEventListener('keydown', onKey);
      return () => {
        clearTimeout(timer);
        window.removeEventListener('keydown', onKey);
      };
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isMinimized]);

  const handleIncidentChange = (nextId: string) => {
    setSelectedIncidentId(nextId);
    onSelectIncident?.(nextId);
  };

  const handleLaunchDemo = () => {
    setIsOpen(false);
    setIsMinimized(false);
    onLaunchAgentDemo?.();
  };

  const handleSendMessage = async (textToSend?: string) => {
    const query = (textToSend || inputMessage).trim();
    if (!query || isLoading) return;

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: query,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMessage]);
    if (!textToSend) setInputMessage('');
    setIsLoading(true);

    const historyPayload = messages
      .filter((m) => m.id !== 'welcome')
      .map((m) => ({
        role: m.sender === 'assistant' ? 'model' : 'user',
        text: m.text,
      }));

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 15000);

    try {
      const requestBody = JSON.stringify({
        message: query,
        history: historyPayload,
        context: {
          mode,
          tenant: mode === 'landing' ? 'Healix Platform' : tenantName,
          module: currentModuleRef.current,
          incidentId: activeIncident?.id || '',
          incidentTitle: activeIncident?.title || '',
          role: mode === 'landing' ? 'Visitor' : userRole,
        },
      });
      let response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: requestBody,
      });

      if (response.status === 401) {
        const { auth } = await import('../../lib/firebase');
        if (auth.currentUser) {
          try {
            const freshToken = await auth.currentUser.getIdToken(true);
            response = await fetch('/api/ai/chat', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${freshToken}`,
              },
              signal: controller.signal,
              body: requestBody,
            });
          } catch {
            // Fall through to inline error handling
          }
        }
      }

      if (response.status === 401) {
        throw new Error('Copilot request could not be authorized right now. Please retry.');
      }

      if (!response.ok) {
        throw new Error(`Copilot backend returned HTTP ${response.status}`);
      }

      const data = await response.json();
      const assistantMessage: ChatMessage = {
        id: `assistant-${Date.now()}`,
        sender: 'assistant',
        text: data.reply || 'Analysis completed with no additional telemetry warnings.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        model: 'healix-copilot',
        latencyMs: data.latencyMs,
      };

      setMessages((prev) => [...prev, assistantMessage]);

      if (soundEnabled) {
        playNotificationBeep();
      }
    } catch (err: any) {
      const isTimeout = err?.name === 'AbortError';
      const detail = isTimeout
        ? 'The Copilot request timed out after 15 seconds.'
        : err?.message || 'Unable to reach the Healix Copilot backend.';
      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-err-${Date.now()}`,
          sender: 'assistant',
          text: `**Request failed** — ${detail}\n\nYour current context (\`${currentModuleRef.current}\`) is preserved. Click **Retry** below to try again.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          model: 'error',
          isError: true,
          retryQuery: query,
        },
      ]);
    } finally {
      window.clearTimeout(timeoutId);
      setIsLoading(false);
    }
  };

  const handleClearHistory = () => {
    const initial = [buildWelcomeMessage(resolvedMode, tenantName, currentModule, activeIncident)];
    setMessages(initial);
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // ignore
    }
  };

  const handleCopyMessage = (id: string, text: string) => {
    void copyToClipboard(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSendMessage();
    }
  };

  const playNotificationBeep = () => {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
      osc.onended = () => {
        void ctx.close().catch(() => {});
      };
    } catch {
      // ignore
    }
  };

  const isDrawer = variant === 'drawer';

  return (
    <>
      {/* Floating Launcher Button (shown in floating console & landing modes) */}
      {!isDrawer && !isOpen && (
        <div
          className={`fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] right-3 z-[9999] flex flex-col items-end group ${
            mode === 'console' ? 'md:bottom-4 md:right-4' : 'md:bottom-5 sm:right-5'
          }`}
        >
          <button
            type="button"
            id="healix-chatbot-launcher"
            onClick={() => {
              setIsOpen(true);
              setIsMinimized(false);
            }}
            aria-label={mode === 'landing' ? 'Ask Healix about the platform' : 'Open Healix Copilot'}
            className={`relative flex items-center gap-2.5 w-11 sm:w-auto justify-center rounded-2xl font-medium transition-all cursor-pointer ${
              mode === 'console'
                ? 'h-11 sm:px-3.5 bg-[var(--hx-surface-raised)] hover:bg-[var(--hx-surface)] text-[var(--hx-text-primary)] border border-[var(--border-brand)]'
                : 'h-12 sm:px-4 bg-[#07080D] hover:bg-[#0D101A] text-white'
            }`}
            style={
              mode === 'console'
                ? {
                    boxShadow:
                      '-4px 0 18px -6px rgba(245, 158, 11, 0.35), 4px 0 22px -6px rgba(24, 184, 230, 0.50), var(--hx-shadow-card)',
                  }
                : {
                    border: '1px solid rgba(147, 197, 253, 0.48)',
                    boxShadow:
                      '-6px 0 18px -4px rgba(245, 158, 11, 0.48), 6px 0 22px -4px rgba(37, 99, 235, 0.65), 0 12px 32px rgba(0, 0, 0, 0.65)',
                  }
            }
          >
            <div className="w-7 h-7 rounded-xl bg-[#18B8E6]/15 border border-[#18B8E6]/40 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-[#18B8E6]" />
            </div>
            <div className="hidden sm:flex flex-col text-left">
              <span className="text-[12px] font-semibold tracking-tight leading-none whitespace-nowrap">
                {mode === 'landing' ? 'Ask Healix' : 'Healix AI Copilot'}
              </span>
              <span
                className={`text-[10px] font-mono leading-none mt-1 whitespace-nowrap max-w-[140px] truncate ${
                  mode === 'console' ? 'text-[var(--hx-text-muted)]' : 'text-zinc-400'
                }`}
              >
                {mode === 'landing'
                  ? 'Product Q&A'
                  : activeIncident
                  ? activeIncident.id
                  : currentModule || 'Overview'}
              </span>
            </div>
          </button>
        </div>
      )}

      {/* Subtle backdrop when drawer is open (mobile only so desktop sidebar stays clickable) */}
      {isDrawer && isOpen && (
        <div
          aria-hidden="true"
          onClick={() => setIsOpen(false)}
          className="lg:hidden fixed inset-0 top-16 bg-black/45 backdrop-blur-[1px] z-[9990]"
        />
      )}

      {/* Chat Window (Right Slide-Over Drawer in Console Mode | Floating Dialog on Landing Page) */}
      {isOpen && (
        <div
          id="healix-chatbot-window"
          role="dialog"
          aria-label="Healix Copilot Chat"
          className={`fixed transition-all duration-200 z-[9999] shadow-2xl flex flex-col overflow-hidden border bg-[#07080D] text-white ${
            isDrawer
              ? isExpanded
                ? 'top-16 bottom-0 right-0 left-0 lg:left-[88px] border-l border-white/[0.12]'
                : 'top-16 bottom-0 right-0 w-full sm:w-[440px] border-l border-white/[0.12]'
              : isMinimized
              ? 'bottom-[max(5rem,calc(4.5rem+env(safe-area-inset-bottom,0px)))] md:bottom-5 right-4 sm:right-5 w-80 max-w-[calc(100vw-32px)] h-14 rounded-2xl border-white/[0.12]'
              : isExpanded
              ? 'inset-2 sm:inset-6 rounded-2xl border-white/[0.12]'
              : 'bottom-[max(1rem,env(safe-area-inset-bottom,0px))] right-3 sm:bottom-6 sm:right-6 w-[calc(100vw-24px)] sm:w-[440px] h-[min(620px,calc(100dvh-5.5rem))] max-h-[86dvh] rounded-2xl border-white/[0.12]'
          }`}
        >
          {/* Header Bar */}
          <div className="flex items-center justify-between px-4 py-3 bg-[#0B0D14] border-b border-white/[0.08] shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative w-8 h-8 rounded-lg bg-gradient-to-br from-amber-400/75 via-white/20 to-sky-400/80 p-[1px] shrink-0">
                <div className="w-full h-full rounded-[7px] bg-[#07080D] flex items-center justify-center">
                  <Sparkles className="w-4 h-4 text-sky-400" />
                </div>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-white truncate">
                    {mode === 'landing' ? 'Healix Guide' : 'Healix Copilot'}
                  </span>
                  <span className="text-[11px] font-mono text-sky-400 shrink-0">
                    {mode === 'landing' ? 'Q&A' : 'SRE'}
                  </span>
                </div>
                {!isMinimized && (
                  <p id="copilot-live-module-subtitle" className="text-[11px] text-zinc-400 font-mono truncate">
                    {mode === 'landing' ? 'Platform Capabilities & Demo' : `${tenantName} · ${currentModule}`}
                  </p>
                )}
              </div>
            </div>

            {/* Window Controls */}
            <div className="flex items-center gap-1 shrink-0 text-zinc-400">
              {!isMinimized && (
                <>
                  <button
                    type="button"
                    onClick={() => setSoundEnabled(!soundEnabled)}
                    title={soundEnabled ? 'Mute chimes' : 'Enable audio chimes'}
                    aria-label={soundEnabled ? 'Mute chimes' : 'Enable audio chimes'}
                    className="p-1.5 hover:text-white rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
                  >
                    {soundEnabled ? <Volume2 className="w-4 h-4 text-sky-400" /> : <VolumeX className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={handleClearHistory}
                    title="Reset conversation"
                    aria-label="Reset conversation"
                    className="p-1.5 hover:text-white rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsExpanded(!isExpanded)}
                    title={isExpanded ? 'Restore size' : 'Expand full screen'}
                    aria-label={isExpanded ? 'Restore chat size' : 'Expand chat full screen'}
                    className="hidden sm:block p-1.5 hover:text-white rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setIsMinimized(!isMinimized)}
                title={isMinimized ? 'Expand' : 'Minimize'}
                aria-label={isMinimized ? 'Expand chat window' : 'Minimize chat window'}
                className="p-1.5 hover:text-white rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Close chat"
                aria-label="Close chat window"
                className="p-1.5 hover:text-rose-400 rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Context Bar (Console: Live module + Incident selector | Landing: Launch AI Agent Demo CTA) */}
          {!isMinimized && mode === 'console' && (
            <div className="px-4 py-2 bg-[#05060A] border-b border-white/[0.07] space-y-2 shrink-0">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1.5 text-zinc-400 shrink-0">
                  <AlertCircle className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                  <span>Context:</span>
                  <span
                    id="copilot-context-module-label"
                    className="font-mono font-semibold text-sky-300 truncate max-w-[200px]"
                    title={currentModule}
                  >
                    {currentModule}
                  </span>
                </div>
                <span className="text-[10px] font-mono text-zinc-500 shrink-0">Live route</span>
              </div>
              <div className="relative w-full">
                <select
                  aria-label="Select incident context"
                  value={selectedIncidentId}
                  onChange={(e) => handleIncidentChange(e.target.value)}
                  className="w-full appearance-none bg-[#0D0E14] border border-white/[0.1] rounded-lg pl-2.5 pr-7 py-1 text-[11px] text-zinc-200 focus:outline-none focus:border-sky-400/60 cursor-pointer truncate"
                >
                  <option value="">General platform Q&amp;A</option>
                  {incidentOptions.map((inc) => (
                    <option key={inc.id} value={inc.id}>
                      {inc.id} — {inc.title}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-zinc-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          )}

          {!isMinimized && mode === 'landing' && onLaunchAgentDemo && (
            <div className="px-4 py-2 bg-[#05060A] border-b border-white/[0.07] flex items-center justify-between gap-3 shrink-0">
              <span className="text-[11px] text-zinc-400 truncate">
                See the 8-stage autonomous workflow live
              </span>
              <button
                type="button"
                id="chatbot-launch-agent-demo"
                onClick={handleLaunchDemo}
                className="h-7 px-3 rounded-lg text-[11px] font-medium bg-[#006CFF] hover:bg-[#2563EB] text-white flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Play className="w-3 h-3" />
                <span>Launch Agent Demo</span>
              </button>
            </div>
          )}

          {/* Body Content */}
          {!isMinimized && (
            <>
              {/* Message List */}
              <div className="flex-1 p-4 overflow-y-auto space-y-4 text-sm selection:bg-[#006CFF]/35">
                {messages.map((msg) => {
                  const isUser = msg.sender === 'user';
                  return (
                    <div
                      key={msg.id}
                      className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                    >
                      {!isUser && (
                        <div className="w-7 h-7 rounded-lg bg-[#006CFF]/15 border border-sky-400/30 flex items-center justify-center shrink-0 mt-0.5">
                          <Bot className="w-4 h-4 text-sky-400" />
                        </div>
                      )}

                      <div
                        className={`max-w-[85%] rounded-xl p-3.5 relative group ${
                          isUser
                            ? 'bg-[#0D1A38] border border-sky-400/35 text-white'
                            : 'bg-[#0D0E14] border border-white/[0.08] text-zinc-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 text-[11px] text-zinc-400 mb-1">
                          <span className="font-medium text-zinc-300">
                            {isUser ? 'You' : mode === 'landing' ? 'Healix Guide' : 'Healix Copilot'}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {msg.latencyMs && (
                              <span className="font-mono text-sky-400 text-[11px] tabular-nums">
                                {msg.latencyMs}ms
                              </span>
                            )}
                            <span className="text-[10px] opacity-70 font-mono tabular-nums">{msg.timestamp}</span>
                            <button
                              type="button"
                              onClick={() => handleCopyMessage(msg.id, msg.text)}
                              title="Copy text"
                              aria-label="Copy message text"
                              className="opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity p-0.5 hover:text-white cursor-pointer"
                            >
                              {copiedId === msg.id ? (
                                <Check className="w-3 h-3 text-emerald-400" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        </div>

                        <ChatMarkdown content={msg.text} />

                        {msg.isError && msg.retryQuery && (
                          <div className="mt-2.5 pt-2 border-t border-rose-500/30 flex items-center justify-end">
                            <button
                              type="button"
                              onClick={() => void handleSendMessage(msg.retryQuery)}
                              disabled={isLoading}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/50 text-rose-200 text-xs font-medium cursor-pointer disabled:opacity-50"
                            >
                              <RotateCcw className="w-3 h-3" aria-hidden="true" />
                              <span>Retry</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {isUser && (
                        <div className="w-7 h-7 rounded-lg bg-white/[0.06] border border-white/[0.12] flex items-center justify-center shrink-0 mt-0.5">
                          <User className="w-4 h-4 text-zinc-300" />
                        </div>
                      )}
                    </div>
                  );
                })}

                {isLoading && (
                  <div className="flex gap-3 justify-start items-center">
                    <div className="w-7 h-7 rounded-lg bg-[#006CFF]/15 border border-sky-400/30 flex items-center justify-center shrink-0">
                      <Sparkles className="w-4 h-4 text-sky-400" />
                    </div>
                    <div className="p-3 rounded-xl bg-[#0D0E14] border border-white/[0.08] text-xs text-zinc-400 flex items-center gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
                      <span>{mode === 'landing' ? 'Drafting answer…' : 'Analyzing telemetry…'}</span>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Quick Suggestion Prompts */}
              <div className="px-3 py-2 bg-[#05060A] border-t border-white/[0.07] flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
                <span className="text-[11px] font-medium text-zinc-500 shrink-0 pl-1">
                  Prompts:
                </span>
                {suggestionChips.map((chip, idx) => (
                  <button
                    type="button"
                    key={idx}
                    onClick={() => void handleSendMessage(chip)}
                    disabled={isLoading}
                    className="text-xs px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] text-zinc-300 hover:text-white border border-white/[0.08] whitespace-nowrap transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {chip}
                  </button>
                ))}
              </div>

              {/* Input Area */}
              <div className="p-3 bg-[#0B0D14] border-t border-white/[0.08] shrink-0">
                <div className="relative flex items-center bg-[#0D0E14] border border-white/[0.12] focus-within:border-sky-400/60 rounded-xl px-3 py-2 transition-colors">
                  <textarea
                    ref={inputRef}
                    rows={1}
                    value={inputMessage}
                    onChange={(e) => setInputMessage(e.target.value)}
                    onKeyDown={handleKeyDown}
                    aria-label="Message Healix Copilot"
                    placeholder={
                      mode === 'landing'
                        ? 'Ask about modules, connectors, or security…'
                        : 'Ask Healix Copilot to diagnose or draft a runbook…'
                    }
                    disabled={isLoading}
                    className="flex-1 bg-transparent text-sm text-white placeholder-zinc-500 outline-none resize-none max-h-32 min-h-[24px] py-0.5 leading-relaxed selection:bg-[#006CFF]/35"
                  />
                  <button
                    type="button"
                    id="healix-chatbot-send"
                    onClick={() => void handleSendMessage()}
                    disabled={!inputMessage.trim() || isLoading}
                    aria-label="Send message"
                    className="ml-2 h-8 w-8 rounded-lg bg-white text-black hover:bg-zinc-200 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer flex items-center justify-center shrink-0"
                    title="Send (Enter)"
                  >
                    {isLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-between text-[11px] text-zinc-500 mt-1.5 px-1">
                  <span>Enter to send · Shift+Enter for newline</span>
                  <span className="font-mono text-zinc-400">
                    {mode === 'landing' ? 'Healix Platform' : 'Autonomous Ops'}
                  </span>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
};
