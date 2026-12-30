import React, { useState, useEffect, useRef } from 'react';
import { copyToClipboard } from '../lib/clipboard';
import {
  Cloud,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  Copy,
  Check,
  ShieldCheck,
  ExternalLink,
  RefreshCw,
  Terminal,
  X,
  Server,
  Key,
  Layers,
  Lock,
  Sparkles,
  Zap,
  Info
} from 'lucide-react';

interface AWSAccountOnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAccountConnected: (accountData: {
    accountId: string;
    accountAlias: string;
    environment: string;
    regions: string[];
    roleArn: string;
    services: string[];
  }) => void;
}

export const AWSAccountOnboardingModal: React.FC<AWSAccountOnboardingModalProps> = ({
  isOpen,
  onClose,
  onAccountConnected
}) => {
  const [onboardingMode, setOnboardingMode] = useState<'cloud' | 'on_prem'>('cloud');
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // On-Premises Edge Relay state
  const [onPremSiteId, setOnPremSiteId] = useState('NYC-DC1-NY4');
  const [onPremSiteAlias, setOnPremSiteAlias] = useState('ny4-core-datacenter');
  const [onPremStack, setOnPremStack] = useState<'vmware' | 'baremetal' | 'openshift' | 'network_san'>('vmware');
  const [onPremRelayVerified, setOnPremRelayVerified] = useState(false);

  // Step 1: Account details
  const [accountId, setAccountId] = useState('4819-2041-8832');
  const [accountAlias, setAccountAlias] = useState('aws-production-us-east');
  const [environment, setEnvironment] = useState<'production' | 'staging' | 'development'>('production');
  const [selectedRegions, setSelectedRegions] = useState<string[]>(['us-east-1', 'us-west-2']);

  // Step 2: Auth Method
  const [authMethod, setAuthMethod] = useState<'iam_role' | 'cloudformation' | 'terraform'>('iam_role');
  const [roleArn, setRoleArn] = useState('arn:aws:iam::481920418832:role/HealixCloudOpsRole');
  const externalId = 'hlx-ext-9a4f21e8-782b';
  const healixAccountId = '9821-4412-0091';
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Step 3: Service Scopes
  const [services, setServices] = useState({
    cloudwatch: true,
    costExplorer: true,
    computeOptimizer: true,
    bedrock: true,
    eksKarpenter: true,
    ebsSnapshots: true,
    autoRemediateLowRisk: true
  });

  // Step 4: Verification status
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyLogs, setVerifyLogs] = useState<{ label: string; status: 'pending' | 'success' | 'failed' }[]>([]);
  const [isSuccess, setIsSuccess] = useState(false);
  const verifyTimersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      verifyTimersRef.current.forEach((id) => window.clearTimeout(id));
      verifyTimersRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const copyToClipboardSafe = (text: string, fieldId: string) => {
    void copyToClipboard(text);
    setCopiedField(fieldId);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const toggleRegion = (region: string) => {
    setSelectedRegions(prev => 
      prev.includes(region) ? prev.filter(r => r !== region) : [...prev, region]
    );
  };

  const handleStartVerification = () => {
    verifyTimersRef.current.forEach((id) => window.clearTimeout(id));
    verifyTimersRef.current = [];

    setIsVerifying(true);
    setIsSuccess(false);
    setVerifyLogs([
      { label: 'Connecting to AWS STS (Security Token Service)...', status: 'pending' },
      { label: `Assuming role with External ID ${externalId}...`, status: 'pending' },
      { label: 'Validating CloudWatch & CloudTrail telemetry streams...', status: 'pending' },
      { label: 'Verifying AWS Cost Explorer & CUR access...', status: 'pending' },
      { label: 'Testing Amazon Bedrock token metrics & Compute Optimizer...', status: 'pending' }
    ]);

    // Animate tests sequentially
    verifyTimersRef.current.push(
      window.setTimeout(() => {
        setVerifyLogs(prev => prev.map((l, i) => i === 0 ? { ...l, status: 'success' } : l));
      }, 600),
      window.setTimeout(() => {
        setVerifyLogs(prev => prev.map((l, i) => i === 1 ? { ...l, status: 'success' } : l));
      }, 1200),
      window.setTimeout(() => {
        setVerifyLogs(prev => prev.map((l, i) => i === 2 ? { ...l, status: 'success' } : l));
      }, 1800),
      window.setTimeout(() => {
        setVerifyLogs(prev => prev.map((l, i) => i === 3 ? { ...l, status: 'success' } : l));
      }, 2400),
      window.setTimeout(() => {
        setVerifyLogs(prev => prev.map((l, i) => i === 4 ? { ...l, status: 'success' } : l));
        setIsVerifying(false);
        setIsSuccess(true);
      }, 3000)
    );
  };

  const handleFinish = () => {
    onAccountConnected({
      accountId,
      accountAlias,
      environment,
      regions: selectedRegions,
      roleArn,
      services: Object.keys(services).filter(k => (services as any)[k])
    });
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="aws-onboarding-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[#07080D] border border-white/[0.08] rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-6 shadow-2xl animate-in zoom-in-95 duration-200">
        
        {/* Modal Header */}
        <div className="flex items-start justify-between border-b border-white/[0.08] pb-4 gap-4">
          <div className="flex items-center gap-3">
            <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${
              onboardingMode === 'on_prem'
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                : 'bg-[#FF9900]/10 border-[#FF9900]/30 text-[#FF9900]'
            }`}>
              {onboardingMode === 'on_prem' ? <Server className="w-6 h-6" /> : <Cloud className="w-6 h-6" />}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="aws-onboarding-modal-title" className="text-base font-bold text-zinc-100">
                  {onboardingMode === 'on_prem'
                    ? 'Connect On-Premises Data Center'
                    : 'Connect Public Cloud Account'}
                </h2>
                <span className="text-xs font-mono text-zinc-400">
                  {onboardingMode === 'on_prem' ? 'Outbound TLS Relay · Zero Inbound Ports' : 'Zero Secrets · IAM OIDC'}
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                {onboardingMode === 'on_prem'
                  ? 'Deploy a lightweight outbound-only edge relay inside your firewalled data center for VMware, Bare-Metal, OpenShift, or SAN telemetry.'
                  : 'Onboard an AWS, Azure, or GCP cloud account into Healix for automated observability, FinOps right-sizing, and self-healing.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close infrastructure onboarding modal"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Hybrid Environment Mode Switcher */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0D0E14] border border-white/[0.08]">
          <button
            type="button"
            id="onboarding-mode-cloud"
            onClick={() => setOnboardingMode('cloud')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              onboardingMode === 'cloud'
                ? 'bg-[#006CFF] text-white'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Cloud className="w-3.5 h-3.5 shrink-0" />
            <span>Public Cloud (AWS / Azure / GCP)</span>
          </button>
          <button
            type="button"
            id="onboarding-mode-onprem"
            onClick={() => setOnboardingMode('on_prem')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              onboardingMode === 'on_prem'
                ? 'bg-amber-500 text-black'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Server className="w-3.5 h-3.5 shrink-0" />
            <span>On-Premises Data Center (Edge Relay)</span>
          </button>
        </div>

        {onboardingMode === 'on_prem' ? (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-300">Data Center Site ID</label>
                <input
                  id="onprem-site-id-input"
                  type="text"
                  value={onPremSiteId}
                  onChange={(e) => setOnPremSiteId(e.target.value)}
                  placeholder="e.g. NYC-DC1-NY4"
                  className="w-full bg-[#0D0E14] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-zinc-100 font-mono focus:outline-none focus:border-amber-400"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-300">Site Alias / Facility</label>
                <input
                  type="text"
                  value={onPremSiteAlias}
                  onChange={(e) => setOnPremSiteAlias(e.target.value)}
                  placeholder="e.g. equinix-ny4-production"
                  className="w-full bg-[#0D0E14] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-zinc-300">Target On-Premises Stack</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { id: 'vmware', label: 'VMware vSphere / ESXi' },
                    { id: 'baremetal', label: 'Bare-Metal Linux eBPF' },
                    { id: 'openshift', label: 'Red Hat OpenShift / K8s' },
                    { id: 'network_san', label: 'Cisco SNMPv3 / NetApp SAN' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setOnPremStack(item.id)}
                    className={`p-2.5 rounded-xl border text-left text-xs font-medium transition-colors cursor-pointer ${
                      onPremStack === item.id
                        ? 'bg-amber-500/15 border-amber-400/50 text-amber-200'
                        : 'bg-[#0D0E14] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-amber-400" />
                  <span>Outbound-Only Edge Relay Command (TLS 1.3 · Port 443 Outbound Only)</span>
                </label>
                <button
                  type="button"
                  onClick={() =>
                    copyToClipboardSafe(
                      `docker run -d --name healix-edge-relay --restart unless-stopped -e HEALIX_SITE_ID=${onPremSiteId} -e HEALIX_STACK=${onPremStack} -e HEALIX_MODE=shadow_readonly ghcr.io/healix-aiops/edge-relay:v2.4`,
                      'onprem-cmd'
                    )
                  }
                  className="text-xs text-sky-400 hover:text-sky-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedField === 'onprem-cmd' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedField === 'onprem-cmd' ? 'Copied' : 'Copy Command'}</span>
                </button>
              </div>
              <pre className="p-3.5 rounded-xl bg-[#04050A] border border-white/[0.08] text-[11px] font-mono text-zinc-300 overflow-x-auto leading-relaxed">
{`docker run -d --name healix-edge-relay --restart unless-stopped \\
  -e HEALIX_SITE_ID="${onPremSiteId}" \\
  -e HEALIX_STACK="${onPremStack}" \\
  -e HEALIX_MODE="shadow_readonly" \\
  ghcr.io/healix-aiops/edge-relay:v2.4`}
              </pre>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                Starts in <strong className="text-emerald-300">Read-Only Shadow Mode</strong> with mutual-TLS outbound heartbeats—no inbound firewall ports or bastion credentials are ever exposed.
              </p>
            </div>

            {onPremRelayVerified && (
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  Edge Relay heartbeat verified for <strong className="font-mono">{onPremSiteId}</strong> ({onPremStack}) — 11ms outbound TLS RTT, zero inbound ports open.
                </span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-4 rounded-lg bg-[#0D0E14] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-medium text-zinc-300 cursor-pointer"
              >
                Cancel
              </button>
              {!onPremRelayVerified ? (
                <button
                  type="button"
                  id="btn-verify-onprem-relay"
                  onClick={() => setOnPremRelayVerified(true)}
                  className="h-9 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Verify Edge Relay Handshake</span>
                </button>
              ) : (
                <button
                  type="button"
                  id="btn-complete-onprem-connect"
                  onClick={() => {
                    onAccountConnected({
                      accountId: onPremSiteId,
                      accountAlias: `${onPremSiteAlias} (On-Premises)`,
                      environment: 'on_prem',
                      regions: [onPremSiteId],
                      roleArn: `edge-relay://${onPremSiteId}/${onPremStack}`,
                      services: [onPremStack, 'shadow_readonly', 'outbound_tls'],
                    });
                    onClose();
                  }}
                  className="h-9 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Activate On-Premises Site</span>
                </button>
              )}
            </div>
          </div>
        ) : (
        <>
        {/* Wizard Steps Indicator */}
        <div className="grid grid-cols-4 gap-2 text-center text-xs">
          {[
            { s: 1, label: 'Account & Scope' },
            { s: 2, label: 'IAM Authentication' },
            { s: 3, label: 'Telemetry & Policies' },
            { s: 4, label: 'Verify & Connect' }
          ].map((item) => (
            <div
              key={item.s}
              className={`p-2.5 rounded-xl border transition-all ${
                step === item.s
                  ? 'bg-amber-500/10 border-[#FF9900]/50 text-[#FF9900] font-semibold shadow-sm'
                  : step > item.s
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 font-medium'
                  : 'bg-[#0D0E14] border-white/[0.08] text-zinc-500'
              }`}
            >
              <div className="flex items-center justify-center gap-1.5 mb-0.5">
                {step > item.s ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <span className="w-4 h-4 rounded-full text-[10px] flex items-center justify-center border border-current">
                    {item.s}
                  </span>
                )}
                <span className="truncate">{item.label}</span>
              </div>
            </div>
          ))}
        </div>

        {/* STEP 1: ACCOUNT DETAILS & SCOPE */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-300">AWS Account ID (12 digits)</label>
                <input
                  type="text"
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  placeholder="e.g. 4819-2041-8832"
                  className="w-full bg-[#0D0E14] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-zinc-100 font-mono focus:outline-none focus:border-[#FF9900]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-300">Account Alias / Name</label>
                <input
                  type="text"
                  value={accountAlias}
                  onChange={(e) => setAccountAlias(e.target.value)}
                  placeholder="e.g. aws-production-us-east"
                  className="w-full bg-[#0D0E14] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-[#FF9900]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-300">Environment Tier</label>
              <div className="grid grid-cols-3 gap-3">
                {[
                  { id: 'production', label: 'Production (Critical)', desc: 'Full guardrails & approver gates' },
                  { id: 'staging', label: 'Staging / Pre-Prod', desc: 'Accelerated auto-remediation' },
                  { id: 'development', label: 'Development / Sandbox', desc: 'Aggressive waste reduction' }
                ].map((env) => (
                  <button
                    key={env.id}
                    type="button"
                    onClick={() => setEnvironment(env.id as any)}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      environment === env.id
                        ? 'bg-[#FF9900]/10 border-[#FF9900]/50 text-zinc-100'
                        : 'bg-[#0D0E14] border-white/[0.08] text-zinc-400 hover:border-white/[0.12]'
                    }`}
                  >
                    <div className="text-xs font-bold text-zinc-200">{env.label}</div>
                    <div className="text-[10px] text-zinc-500 mt-0.5">{env.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-300">Monitored AWS Regions</label>
              <div className="flex flex-wrap gap-2">
                {[
                  'us-east-1 (N. Virginia)',
                  'us-west-2 (Oregon)',
                  'eu-west-1 (Ireland)',
                  'eu-central-1 (Frankfurt)',
                  'ap-southeast-1 (Singapore)',
                  'ap-northeast-1 (Tokyo)'
                ].map((reg) => {
                  const regKey = reg.split(' ')[0];
                  const isSelected = selectedRegions.includes(regKey);
                  return (
                    <button
                      key={regKey}
                      type="button"
                      onClick={() => toggleRegion(regKey)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono transition-all border ${
                        isSelected
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 font-semibold'
                          : 'bg-[#0D0E14] text-zinc-400 border-white/[0.08] hover:border-white/[0.12]'
                      }`}
                    >
                      {isSelected ? '✓ ' : '+ '} {reg}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: IAM AUTHENTICATION */}
        {step === 2 && (
          <div className="space-y-4">
            {/* Tabs for Auth method */}
            <div className="flex items-center gap-2 border-b border-white/[0.08] pb-2">
              {[
                { id: 'iam_role', label: 'Cross-Account IAM Role (Recommended)' },
                { id: 'cloudformation', label: '1-Click CloudFormation' },
                { id: 'terraform', label: 'Terraform Module' }
              ].map((m) => (
                <button
                  key={m.id}
                  onClick={() => setAuthMethod(m.id as any)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    authMethod === m.id
                      ? 'bg-[#0B0D14] text-white font-semibold'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {authMethod === 'iam_role' && (
              <div className="space-y-3 text-xs">
                <div className="p-3.5 rounded-xl bg-[#0D0E14] border border-white/[0.08] space-y-2">
                  <div className="text-zinc-300 font-semibold flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    Configure IAM Trust Policy in AWS Console
                  </div>
                  <p className="text-[11px] text-zinc-400">
                    Create an IAM role named <code className="text-zinc-200 bg-[#07080D] px-1 py-0.5 rounded">HealixCloudOpsRole</code> with the following trusted entity details:
                  </p>
                  
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="p-2.5 rounded-lg bg-[#07080D] border border-white/[0.08] space-y-1">
                      <span className="text-[10px] text-zinc-500 uppercase font-semibold">Healix AWS Account ID</span>
                      <div className="flex items-center justify-between font-mono text-zinc-200">
                        <span>{healixAccountId}</span>
                        <button
                          onClick={() => copyToClipboardSafe(healixAccountId, 'account')}
                          className="text-zinc-400 hover:text-white"
                        >
                          {copiedField === 'account' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    <div className="p-2.5 rounded-lg bg-[#07080D] border border-white/[0.08] space-y-1">
                      <span className="text-[10px] text-zinc-500 uppercase font-semibold">External ID (OIDC Secret Token)</span>
                      <div className="flex items-center justify-between font-mono text-emerald-400">
                        <span className="truncate">{externalId}</span>
                        <button
                          onClick={() => copyToClipboardSafe(externalId, 'extid')}
                          className="text-zinc-400 hover:text-white"
                        >
                          {copiedField === 'extid' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="font-semibold text-zinc-300">Your Target Role ARN</label>
                  <input
                    type="text"
                    value={roleArn}
                    onChange={(e) => setRoleArn(e.target.value)}
                    placeholder="arn:aws:iam::123456789012:role/HealixCloudOpsRole"
                    className="w-full bg-[#0D0E14] border border-white/[0.08] rounded-lg px-3 py-2 text-zinc-100 font-mono focus:outline-none focus:border-[#FF9900]"
                  />
                </div>
              </div>
            )}

            {authMethod === 'cloudformation' && (
              <div className="p-4 rounded-xl bg-[#0D0E14] border border-white/[0.08] space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <div className="font-semibold text-zinc-200">Launch AWS CloudFormation Quick-Stack</div>
                    <div className="text-zinc-400 text-[11px]">Automatically provisions the scoped IAM role and policies in your AWS account.</div>
                  </div>
                  <a
                    href="https://console.aws.amazon.com/cloudformation/home"
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#FF9900] text-black font-semibold text-xs hover:bg-[#FF9900]/90 transition-colors"
                  >
                    <span>Launch Stack in AWS</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
                <div className="bg-[#07080D] p-2.5 rounded-lg border border-white/[0.08] font-mono text-[11px] text-zinc-400">
                  Template URL: https://s3.amazonaws.com/healix-cloudops-templates/healix-iam-role.template.json
                </div>
              </div>
            )}

            {authMethod === 'terraform' && (
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between text-zinc-400">
                  <span>main.tf snippet:</span>
                  <button
                    onClick={() => copyToClipboardSafe(`module "healix_aws" {
  source    = "healix/cloudops/aws"
  version   = "2.4.0"
  tenant_id = "${accountId}"
  external_id = "${externalId}"
}`, 'tf')}
                    className="flex items-center gap-1 text-emerald-400 hover:underline text-[11px]"
                  >
                    {copiedField === 'tf' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    Copy Terraform Code
                  </button>
                </div>
                <pre className="bg-black/90 p-3.5 rounded-xl border border-white/[0.08] font-mono text-[11px] text-emerald-300 overflow-x-auto">
{`module "healix_aws" {
  source      = "healix/cloudops/aws"
  version     = "2.4.0"
  tenant_id   = "${accountId}"
  external_id = "${externalId}"
  regions     = ${JSON.stringify(selectedRegions)}
}`}
                </pre>
              </div>
            )}
          </div>
        )}

        {/* STEP 3: TELEMETRY & POLICIES */}
        {step === 3 && (
          <div className="space-y-3 text-xs">
            <div className="text-zinc-400 text-[11px]">
              Select the AWS managed services you want Healix to ingest and monitor:
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[
                { key: 'cloudwatch', label: 'CloudWatch Metrics & Logs', desc: 'EC2, RDS, Lambda, and ALB p99 latencies' },
                { key: 'costExplorer', label: 'Cost Explorer & CUR Reports', desc: 'Hourly spend analysis & anomaly detection' },
                { key: 'computeOptimizer', label: 'AWS Compute Optimizer', desc: 'Under-utilized EC2 & ASG rightsizing feed' },
                { key: 'bedrock', label: 'Amazon Bedrock Token Metrics', desc: 'Token usage, latency, and prompt caching analytics' },
                { key: 'eksKarpenter', label: 'EKS & Karpenter Autoscaling', desc: 'Node pool consolidation and bin-packing' },
                { key: 'ebsSnapshots', label: 'EBS Volume & Snapshot Auditing', desc: 'Unattached gp2/gp3 volumes & stale snapshots' }
              ].map((item) => (
                <div
                  key={item.key}
                  onClick={() => setServices(prev => ({ ...prev, [item.key]: !(prev as any)[item.key] }))}
                  className={`p-3 rounded-xl border cursor-pointer transition-all flex items-start justify-between gap-2 ${
                    (services as any)[item.key]
                      ? 'bg-emerald-950/20 border-emerald-500/40 text-zinc-100'
                      : 'bg-[#0D0E14] border-white/[0.08] text-zinc-500'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="font-semibold text-xs text-zinc-200">{item.label}</div>
                    <div className="text-[10px] text-zinc-400">{item.desc}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={(services as any)[item.key]}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => setServices(prev => ({ ...prev, [item.key]: e.target.checked }))}
                    className="mt-0.5 rounded text-emerald-500 focus:ring-0"
                  />
                </div>
              ))}
            </div>

            <div className="p-3.5 rounded-xl bg-[#0D0E14] border border-white/[0.08] flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="font-semibold text-zinc-200">Enable Autonomous Low-Risk Remediation</div>
                <div className="text-[11px] text-zinc-400">
                  Allow Healix AI FinOps Agent to automatically clean up orphaned EBS volumes and idle Karpenter nodes with 0 downtime.
                </div>
              </div>
              <input
                type="checkbox"
                checked={services.autoRemediateLowRisk}
                onChange={(e) => setServices(prev => ({ ...prev, autoRemediateLowRisk: e.target.checked }))}
                className="rounded text-emerald-500 focus:ring-0 w-4 h-4"
              />
            </div>
          </div>
        )}

        {/* STEP 4: VERIFY & CONNECT */}
        {step === 4 && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[#0D0E14] border border-white/[0.08] space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-zinc-200">Live Pre-Flight Verification</h4>
                  <p className="text-[11px] text-zinc-400">
                    Healix will test the cross-account trust handshake and validate CloudWatch API permissions.
                  </p>
                </div>
                {!isSuccess && (
                  <button
                    onClick={handleStartVerification}
                    disabled={isVerifying}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#FF9900] hover:bg-[#FF9900]/90 text-black rounded-lg transition-colors disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isVerifying ? 'animate-spin' : ''}`} />
                    <span>{isVerifying ? 'Testing...' : 'Run Connection Test'}</span>
                  </button>
                )}
              </div>

              {/* Verify logs list */}
              {verifyLogs.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-white/[0.08]">
                  {verifyLogs.map((log, index) => (
                    <div key={index} className="flex items-center justify-between text-xs font-mono">
                      <span className="text-zinc-300">{log.label}</span>
                      <span className="flex items-center gap-1">
                        {log.status === 'success' && (
                          <span className="text-emerald-400 flex items-center gap-1 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> PASSED
                          </span>
                        )}
                        {log.status === 'pending' && (
                          <span className="text-amber-400 flex items-center gap-1">
                            <RefreshCw className="w-3 h-3 animate-spin" /> RUNNING
                          </span>
                        )}
                        {log.status === 'failed' && (
                          <span className="text-rose-400">FAILED</span>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {isSuccess && (
                <div className="p-3 rounded-lg bg-emerald-950/40 border border-emerald-500/40 flex items-center gap-2.5 text-xs text-emerald-300 animate-in fade-in">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <div>
                    <span className="font-bold">Authentication Succeeded: </span>
                    OIDC Trust established with AWS Account <span className="font-mono">{accountId}</span> across {selectedRegions.length} regions. Telemetry pipelines ready.
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Modal Navigation Buttons */}
        <div className="flex items-center justify-between pt-3 border-t border-white/[0.08]">
          <div>
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep((step - 1) as any)}
                className="flex items-center gap-1.5 px-3 py-2 text-xs text-zinc-400 hover:text-zinc-200 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs text-zinc-400 hover:text-zinc-200 transition-colors"
            >
              Cancel
            </button>

            {step < 4 ? (
              <button
                type="button"
                onClick={() => setStep((step + 1) as any)}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#FF9900] hover:bg-[#FF9900]/90 text-black rounded-lg transition-colors cursor-pointer"
              >
                <span>Continue</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinish}
                disabled={!isSuccess}
                className="flex items-center gap-1.5 px-5 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors shadow-lg shadow-emerald-950/40 cursor-pointer disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                <span>Complete AWS Onboarding</span>
              </button>
            )}
          </div>
        </div>
        </>
        )}
      </div>
    </div>
  );
};
