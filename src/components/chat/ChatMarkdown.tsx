import React, { useState } from 'react';
import { Copy, Check, Terminal } from 'lucide-react';

interface ChatMarkdownProps {
  content: string;
}

export const ChatMarkdown: React.FC<ChatMarkdownProps> = ({ content }) => {
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);

  const handleCopyCode = (code: string, id: string) => {
    const clipboard = navigator?.clipboard;
    if (clipboard && typeof clipboard.writeText === 'function') {
      clipboard.writeText(code).then(
        () => {
          setCopiedCodeId(id);
          setTimeout(() => setCopiedCodeId(null), 2000);
        },
        () => {
          setCopiedCodeId(null);
        }
      );
    }
  };

  // Simple, safe, robust markdown renderer for chat responses
  const renderFormattedText = (raw: string) => {
    // Split by code blocks ```
    const codeBlockRegex = /```([a-zA-Z0-9_-]*)[ \t]*\r?\n([\s\S]*?)```/g;
    const parts: React.ReactNode[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    let blockCounter = 0;

    while ((match = codeBlockRegex.exec(raw)) !== null) {
      // Text before code block
      if (match.index > lastIndex) {
        const textChunk = raw.slice(lastIndex, match.index);
        parts.push(renderParagraphsAndLists(textChunk, `text-${lastIndex}`));
      }

      const lang = match[1] || 'bash';
      const code = match[2].trim();
      const codeId = `code-${blockCounter++}`;
      const isCopied = copiedCodeId === codeId;

      parts.push(
        <div key={codeId} className="my-2.5 rounded-xl overflow-hidden border border-white/10 bg-[#07080C] shadow-lg">
          <div className="flex items-center justify-between px-3 py-1.5 bg-white/5 border-b border-white/5 text-[11px] font-mono text-zinc-400">
            <span className="flex items-center gap-1.5 uppercase font-semibold text-blue-400">
              <Terminal className="w-3 h-3 text-sky-400" />
              {lang}
            </span>
            <button
              onClick={() => handleCopyCode(code, codeId)}
              className="flex items-center gap-1 hover:text-white transition-colors cursor-pointer py-0.5 px-1.5 rounded bg-white/5 hover:bg-white/10 text-[10px]"
            >
              {isCopied ? (
                <>
                  <Check className="w-3 h-3 text-emerald-400" />
                  <span className="text-emerald-400">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          <pre className="p-3 text-[12px] font-mono text-zinc-200 overflow-x-auto selection:bg-sky-500/30">
            <code>{code}</code>
          </pre>
        </div>
      );

      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < raw.length) {
      parts.push(renderParagraphsAndLists(raw.slice(lastIndex), `text-${lastIndex}`));
    }

    return parts;
  };

  const renderParagraphsAndLists = (chunk: string, keyPrefix: string) => {
    const lines = chunk.split('\n');
    const elements: React.ReactNode[] = [];

    lines.forEach((line, idx) => {
      const lineKey = `${keyPrefix}-l-${idx}`;
      const trimmed = line.trim();

      if (!trimmed) {
        elements.push(<div key={lineKey} className="h-2" />);
        return;
      }

      // Headings
      if (trimmed.startsWith('### ')) {
        elements.push(
          <h4 key={lineKey} className="text-sm font-bold text-white mt-2 mb-1 flex items-center gap-1.5">
            {formatInline(trimmed.replace('### ', ''))}
          </h4>
        );
      } else if (trimmed.startsWith('## ')) {
        elements.push(
          <h3 key={lineKey} className="text-base font-bold text-white mt-2.5 mb-1.5">
            {formatInline(trimmed.replace('## ', ''))}
          </h3>
        );
      } else if (trimmed.startsWith('# ')) {
        elements.push(
          <h2 key={lineKey} className="text-lg font-bold text-white mt-3 mb-2">
            {formatInline(trimmed.replace('# ', ''))}
          </h2>
        );
      }
      // Unordered list
      else if (trimmed.startsWith('- ') || trimmed.startsWith('• ') || trimmed.startsWith('* ')) {
        const itemText = trimmed.replace(/^[-•*]\s+/, '');
        elements.push(
          <div key={lineKey} className="flex items-start gap-2 my-1 text-[13px] leading-relaxed text-zinc-300">
            <span className="text-sky-400 mt-1 shrink-0">•</span>
            <span className="flex-1">{formatInline(itemText)}</span>
          </div>
        );
      }
      // Ordered list
      else if (/^\d+\.\s+/.test(trimmed)) {
        const num = trimmed.match(/^(\d+)\.\s+/)?.[1] || '1';
        const itemText = trimmed.replace(/^\d+\.\s+/, '');
        elements.push(
          <div key={lineKey} className="flex items-start gap-2 my-1 text-[13px] leading-relaxed text-zinc-300">
            <span className="text-blue-400 font-mono text-[11px] font-semibold mt-0.5 shrink-0 bg-blue-500/10 px-1.5 py-0.5 rounded border border-blue-500/20">
              {num}
            </span>
            <span className="flex-1">{formatInline(itemText)}</span>
          </div>
        );
      }
      // Normal paragraph
      else {
        elements.push(
          <p key={lineKey} className="text-[13px] leading-relaxed text-zinc-300 my-1">
            {formatInline(trimmed)}
          </p>
        );
      }
    });

    return <div key={keyPrefix}>{elements}</div>;
  };

  const formatInline = (text: string): React.ReactNode => {
    // Process inline code `code`, bold **text**, and key badges
    const tokens: React.ReactNode[] = [];
    const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);

    parts.forEach((part, i) => {
      if (!part) return;

      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
        tokens.push(
          <code
            key={i}
            className="px-1.5 py-0.5 rounded bg-sky-950/60 text-sky-300 font-mono text-[11px] border border-sky-700/30"
          >
            {part.slice(1, -1)}
          </code>
        );
      } else if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        tokens.push(
          <strong key={i} className="font-semibold text-white">
            {part.slice(2, -2)}
          </strong>
        );
      } else {
        tokens.push(part);
      }
    });

    return tokens;
  };

  return <div className="space-y-0.5">{renderFormattedText(content)}</div>;
};
