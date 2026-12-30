import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Upload,
  Archive,
  Cpu,
  CheckCircle2,
  AlertCircle,
  X,
  FileCode,
  Shield,
  Layers,
  Cloud,
  ArrowRight,
  Code
} from 'lucide-react';
import { Z_INDEX } from '../../lib/layers';
import { ClaudeSkillPackage, CloudPlatform } from '../../types/sopAndSkills';
import { ObservabilityLayer, UserRole } from '../../types';

interface SkillUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSkillUploaded: (skill: ClaudeSkillPackage) => void;
  userRole: UserRole;
}

export const SkillUploadModal: React.FC<SkillUploadModalProps> = ({
  isOpen,
  onClose,
  onSkillUploaded,
  userRole
}) => {
  const [packageName, setPackageName] = useState('aws-rds-recovery-skill.zip');
  const [skillName, setSkillName] = useState('Check RDS Connections');
  const [description, setDescription] = useState(
    'Queries AWS RDS Aurora telemetry and database catalog to inspect active client connection saturation, idle threads, and pool exhaustion.'
  );
  const [version, setVersion] = useState('v2.1.0');
  const [platform, setPlatform] = useState<CloudPlatform>('AWS');
  const [monitoringLayer, setMonitoringLayer] = useState<ObservabilityLayer>('Storage/Database');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSaveSkill = () => {
    setIsUploading(true);
    setTimeout(() => {
      setIsUploading(false);
      setUploadSuccess(true);

      const newSkill: ClaudeSkillPackage = {
        id: `skill-${Date.now()}`,
        name: skillName,
        description,
        version,
        author: `Operator (${userRole})`,
        monitoringLayer,
        platform,
        awsServices: ['Amazon RDS', 'Aurora PostgreSQL', 'Amazon CloudWatch'],
        triggerConditions: ['Database connection metrics > 80%', 'HikariCP connection timeout alarms'],
        requiredConnectors: ['aws-rds-connector', 'cloudwatch-telemetry-connector'],
        requiredPermissions: ['rds:DescribeDBClusters', 'cloudwatch:GetMetricData'],
        preconditions: ['RDS endpoint reachable from Healix agent subnet', 'Read replica nominal'],
        procedure: [
          {
            step: 1,
            action: 'Invoke CloudWatch GetMetricData for DatabaseConnections',
            validation: 'Metric array returned',
            rollback: 'None required (read-only)'
          },
          {
            step: 2,
            action: 'Query pg_stat_activity for client breakdown',
            validation: 'Process table retrieved',
            rollback: 'None required (read-only)'
          }
        ],
        validation: 'Verifies connection pool metrics match CloudWatch alarm state within 2% margin.',
        rollback: 'Read-only diagnostic skill; no rollback required.',
        risk: 'low',
        examples: [
          {
            input: '{ "clusterId": "prod-aurora-01" }',
            output: '{ "currentConnections": 482, "maxConnections": 500, "status": "critical_saturation" }'
          }
        ],
        tags: ['aws', 'rds', 'aurora', 'connections', 'diagnostic'],
        approvalStatus: 'active',
        versionHistory: [
          { version, date: new Date().toISOString().slice(0, 10), notes: 'Initial Claude-style skill upload' }
        ],
        sourcePackageName: packageName,
        uploadedAt: new Date().toISOString()
      };

      setTimeout(() => {
        onSkillUploaded(newSkill);
        onClose();
      }, 600);
    }, 1200);
  };

  const modalContent = (
    <div
      className={`healix-portal-root fixed inset-0 ${Z_INDEX.MODAL} flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in overflow-y-auto`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-[calc(100vw-1.5rem)] sm:w-full max-w-xl rounded-2xl bg-[#07080D] border border-white/10 shadow-2xl flex flex-col overflow-hidden my-auto shrink-0 animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between bg-[#0D0E14]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-600/30 border border-sky-500/40 flex items-center justify-center text-sky-300">
              <Archive className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <span>Upload Claude-Style Skill</span>
                <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/30">
                  Agent Modular Skill
                </span>
              </h2>
              <p className="text-xs text-zinc-400">
                Package autonomous execution routines as reusable Healix agent skills
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
          {/* File Picker */}
          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-white/15 rounded-xl p-5 text-center bg-[#0E1017] hover:border-sky-500/40 cursor-pointer transition-all"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".zip,.yaml,.yml,.json"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.[0]) {
                  setPackageName(e.target.files[0].name);
                  setSkillName(e.target.files[0].name.replace(/\.[^/.]+$/, '').replace(/-/g, ' '));
                }
              }}
            />
            <Archive className="w-6 h-6 text-amber-400 mx-auto mb-2" />
            <p className="text-xs font-semibold text-white">
              {packageName ? `Selected: ${packageName}` : 'Select Skill ZIP Package (.zip, .yaml, .json)'}
            </p>
            <span className="text-[11px] text-zinc-400">Click to replace or browse files</span>
          </div>

          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-semibold text-zinc-300 block mb-1">Skill Name</label>
              <input
                type="text"
                value={skillName}
                onChange={(e) => setSkillName(e.target.value)}
                className="w-full bg-[#0E1017] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold text-zinc-300 block mb-1">Description</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                className="w-full bg-[#0E1017] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-zinc-300 block mb-1">Cloud</label>
                <select
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value as CloudPlatform)}
                  className="w-full bg-[#0E1017] border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-500"
                >
                  <option value="AWS">AWS</option>
                  <option value="Kubernetes">Kubernetes</option>
                  <option value="GCP">GCP</option>
                  <option value="Azure">Azure</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-zinc-300 block mb-1">Layer</label>
                <select
                  value={monitoringLayer}
                  onChange={(e) => setMonitoringLayer(e.target.value as ObservabilityLayer)}
                  className="w-full bg-[#0E1017] border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-500"
                >
                  <option value="Storage/Database">Storage/Database</option>
                  <option value="Application/Middleware">Application</option>
                  <option value="Infrastructure/Virtualization">Infrastructure</option>
                  <option value="Network">Network</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-zinc-300 block mb-1">Version</label>
                <input
                  type="text"
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                  className="w-full bg-[#0E1017] border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/20 text-xs text-sky-200 flex items-start gap-2">
            <Shield className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
            <p className="text-[11px]">
              Skills are packaged with strict pre-conditions, validation gates, and rollback scripts.
              Execution is restricted to approved blast-radius policies.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-white/10 bg-[#0D0E14] flex items-center justify-between">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-400 hover:text-white"
          >
            Cancel
          </button>
          <button
            onClick={handleSaveSkill}
            disabled={isUploading}
            className="px-5 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-blue-500 to-sky-600 hover:from-blue-600 hover:to-sky-700 text-white shadow-lg flex items-center gap-2"
          >
            {isUploading ? (
              <span>Validating Package...</span>
            ) : uploadSuccess ? (
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" /> Skill Ready
              </span>
            ) : (
              <span>Import Skill Package</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );

  if (isMounted && typeof document !== 'undefined' && document.body && document.body.nodeType === 1) {
    return createPortal(modalContent, document.body);
  }

  return modalContent;
};
