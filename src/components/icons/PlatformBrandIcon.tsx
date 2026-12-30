import React, { useEffect, useState } from 'react';
import { LiveFlowInputSource } from '../../lib/decisionEngine';

export type PlatformServiceIconId =
  | LiveFlowInputSource
  | 'kubernetes'
  | 'rds_postgres'
  | 'nginx_ingress'
  | 'ingress'
  | 'storage_san'
  | 'slack'
  | 'servicenow'
  | 'aws_sns'
  | 'ai_model'
  | 'generic_service';

interface PlatformBrandIconProps {
  id: PlatformServiceIconId;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function inferServicePlatformIcon(service: string, layer?: string): PlatformServiceIconId {
  const s = service.toLowerCase();
  if (s.includes('rds') || s.includes('postgres') || s.includes('aurora') || s.includes('sql') || s.includes('db')) {
    return 'rds_postgres';
  }
  if (s.includes('eks') || s.includes('k8s') || s.includes('kube') || s.includes('pod') || s.includes('cluster') || layer === 'kubernetes') {
    return 'kubernetes';
  }
  if (s.includes('esxi') || s.includes('vcenter') || s.includes('vsphere') || s.includes('hypervisor') || layer === 'virtualization') {
    return 'vcenter';
  }
  if (s.includes('san') || s.includes('lun') || s.includes('netapp') || s.includes('storage')) {
    return 'storage_san';
  }
  if (s.includes('bedrock') || s.includes('gemini') || s.includes('llm') || s.includes('model') || layer === 'ai_llm') {
    return 'ai_model';
  }
  if (s.includes('ingress') || s.includes('checkout') || s.includes('api') || s.includes('gateway') || s.includes('edge')) {
    return 'ingress';
  }
  return 'generic_service';
}

export const PLATFORM_ICON_STYLE: Record<
  PlatformServiceIconId,
  {
    bg: string;
    border: string;
    accent: string;
    label: string;
    cdnUrl?: string;
    secondaryCdnUrl?: string;
    pairedAwsUrl?: string;
    pairedAwsLabel?: string;
    roundedAsset?: boolean;
  }
> = {
  // 1. Simple Icons CDN (CC0-licensed)
  pagerduty: {
    bg: 'bg-[#06AC38]/12',
    border: 'border-[#06AC38]/35',
    accent: '#06AC38',
    label: 'PagerDuty',
    cdnUrl: 'https://cdn.simpleicons.org/pagerduty/06AC38',
  },
  prometheus: {
    bg: 'bg-[#E6522C]/12',
    border: 'border-[#E6522C]/35',
    accent: '#E6522C',
    label: 'Prometheus',
    cdnUrl: 'https://cdn.simpleicons.org/prometheus/E6522C',
  },
  datadog: {
    bg: 'bg-[#632CA6]/16',
    border: 'border-[#8D5FE0]/40',
    accent: '#9B6EE8',
    label: 'Datadog',
    cdnUrl: 'https://cdn.simpleicons.org/datadog/9B6EE8',
  },
  zabbix: {
    // Simple Icons upstream dropped/never merged `zabbix`; use official crimson tile SVG with local fallback
    bg: 'bg-[#D40000]/12',
    border: 'border-[#EF4444]/35',
    accent: '#EF4444',
    label: 'Zabbix',
    cdnUrl: 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/zabbix.svg',
    roundedAsset: true,
  },
  kubernetes: {
    // Simple Icons Kubernetes + official AWS EKS Architecture sub-badge
    bg: 'bg-[#326CE5]/14',
    border: 'border-[#326CE5]/40',
    accent: '#326CE5',
    label: 'Kubernetes / Amazon EKS',
    cdnUrl: 'https://cdn.simpleicons.org/kubernetes/326CE5',
    pairedAwsUrl: 'https://cdn.jsdelivr.net/npm/aws-icons@latest/icons/architecture-service/AmazonElasticKubernetesService.svg',
    pairedAwsLabel: 'Amazon EKS',
  },
  rds_postgres: {
    // Simple Icons PostgreSQL paired with official AWS RDS Architecture Icon
    bg: 'bg-[#4169E1]/14',
    border: 'border-[#60A5FA]/35',
    accent: '#4169E1',
    label: 'PostgreSQL / Amazon RDS',
    cdnUrl: 'https://cdn.simpleicons.org/postgresql/4169E1',
    pairedAwsUrl: 'https://cdn.jsdelivr.net/npm/aws-icons@latest/icons/architecture-service/AmazonRDS.svg',
    pairedAwsLabel: 'Amazon RDS',
  },
  slack: {
    bg: 'bg-[#E01E5A]/12',
    border: 'border-[#E01E5A]/30',
    accent: '#E01E5A',
    label: 'Slack',
    cdnUrl: 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/slack.svg',
    secondaryCdnUrl: 'https://cdn.jsdelivr.net/npm/simple-icons@11.15.0/icons/slack.svg',
  },
  servicenow: {
    // NOTE: Check ServiceNow brand guidelines before using in customer-facing / commercial builds.
    bg: 'bg-[#62D84E]/12',
    border: 'border-[#62D84E]/30',
    accent: '#62D84E',
    label: 'ServiceNow',
    cdnUrl: 'https://thesvg.org/icons/servicenow/default.svg',
  },

  // 2. Official AWS Architecture Icons (CloudWatch, SNS)
  cloudwatch: {
    bg: 'bg-[#FF9900]/12',
    border: 'border-[#FF9900]/35',
    accent: '#FF9900',
    label: 'AWS CloudWatch / SNS',
    cdnUrl: 'https://cdn.jsdelivr.net/npm/aws-icons@latest/icons/architecture-service/AmazonCloudWatch.svg',
    pairedAwsUrl: 'https://cdn.jsdelivr.net/npm/aws-icons@latest/icons/architecture-service/AmazonSimpleNotificationService.svg',
    pairedAwsLabel: 'Amazon SNS',
    roundedAsset: true,
  },
  aws_sns: {
    bg: 'bg-[#E7157B]/12',
    border: 'border-[#E7157B]/35',
    accent: '#E7157B',
    label: 'Amazon SNS',
    cdnUrl: 'https://cdn.jsdelivr.net/npm/aws-icons@latest/icons/architecture-service/AmazonSimpleNotificationService.svg',
    roundedAsset: true,
  },

  // 3. VMware vCenter official product mark
  // NOTE: Flagged for VMware / Broadcom brand-usage & licensing review prior to public commercial release.
  vcenter: {
    bg: 'bg-[#0091DA]/14',
    border: 'border-[#38BDF8]/35',
    accent: '#38BDF8',
    label: 'VMware vCenter',
    cdnUrl: 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/vmware.svg',
    secondaryCdnUrl: 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/vmware-esxi.svg',
  },

  // 4. Generic Infrastructure Categories (No vendor marks)
  nginx_ingress: {
    bg: 'bg-[#14B8A6]/12',
    border: 'border-[#2DD4BF]/35',
    accent: '#2DD4BF',
    label: 'Ingress / Network Gateway',
  },
  ingress: {
    bg: 'bg-[#14B8A6]/12',
    border: 'border-[#2DD4BF]/35',
    accent: '#2DD4BF',
    label: 'Ingress / Network Gateway',
  },
  storage_san: {
    bg: 'bg-[#0EA5E9]/12',
    border: 'border-[#38BDF8]/35',
    accent: '#38BDF8',
    label: 'SAN Storage Array',
  },

  // 5. Neutral Non-Trademarked AI / LLM Category Icon
  ai_model: {
    bg: 'bg-[#8B5CF6]/14',
    border: 'border-[#A78BFA]/35',
    accent: '#A78BFA',
    label: 'AI / LLM Reasoning Endpoint',
  },
  generic_service: {
    bg: 'bg-[var(--hx-accent-primary-soft)]',
    border: 'border-[var(--border-brand)]',
    accent: '#18B8E6',
    label: 'Service Endpoint',
  },
};

const ICON_SVG_SIZE: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-3.5 h-3.5',
  md: 'w-[18px] h-[18px]',
  lg: 'w-5 h-5',
};

const BOX_SIZE: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-6 h-6 rounded-md',
  md: 'w-9 h-9 rounded-[10px]',
  lg: 'w-10 h-10 rounded-xl',
};

/**
 * Local crisp vector fallback rendered automatically if a CDN asset is unreachable,
 * and natively used for non-vendor infrastructure categories (Ingress gateway, SAN array, Neutral AI/LLM).
 */
export const FallbackVectorGlyph: React.FC<{ id: PlatformServiceIconId; className?: string }> = ({
  id,
  className = 'w-[18px] h-[18px]',
}) => {
  switch (id) {
    case 'pagerduty':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path
            d="M7.5 19V5.5h5.2a4.3 4.3 0 0 1 0 8.6H7.5"
            stroke="#06AC38"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="7.5" cy="19" r="1.2" fill="#06AC38" />
        </svg>
      );
    case 'prometheus':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="9" stroke="#E6522C" strokeWidth="1.6" />
          <path
            d="M12 5.2c1.1 2.1 2.6 3.2 2.6 5.2a2.6 2.6 0 0 1-5.2 0c0-2 1.5-3.1 2.6-5.2Z"
            fill="#E6522C"
          />
          <path d="M7.5 15.2h9M9 18h6" stroke="#E6522C" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'datadog':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="4.5" stroke="#9B6EE8" strokeWidth="1.6" />
          <path d="M8 15.5V8.5h2.5a3.5 3.5 0 0 1 0 7H8Z" stroke="#C4B5FD" strokeWidth="1.5" />
          <path d="M14.5 9l2 6.5M14.8 13h2.2" stroke="#C4B5FD" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'cloudwatch':
    case 'aws_sns':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path
            d="M17.5 17H7a3.8 3.8 0 0 1-.6-7.55 5.2 5.2 0 0 1 10.1-1.1 3.4 3.4 0 0 1 1 8.65Z"
            stroke="#FF9900"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path d="M8 14l2-2 1.8 1.5 3.7-3.7" stroke="#FBBF24" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case 'zabbix':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="3.5" fill="#D40000" />
          <path d="M7.5 7.5h9l-9 9h9" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'vcenter':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="3.2" y="3.8" width="11" height="11" rx="2.4" stroke="#38BDF8" strokeWidth="1.65" />
          <rect x="9.8" y="9.2" width="11" height="11" rx="2.4" stroke="#2DD4BF" strokeWidth="1.65" />
        </svg>
      );
    case 'kubernetes':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <polygon points="12 2.5 20 6.8 20 17.2 12 21.5 4 17.2 4 6.8 12 2.5" stroke="#326CE5" strokeWidth="1.6" />
          <circle cx="12" cy="12" r="2.8" stroke="#60A5FA" strokeWidth="1.4" />
          <path d="M12 3.5V9.2M19.2 7.5L14.5 10.5M19.2 16.5L14.5 13.5M12 20.5V14.8M4.8 16.5L9.5 13.5M4.8 7.5L9.5 10.5" stroke="#60A5FA" strokeWidth="1.25" />
        </svg>
      );
    case 'rds_postgres':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <ellipse cx="12" cy="6.2" rx="7" ry="2.6" stroke="#4169E1" strokeWidth="1.6" />
          <path d="M5 6.2v11.6c0 1.45 3.13 2.6 7 2.6s7-1.15 7-2.6V6.2" stroke="#4169E1" strokeWidth="1.6" />
          <path d="M5 12c0 1.45 3.13 2.6 7 2.6s7-1.15 7-2.6" stroke="#60A5FA" strokeWidth="1.4" />
        </svg>
      );
    case 'slack':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M9.5 4.2v15.6M14.5 4.2v15.6" stroke="#36C5F0" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M4.2 9.5h15.6M4.2 14.5h15.6" stroke="#E01E5A" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      );
    case 'servicenow':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M18.6 17.6A8 8 0 1 0 5.4 17.6" stroke="#62D84E" strokeWidth="2.1" strokeLinecap="round" />
          <circle cx="12" cy="12" r="3.1" stroke="#62D84E" strokeWidth="1.6" />
        </svg>
      );
    // Generic Network-Gateway Category Icon for Ingress (no vendor branding)
    case 'nginx_ingress':
    case 'ingress':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="3" y="4.5" width="6.5" height="5" rx="1.3" stroke="#2DD4BF" strokeWidth="1.5" />
          <rect x="3" y="14.5" width="6.5" height="5" rx="1.3" stroke="#2DD4BF" strokeWidth="1.5" />
          <rect x="14.5" y="9.2" width="6.5" height="5.6" rx="1.4" fill="#14B8A6" fillOpacity="0.2" stroke="#2DD4BF" strokeWidth="1.6" />
          <path d="M9.5 7h2.5v5h2.5M9.5 17h2.5v-5" stroke="#5EEAD4" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    // Generic Storage-Array Category Icon for SAN (no vendor branding)
    case 'storage_san':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="3.5" y="4" width="17" height="4.8" rx="1.2" fill="#0EA5E9" fillOpacity="0.16" stroke="#38BDF8" strokeWidth="1.45" />
          <rect x="3.5" y="9.8" width="17" height="4.8" rx="1.2" fill="#0EA5E9" fillOpacity="0.1" stroke="#38BDF8" strokeWidth="1.45" />
          <rect x="3.5" y="15.6" width="17" height="4.4" rx="1.2" stroke="#38BDF8" strokeWidth="1.45" />
          <circle cx="6.8" cy="6.4" r="0.85" fill="#34D399" />
          <circle cx="6.8" cy="12.2" r="0.85" fill="#38BDF8" />
          <path d="M13 6.4h5M13 12.2h5M13 17.8h5" stroke="#7DD3FC" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );
    // Neutral Non-Trademarked Neural / Reasoning Icon for AI/LLM nodes
    case 'ai_model':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="2.6" fill="#A78BFA" fillOpacity="0.35" stroke="#C4B5FD" strokeWidth="1.5" />
          <circle cx="5.5" cy="6.5" r="1.7" stroke="#A78BFA" strokeWidth="1.4" />
          <circle cx="18.5" cy="6.5" r="1.7" stroke="#A78BFA" strokeWidth="1.4" />
          <circle cx="5.5" cy="17.5" r="1.7" stroke="#A78BFA" strokeWidth="1.4" />
          <circle cx="18.5" cy="17.5" r="1.7" stroke="#A78BFA" strokeWidth="1.4" />
          <path d="M7 7.8l3.1 2.6M17 7.8l-3.1 2.6M7 16.2l3.1-2.6M17 16.2l-3.1-2.6" stroke="#A78BFA" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );
    case 'generic_service':
    default:
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="4" y="4" width="16" height="16" rx="3.5" stroke="#18B8E6" strokeWidth="1.5" />
          <path d="M8 12h2.2l1.3-3.2 2 6.4 1.3-3.2H17" stroke="#67E8F9" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
};

const ResilientBrandImage: React.FC<{
  id: PlatformServiceIconId;
  cdnUrl?: string;
  secondaryCdnUrl?: string;
  roundedAsset?: boolean;
  alt: string;
  className: string;
}> = ({ id, cdnUrl, secondaryCdnUrl, roundedAsset, alt, className }) => {
  const [attempt, setAttempt] = useState<'primary' | 'secondary' | 'fallback'>(
    cdnUrl ? 'primary' : 'fallback'
  );

  useEffect(() => {
    setAttempt(cdnUrl ? 'primary' : 'fallback');
  }, [id, cdnUrl]);

  if (attempt === 'fallback' || !cdnUrl) {
    return <FallbackVectorGlyph id={id} className={className} />;
  }

  const activeSrc = attempt === 'secondary' && secondaryCdnUrl ? secondaryCdnUrl : cdnUrl;

  return (
    <img
      src={activeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      decoding="async"
      loading="eager"
      onError={() => {
        if (attempt === 'primary' && secondaryCdnUrl) {
          setAttempt('secondary');
        } else {
          setAttempt('fallback');
        }
      }}
      className={`${className} object-contain select-none ${roundedAsset ? 'rounded-[4px]' : ''}`}
    />
  );
};

/**
 * Compact inline glyph for dense table rows, feed badges, and inline tags.
 */
export const PlatformBrandGlyph: React.FC<{
  id: PlatformServiceIconId;
  className?: string;
  showAwsPair?: boolean;
}> = ({ id, className = 'w-4 h-4', showAwsPair = true }) => {
  const meta = PLATFORM_ICON_STYLE[id] || PLATFORM_ICON_STYLE.generic_service;

  if (showAwsPair && meta.pairedAwsUrl && (id === 'rds_postgres' || id === 'kubernetes')) {
    return (
      <span className="inline-flex items-center gap-1 shrink-0" title={meta.label}>
        <ResilientBrandImage
          id={id}
          cdnUrl={meta.cdnUrl}
          secondaryCdnUrl={meta.secondaryCdnUrl}
          roundedAsset={meta.roundedAsset}
          alt={meta.label}
          className={className}
        />
        <ResilientBrandImage
          id={id}
          cdnUrl={meta.pairedAwsUrl}
          roundedAsset
          alt={meta.pairedAwsLabel || 'AWS Architecture'}
          className={`${className} opacity-95`}
        />
      </span>
    );
  }

  return (
    <ResilientBrandImage
      id={id}
      cdnUrl={meta.cdnUrl}
      secondaryCdnUrl={meta.secondaryCdnUrl}
      roundedAsset={meta.roundedAsset}
      alt={meta.label}
      className={className}
    />
  );
};

/**
 * Standardized framed platform/service icon badge used across Live Flow nodes,
 * Policies cards, and Signal Inspection banners. Supports paired AWS badges
 * (e.g., PostgreSQL + AWS RDS, Kubernetes + AWS EKS, AWS CloudWatch + SNS).
 */
export const PlatformBrandIcon: React.FC<PlatformBrandIconProps> = ({
  id,
  className = '',
  size = 'md',
}) => {
  const meta = PLATFORM_ICON_STYLE[id] || PLATFORM_ICON_STYLE.generic_service;

  return (
    <span
      title={meta.label}
      className={`relative ${BOX_SIZE[size]} ${meta.bg} border ${meta.border} inline-flex items-center justify-center shrink-0 ${className}`}
    >
      <ResilientBrandImage
        id={id}
        cdnUrl={meta.cdnUrl}
        secondaryCdnUrl={meta.secondaryCdnUrl}
        roundedAsset={meta.roundedAsset}
        alt={meta.label}
        className={ICON_SVG_SIZE[size]}
      />
      {meta.pairedAwsUrl && size !== 'sm' && (
        <span
          title={meta.pairedAwsLabel}
          className="absolute -bottom-1 -right-1 w-4 h-4 rounded-[4px] bg-[var(--hx-surface)] border border-[var(--hx-border-strong)] p-[1px] inline-flex items-center justify-center shadow-sm"
        >
          <ResilientBrandImage
            id={id}
            cdnUrl={meta.pairedAwsUrl}
            roundedAsset
            alt={meta.pairedAwsLabel || 'AWS Architecture Service'}
            className="w-full h-full"
          />
        </span>
      )}
    </span>
  );
};
