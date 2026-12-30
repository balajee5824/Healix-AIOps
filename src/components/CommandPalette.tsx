import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  X,
  ArrowRight,
  Layers,
  AlertCircle,
  BookOpen,
  Sparkles,
  CornerDownLeft
} from 'lucide-react';
import { ModuleId } from '../types';
import { Z_INDEX } from '../lib/layers';

export interface CommandPaletteModuleItem {
  id: ModuleId;
  label: string;
  description: string;
}

export interface CommandPaletteIncidentItem {
  id: string;
  title: string;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  modules: CommandPaletteModuleItem[];
  incidents: CommandPaletteIncidentItem[];
  onNavigateModule: (moduleId: ModuleId) => void;
  onOpenIncidentInCopilot: (incidentId: string) => void;
}

interface PaletteEntry {
  key: string;
  group: 'Modules' | 'Incidents' | 'Quick Actions';
  title: string;
  subtitle: string;
  icon: 'module' | 'incident' | 'action' | 'sop';
  run: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  modules,
  incidents,
  onNavigateModule,
  onOpenIncidentInCopilot,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setActiveIndex(0);
    const timer = setTimeout(() => inputRef.current?.focus(), 40);
    return () => clearTimeout(timer);
  }, [isOpen]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const items: PaletteEntry[] = [];

    modules.forEach((mod) => {
      items.push({
        key: `mod-${mod.id}`,
        group: 'Modules',
        title: mod.label,
        subtitle: mod.description,
        icon: mod.id === 'knowledge_base' ? 'sop' : 'module',
        run: () => {
          onNavigateModule(mod.id);
          onClose();
        },
      });
    });

    incidents.slice(0, 12).forEach((inc) => {
      items.push({
        key: `inc-${inc.id}`,
        group: 'Incidents',
        title: `${inc.id} — ${inc.title}`,
        subtitle: 'Open scoped in Healix Copilot',
        icon: 'incident',
        run: () => {
          onOpenIncidentInCopilot(inc.id);
          onClose();
        },
      });
    });

    const hasCopilot = modules.some((m) => m.id === 'gemini_chat');
    if (hasCopilot) {
      items.push({
        key: 'act-copilot-general',
        group: 'Quick Actions',
        title: 'Ask Healix Copilot (General Q&A)',
        subtitle: 'Launch full-page Copilot with no incident attached',
        icon: 'action',
        run: () => {
          onOpenIncidentInCopilot('');
          onClose();
        },
      });
    }

    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q)
    );
  }, [modules, incidents, query, onNavigateModule, onOpenIncidentInCopilot, onClose]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (entries.length ? (prev + 1) % entries.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (entries.length ? (prev - 1 + entries.length) % entries.length : 0));
      } else if (e.key === 'Enter' && entries[activeIndex]) {
        e.preventDefault();
        entries[activeIndex].run();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, entries, activeIndex, onClose]);

  if (!isOpen) return null;

  const grouped = (['Modules', 'Incidents', 'Quick Actions'] as const)
    .map((group) => ({
      group,
      items: entries.filter((item) => item.group === group),
    }))
    .filter((section) => section.items.length > 0);

  let flatCursor = 0;

  const modal = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global Command Search"
      className={`healix-portal-root fixed inset-0 ${Z_INDEX.MODAL} flex items-start justify-center pt-[10vh] sm:pt-[14vh] px-4 bg-black/70 backdrop-blur-sm`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-[var(--hx-surface)] border border-[var(--hx-border-strong)] shadow-2xl overflow-hidden flex flex-col max-h-[72vh]"
        style={{ boxShadow: 'var(--hx-shadow-card)' }}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--hx-border)] bg-[var(--hx-surface-inset)]">
          <Search className="w-4 h-4 text-[var(--hx-accent-primary)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a module, incident, or quick action…"
            aria-label="Search modules, incidents, and actions"
            className="flex-1 bg-transparent text-sm text-[var(--hx-text-primary)] placeholder:text-[var(--hx-text-dim)] outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command search"
            className="p-1.5 rounded-lg text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] hover:bg-[var(--hx-surface-raised)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-3">
          {grouped.length === 0 ? (
            <div className="py-10 text-center space-y-1">
              <p className="text-sm font-medium text-[var(--hx-text-secondary)]">No matches for &ldquo;{query}&rdquo;</p>
              <p className="text-xs text-[var(--hx-text-dim)]">Try searching for FinOps, SOP, Remediation, or an incident ID.</p>
            </div>
          ) : (
            grouped.map((section) => (
              <div key={section.group} className="space-y-1">
                <div className="px-3 pt-1 pb-0.5 text-[11px] font-medium text-[var(--hx-text-dim)] uppercase tracking-wider">
                  {section.group}
                </div>
                {section.items.map((item) => {
                  const idx = flatCursor++;
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      type="button"
                      key={item.key}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={item.run}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[var(--hx-accent-primary-soft)] border border-[var(--border-brand)] text-[var(--hx-text-primary)]'
                          : 'border border-transparent text-[var(--hx-text-secondary)] hover:bg-[var(--hx-surface-raised)]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] flex items-center justify-center shrink-0">
                          {item.icon === 'incident' ? (
                            <AlertCircle className="w-4 h-4 text-[var(--hx-warning)]" />
                          ) : item.icon === 'sop' ? (
                            <BookOpen className="w-4 h-4 text-[var(--hx-accent-primary)]" />
                          ) : item.icon === 'action' ? (
                            <Sparkles className="w-4 h-4 text-[var(--hx-accent-primary)]" />
                          ) : (
                            <Layers className="w-4 h-4 text-[var(--hx-text-muted)]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[var(--hx-text-primary)] truncate">{item.title}</div>
                          <div className="text-[11px] text-[var(--hx-text-muted)] truncate">{item.subtitle}</div>
                        </div>
                      </div>
                      <ArrowRight
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isActive ? 'text-[var(--hx-accent-primary)]' : 'text-[var(--hx-text-dim)]'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-[var(--hx-border)] bg-[var(--hx-surface-inset)] flex items-center justify-between text-[11px] text-[var(--hx-text-dim)]">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <CornerDownLeft className="w-3 h-3" /> Open
            </span>
            <span>↑↓ Navigate</span>
            <span>Esc Close</span>
          </div>
          <span className="font-mono text-[var(--hx-text-muted)]">Cmd / Ctrl + K</span>
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modal, document.body);
  }
  return modal;
};
