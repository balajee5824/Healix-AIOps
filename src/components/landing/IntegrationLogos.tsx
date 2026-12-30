import React from 'react';

export interface IntegrationItem {
  id: string;
  name: string;
}

export const INTEGRATION_LOGOS: IntegrationItem[] = [
  { id: 'vmware-vsphere', name: 'VMware vSphere' },
  { id: 'aws-cloudwatch', name: 'AWS CloudWatch' },
  { id: 'azure-monitor', name: 'Azure Monitor' },
  { id: 'gcp-ops', name: 'GCP Operations' },
  { id: 'openshift', name: 'Red Hat OpenShift' },
  { id: 'bare-metal', name: 'Bare-Metal Linux' },
  { id: 'zabbix-snmp', name: 'Zabbix / SNMP' },
  { id: 'prometheus', name: 'Prometheus' },
  { id: 'datadog', name: 'Datadog' },
  { id: 'pagerduty', name: 'PagerDuty' },
  { id: 'servicenow', name: 'ServiceNow' },
  { id: 'slack', name: 'Slack' },
  { id: 'otel', name: 'OpenTelemetry' },
];

export const IntegrationLogoMark: React.FC<{ id: string; className?: string }> = ({
  id,
  className = 'w-4 h-4',
}) => {
  const common = {
    className,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };

  switch (id) {
    case 'vmware-vsphere':
      return (
        <svg {...common}>
          <rect x="3.5" y="4.5" width="11" height="11" rx="2" />
          <rect x="9.5" y="8.5" width="11" height="11" rx="2" />
        </svg>
      );
    case 'aws-cloudwatch':
      return (
        <svg {...common}>
          <path d="M17.5 19H7a4 4 0 0 1-.8-7.92A5.5 5.5 0 0 1 16.9 9.5a3.5 3.5 0 0 1 .6 9.5Z" />
          <path d="M8 15l2-2 2 1.5 3.5-4" />
        </svg>
      );
    case 'azure-monitor':
      return (
        <svg {...common}>
          <path d="M12.5 4L5 18.5h4.8l1.7-3.6h5.3l1.7 3.6H21L13.5 4h-1Z" />
          <path d="M10.8 12.2l1.7-3.6 1.7 3.6h-3.4Z" strokeWidth="1.4" />
        </svg>
      );
    case 'gcp-ops':
      return (
        <svg {...common}>
          <path d="M18 18H7.5a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17.4 9.2 3.4 3.4 0 0 1 18 18Z" />
          <circle cx="12" cy="13.5" r="1.8" />
        </svg>
      );
    case 'openshift':
    case 'amazon-eks':
      return (
        <svg {...common}>
          <polygon points="12 2.5 20.5 7.2 20.5 16.8 12 21.5 3.5 16.8 3.5 7.2 12 2.5" />
          <circle cx="12" cy="12" r="3" />
          <path d="M12 2.5V9M20.5 7.2L14.6 10.5M20.5 16.8L14.6 13.5M12 21.5V15M3.5 16.8L9.4 13.5M3.5 7.2L9.4 10.5" strokeWidth="1.25" />
        </svg>
      );
    case 'bare-metal':
      return (
        <svg {...common}>
          <rect x="3.5" y="4" width="17" height="5.5" rx="1.5" />
          <rect x="3.5" y="14.5" width="17" height="5.5" rx="1.5" />
          <path d="M7.5 6.75h.01M7.5 17.25h.01M11 6.75h6M11 17.25h6" />
        </svg>
      );
    case 'zabbix-snmp':
      return (
        <svg {...common}>
          <rect x="4" y="4" width="16" height="16" rx="3" />
          <path d="M8.5 8.5h7l-7 7h7" />
        </svg>
      );
    case 'prometheus':
      return (
        <svg {...common}>
          <path d="M12 3c.8 2.4 2.5 3.3 2.5 5.8a2.5 2.5 0 0 1-5 0C9.5 6.3 11.2 5.4 12 3Z" />
          <path d="M6.5 14.5h11" />
          <path d="M8 18h8" />
          <path d="M10.2 21h3.6" />
          <path d="M5.5 11.2C6 13 7 14 7.5 14.5M18.5 11.2C18 13 17 14 16.5 14.5" />
        </svg>
      );
    case 'datadog':
      return (
        <svg {...common}>
          <rect x="4" y="4" width="16" height="16" rx="3.5" />
          <path d="M8.5 15.5V9h2.2a3.25 3.25 0 0 1 0 6.5H8.5Z" />
          <path d="M14.5 9.5l2 6M15 13h2" strokeWidth="1.5" />
        </svg>
      );
    case 'pagerduty':
      return (
        <svg {...common}>
          <path d="M7.5 19V5.5h5.2a4.3 4.3 0 0 1 0 8.6H7.5" />
          <circle cx="7.5" cy="19" r="0.9" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'opsgenie':
      return (
        <svg {...common}>
          <path d="M12 3.5l7.5 4.2v4.8c0 4.2-3.2 7-7.5 8-4.3-1-7.5-3.8-7.5-8V7.7L12 3.5Z" />
          <circle cx="12" cy="11.5" r="2.6" />
        </svg>
      );
    case 'servicenow':
      return (
        <svg {...common}>
          <path d="M18.4 17.5A8 8 0 1 0 5.6 17.5" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      );
    case 'jira':
      return (
        <svg {...common}>
          <path d="M19.5 4.5H11a4 4 0 0 0 4 4h.5V9a4 4 0 0 0 4 4V4.5Z" />
          <path d="M14 10H6.5a3.5 3.5 0 0 0 3.5 3.5h.5V14a3.5 3.5 0 0 0 3.5 3.5V10Z" />
        </svg>
      );
    case 'slack':
      return (
        <svg {...common}>
          <path d="M9 4.5v15M15 4.5v15M4.5 9h15M4.5 15h15" />
        </svg>
      );
    case 'teams':
      return (
        <svg {...common}>
          <rect x="4" y="6.5" width="9.5" height="9.5" rx="2" />
          <path d="M7.2 9.5h3.1M8.75 9.5V13.2" />
          <circle cx="17.2" cy="8.5" r="2" />
          <path d="M15.5 15.8h3.5a1.5 1.5 0 0 0 1.5-1.5v-1.2a2.1 2.1 0 0 0-2.1-2.1h-2.9" />
        </svg>
      );
    case 'otel':
      return (
        <svg {...common}>
          <circle cx="6.5" cy="17.5" r="2.2" />
          <circle cx="17.5" cy="6.5" r="2.2" />
          <path d="M8.4 15.6l7.2-7.2" />
          <path d="M6.5 9.5a5 5 0 0 1 8-4" strokeDasharray="2 2" />
        </svg>
      );
    case 'bedrock':
    default:
      return (
        <svg {...common}>
          <path d="M12 3l8 4.6v8.8L12 21l-8-4.6V7.6L12 3Z" />
          <path d="M4 7.6L12 12l8-4.4M12 12v9" strokeWidth="1.4" />
        </svg>
      );
  }
};
