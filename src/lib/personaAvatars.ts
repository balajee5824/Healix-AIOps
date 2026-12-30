import { UserRole } from '../types';
import superAdminImg from '../assets/images/persona_super_admin_1798626035292.jpg';
import tenantAdminImg from '../assets/images/persona_tenant_admin_1798626033984.jpg';
import opsEngineerImg from '../assets/images/persona_ops_engineer_1798626035678.jpg';
import approverImg from '../assets/images/persona_approver_1798626034802.jpg';
import auditorImg from '../assets/images/persona_auditor_1798626034351.jpg';
import viewerImg from '../assets/images/persona_viewer_1798626035634.jpg';

export interface PersonaAvatarMeta {
  role: UserRole;
  imageUrl: string;
  personaName: string;
  displayName: string;
  title: string;
  department: string;
  initials: string;
  accentHex: string;
  gradientClass: string;
}

export const PERSONA_AVATAR_MAP: Record<UserRole, PersonaAvatarMeta> = {
  super_admin: {
    role: 'super_admin',
    imageUrl: superAdminImg,
    personaName: 'Marcus Vance',
    displayName: 'Marcus Vance',
    title: 'Global Platform Architect',
    department: 'Global Infrastructure & Security',
    initials: 'MV',
    accentHex: '#F59E0B',
    gradientClass: 'from-amber-500 to-sky-500',
  },
  tenant_admin: {
    role: 'tenant_admin',
    imageUrl: tenantAdminImg,
    personaName: 'Priya Nair',
    displayName: 'Priya Nair',
    title: 'Operations Manager',
    department: 'Enterprise Cloud Operations',
    initials: 'PN',
    accentHex: '#18B8E6',
    gradientClass: 'from-sky-500 to-indigo-500',
  },
  ops_engineer: {
    role: 'ops_engineer',
    imageUrl: opsEngineerImg,
    personaName: 'Daniel Park',
    displayName: 'Daniel Park',
    title: 'Senior SRE Engineer',
    department: 'Site Reliability Engineering',
    initials: 'DP',
    accentHex: '#10B981',
    gradientClass: 'from-emerald-500 to-cyan-500',
  },
  approver: {
    role: 'approver',
    imageUrl: approverImg,
    personaName: 'Amara Brooks',
    displayName: 'Amara Brooks',
    title: 'Principal Change Gatekeeper',
    department: 'Production Governance',
    initials: 'AB',
    accentHex: '#F59E0B',
    gradientClass: 'from-amber-500 to-violet-500',
  },
  auditor: {
    role: 'auditor',
    imageUrl: auditorImg,
    personaName: 'Elena Novak',
    displayName: 'Elena Novak',
    title: 'Compliance & Audit Officer',
    department: 'Risk & Compliance',
    initials: 'EN',
    accentHex: '#A78BFA',
    gradientClass: 'from-violet-500 to-sky-500',
  },
  viewer: {
    role: 'viewer',
    imageUrl: viewerImg,
    personaName: 'Mateo Silva',
    displayName: 'Mateo Silva',
    title: 'Reliability Analyst',
    department: 'Service Intelligence',
    initials: 'MS',
    accentHex: '#94A3B8',
    gradientClass: 'from-slate-500 to-sky-500',
  },
};

export function getPersonaAvatarMeta(role?: UserRole | null): PersonaAvatarMeta {
  return PERSONA_AVATAR_MAP[role || 'viewer'] || PERSONA_AVATAR_MAP.viewer;
}

const ENGINEER_AVATAR_BY_ID: Record<string, string> = {
  'eng-1': tenantAdminImg,
  'eng-2': viewerImg,
  'eng-3': opsEngineerImg,
  'eng-4': auditorImg,
  'eng-5': superAdminImg,
  'eng-6': approverImg,
};

export function getEngineerAvatarUrl(engineerId?: string, roleText?: string): string | undefined {
  if (engineerId && ENGINEER_AVATAR_BY_ID[engineerId]) {
    return ENGINEER_AVATAR_BY_ID[engineerId];
  }
  if (!roleText) return undefined;
  const r = roleText.toLowerCase();
  if (r.includes('security') || r.includes('audit') || r.includes('compliance')) return auditorImg;
  if (r.includes('lead') || r.includes('manager') || r.includes('director')) return tenantAdminImg;
  if (r.includes('principal') || r.includes('architect')) return superAdminImg;
  if (r.includes('approv') || r.includes('govern')) return approverImg;
  return opsEngineerImg;
}

export function resolveAvatarSrc(
  role?: UserRole | null,
  customPhotoUrl?: string | null,
  engineerId?: string
): string {
  if (customPhotoUrl && customPhotoUrl.trim().length > 0) {
    return customPhotoUrl;
  }
  if (engineerId && ENGINEER_AVATAR_BY_ID[engineerId]) {
    return ENGINEER_AVATAR_BY_ID[engineerId];
  }
  return getPersonaAvatarMeta(role).imageUrl;
}
