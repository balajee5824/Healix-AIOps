import { ModuleAction, ModuleId, UserRole } from '../types';

export type DashboardWidgetId =
  | 'kpis'
  | 'analytics_charts'
  | 'fleet_telemetry'
  | 'top_agents'
  | 'active_incidents'
  | 'monitoring_layers'
  | 'onboarding_widget';

export interface PersonaTourStep {
  id: string;
  number: number;
  eyebrow: string;
  title: string;
  summary: string;
  highlights: string[];
  valueLine: string;
  targetModule?: ModuleId;
  targetSelector?: string;
  interactiveAction?: 'open_command_palette' | 'explore_modules' | 'open_onboarding';
  interactiveLabel?: string;
}

export interface OnboardingChecklistItem {
  id: string;
  title: string;
  description: string;
  estimatedMinutes: number;
  targetModule: ModuleId;
  tip: string;
}

export interface OnboardingResource {
  id: string;
  title: string;
  category: 'walkthrough' | 'guide' | 'cheatsheet' | 'playbook';
  duration: string;
  summary: string;
  targetModule: ModuleId;
  tags: string[];
}

export interface PersonaConfig {
  role: UserRole;
  personaLabel: string;
  personaTagline: string;
  accentHex: string;
  defaultLandingModule: ModuleId;
  autoLaunchTour: boolean;
  allowedModules: ModuleId[];
  moduleActions: Partial<Record<ModuleId, ModuleAction[]>>;
  visibleDashboardWidgets: Record<DashboardWidgetId, boolean>;
  canApproveHighRisk: boolean;
  canManageTenants: boolean;
  canManageUsers: boolean;
  canViewAuditLogs: boolean;
  checklist: OnboardingChecklistItem[];
  tourSteps: PersonaTourStep[];
  resources: OnboardingResource[];
  contextualTip: {
    id: string;
    title: string;
    message: string;
    ctaLabel: string;
    targetModule: ModuleId;
  };
  updatedAt: string;
}

export interface UserOnboardingProgress {
  completedTourByRole: Partial<Record<UserRole, string>>;
  completedChecklistIds: Record<string, string[]>; // keyed by role
  dismissedTipIds: string[];
  tourReplayCount: number;
}
