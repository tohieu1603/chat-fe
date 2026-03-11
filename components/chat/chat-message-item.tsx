// Single chat message bubble — ported from index_body.html message template
'use client';

import { memo, useState } from 'react';
import type { ChatMessage, ToolCard } from '@/lib/types';

function formatTime(ts?: number): string {
  if (!ts) return '';
  const d = new Date(ts);
  let h = d.getHours();
  const m = d.getMinutes();
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m < 10 ? '0' : ''}${m} ${ampm}`;
}

function formatToolJson(text: string): string {
  if (!text) return '';
  try { return JSON.stringify(JSON.parse(text), null, 2); }
  catch { return text; }
}

function ToolCardView({ tool }: { tool: ToolCard }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className={`tool-card ${tool.is_error ? 'tool-error' : ''} ${tool.running ? 'tool-running' : ''}`}>
      <button className="tool-card-header" onClick={() => setExpanded(!expanded)}>
        <span className="tool-card-name">
          {tool.running && <span className="tool-card-spinner" />}
          {tool.name}
        </span>
        <svg className={`tool-card-chevron ${expanded ? 'open' : ''}`} width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="6 9 12 15 18 9" /></svg>
      </button>
      {expanded && (
        <div className="tool-card-body">
          {tool.input && (
            <div className="tool-card-section">
              <div className="tool-card-label">Input</div>
              <pre className="tool-card-pre">{formatToolJson(tool.input)}</pre>
            </div>
          )}
          {tool.result && (
            <div className="tool-card-section">
              <div className="tool-card-label">Result {tool.is_error && <span className="text-error">(error)</span>}</div>
              <pre className="tool-card-pre">{formatToolJson(tool.result)}</pre>
            </div>
          )}
          {tool._imageUrls?.map((url, i) => (
            <img key={i} src={url} alt="Generated" className="tool-card-image" />
          ))}
        </div>
      )}
    </div>
  );
}

function ChatMessageItem({ msg, isGrouped }: { msg: ChatMessage; isGrouped: boolean }) {
  const [copied, setCopied] = useState(false);

  const copyText = () => {
    navigator.clipboard.writeText(msg.text || '').then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const roleClass = msg.role;
  const extraClasses = [
    msg.thinking ? 'thinking' : '',
    msg.streaming ? 'streaming' : '',
    isGrouped ? 'grouped' : '',
  ].filter(Boolean).join(' ');

  return (
    <div className={`message ${roleClass} ${extraClasses}`}>
      {/* Avatar */}
      <div className="message-avatar">
        {msg.role === 'user' ? (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
        ) : msg.role === 'agent' ? (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" /></svg>
        ) : (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
        )}
      </div>

      {/* Body */}
      <div className="message-body">
        {/* Bubble */}
        {msg.thinking ? (
          <div className="message-bubble">
            <div className="typing-dots">
              <span /><span /><span />
            </div>
            {msg.text && <span className="text-xs text-dim ml-2">{msg.text}</span>}
          </div>
        ) : msg.isHtml ? (
          <div className="message-bubble markdown-body" dangerouslySetInnerHTML={{ __html: msg.text }} />
        ) : (
          <div className="message-bubble markdown-body">
            {msg.text}
          </div>
        )}

        {/* Images */}
        {msg.images?.map((img, i) => (
          <img key={i} src={`/api/agents/${img.file_id}/download`} alt={img.filename} className="message-image" />
        ))}

        {/* Tool cards */}
        {msg.tools?.map((tool) => (
          <ToolCardView key={tool.id} tool={tool} />
        ))}

        {/* Meta + time */}
        {msg.meta && <div className="message-meta">{msg.meta}</div>}
        <div className="message-time">{formatTime(msg.ts)}</div>

        {/* Hover actions */}
        <div className="message-actions">
          <button className={`message-action-btn ${copied ? 'copied' : ''}`} onClick={copyText} title="Copy">
            {copied ? (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="20 6 9 17 4 12" /></svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default memo(ChatMessageItem);
