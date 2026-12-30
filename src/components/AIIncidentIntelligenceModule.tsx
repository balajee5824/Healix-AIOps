import React, { useState } from 'react';
import { 
  Bot, 
  Cpu, 
  Zap, 
  Layers, 
  Database, 
  DollarSign, 
  Sliders, 
  Activity, 
  Radio, 
  CheckCircle2, 
  AlertTriangle,
  Compass,
  ArrowRight
} from 'lucide-react';
import { ModuleId } from '../types';
import { AIOverviewTab } from './ai_router/AIOverviewTab';
import { IncidentIntelligenceTab } from './ai_router/IncidentIntelligenceTab';
import { ModelRouterTestBenchTab } from './ai_router/ModelRouterTestBenchTab';
import { AlertStormTab } from './ai_router/AlertStormTab';
import { IncidentMemoryTab } from './ai_router/IncidentMemoryTab';
import { AICostOptimizationTab } from './ai_router/AICostOptimizationTab';
import { ContextCompressionTab } from './ai_router/ContextCompressionTab';
import { AIRouterConfigTab } from './ai_router/AIRouterConfigTab';

interface AIIncidentIntelligenceModuleProps {
  onNavigateToModule?: (moduleId: ModuleId) => void;
  embedded?: boolean;
  tenantId?: string;
}

type TabType = 
  | 'overview' 
  | 'intelligence' 
  | 'router' 
  | 'storm' 
  | 'memory' 
  | 'cost' 
  | 'compression' 
  | 'config';

export const AIIncidentIntelligenceModule: React.FC<AIIncidentIntelligenceModuleProps> = ({
  onNavigateToModule,
  embedded = false,
  tenantId = 'tenant-global-fintech',
}) => {
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [selectedIncidentId, setSelectedIncidentId] = useState<string>('inc-diag-checkout-01');

  const handleSelectIncidentFromOverview = (incId: string) => {
    setSelectedIncidentId(incId);
    setActiveTab('intelligence');
  };

  const tabs: { id: TabType; label: string; icon: React.ComponentType<{ className?: string }>; liveDot?: boolean }[] = [
    { id: 'overview', label: 'AI Overview', icon: Activity },
    { id: 'intelligence', label: 'Live Intelligence', icon: Bot, liveDot: true },
    { id: 'router', label: 'Model Router', icon: Sliders },
    { id: 'storm', label: 'Alert Storm', icon: Radio },
    { id: 'memory', label: 'Memory', icon: Database },
    { id: 'cost', label: 'Token Cost', icon: DollarSign },
    { id: 'compression', label: 'Compression', icon: Layers },
    { id: 'config', label: 'Config', icon: Cpu },
  ];

  return (
    <div className="space-y-5">
      {/* Module Title & Quick Actions (hidden when embedded inside Incidents & Correlation) */}
      {!embedded && (
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <Bot className="w-4 h-4 text-[#38BDF8]" />
              <span className="font-medium text-sky-300">Autonomous AI Telemetry</span>
              <span className="text-zinc-600">·</span>
              <span>SLM-First Architecture</span>
            </div>
            <h1 className="text-2xl font-semibold text-white tracking-tight">
              AI Incident Intelligence & Model Router
            </h1>
            <p className="text-sm text-zinc-400 max-w-3xl leading-relaxed">
              Routes repetitive triage to low-latency Small Language Models and escalates multi-service causal reasoning to flagship reasoning models.
            </p>
          </div>

          {onNavigateToModule && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                onClick={() => onNavigateToModule('correlation')}
                className="h-9 px-3.5 bg-[#07080D] hover:bg-[#0B0D14] text-zinc-200 text-xs font-medium rounded-lg border border-white/[0.08] transition-colors flex items-center gap-2 cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5 text-blue-400" />
                <span>Incident Correlation</span>
              </button>
              <button
                onClick={() => onNavigateToModule('remediation')}
                className="h-9 px-3.5 bg-[#07080D] hover:bg-[#0B0D14] text-zinc-200 text-xs font-medium rounded-lg border border-white/[0.08] transition-colors flex items-center gap-2 cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                <span>Remediation Engine</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Sub-Navigation Tabs Bar — wraps cleanly with zero clipping across all desktop widths */}
      <div className="flex flex-wrap items-center gap-1.5 pb-2.5 border-b border-white/[0.08] text-xs font-medium">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`h-8 px-3 rounded-lg transition-colors flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'bg-white/[0.08] text-white border border-sky-400/35 font-semibold'
                  : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04] border border-transparent'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {tab.liveDot && (
                <span className="w-1.5 h-1.5 rounded-full bg-rose-400" title="Live telemetry" />
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Content Renderer */}
      <div className="transition-opacity duration-150">
        {activeTab === 'overview' && (
          <AIOverviewTab 
            tenantId={tenantId}
            onSelectTab={(tabId) => setActiveTab(tabId as TabType)}
            onSelectIncident={handleSelectIncidentFromOverview}
          />
        )}

        {activeTab === 'intelligence' && (
          <IncidentIntelligenceTab 
            selectedIncidentId={selectedIncidentId}
            onNavigateToMemory={() => setActiveTab('memory')}
            onNavigateToCompression={() => setActiveTab('compression')}
          />
        )}

        {activeTab === 'router' && (
          <ModelRouterTestBenchTab tenantId={tenantId} />
        )}

        {activeTab === 'storm' && (
          <AlertStormTab />
        )}

        {activeTab === 'memory' && (
          <IncidentMemoryTab />
        )}

        {activeTab === 'cost' && (
          <AICostOptimizationTab tenantId={tenantId} />
        )}

        {activeTab === 'compression' && (
          <ContextCompressionTab />
        )}

        {activeTab === 'config' && (
          <AIRouterConfigTab tenantId={tenantId} />
        )}
      </div>
    </div>
  );
};
