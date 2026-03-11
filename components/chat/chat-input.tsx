// Chat input area — textarea + send/stop + attachments + drag-drop
'use client';

import { useRef, useState, useCallback } from 'react';
import type { Attachment } from '@/lib/types';

interface ChatInputProps {
  inputText: string;
  setInputText: (text: string) => void;
  sending: boolean;
  attachments: Attachment[];
  onSend: () => void;
  onStop: () => void;
  onAddFiles: (files: FileList) => void;
  onRemoveAttachment: (idx: number) => void;
  disabled: boolean;
}

export default function ChatInput({
  inputText, setInputText, sending, attachments,
  onSend, onStop, onAddFiles, onRemoveAttachment, disabled,
}: ChatInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSend();
    }
  }, [onSend]);

  const handleInput = useCallback(() => {
    const ta = textareaRef.current;
    if (ta) {
      ta.style.height = 'auto';
      ta.style.height = Math.min(ta.scrollHeight, 150) + 'px';
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer?.files?.length) {
      onAddFiles(e.dataTransfer.files);
    }
  }, [onAddFiles]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback(() => setDragOver(false), []);

  return (
    <div
      className={`input-area ${dragOver ? 'drag-over' : ''}`}
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
    >
      {/* Attachment previews */}
      {attachments.length > 0 && (
        <div className="attachment-previews">
          {attachments.map((att, idx) => (
            <div key={idx} className="attachment-preview">
              {att.preview ? (
                <img src={att.preview} alt={att.file.name} className="attachment-thumb" />
              ) : (
                <div className="attachment-file-icon">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>
                </div>
              )}
              <span className="attachment-name">{att.file.name}</span>
              <button className="attachment-remove" onClick={() => onRemoveAttachment(idx)}>&times;</button>
            </div>
          ))}
        </div>
      )}

      {/* Input row */}
      <div className="input-row">
        {/* Attach button */}
        <button
          className="btn-attach"
          onClick={() => fileInputRef.current?.click()}
          title="Attach file"
          disabled={disabled}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
          </svg>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => { if (e.target.files?.length) onAddFiles(e.target.files); e.target.value = ''; }}
        />

        <textarea
          ref={textareaRef}
          id="msg-input"
          placeholder={disabled ? 'Select an agent to start...' : 'Type a message...'}
          value={inputText}
          onChange={(e) => { setInputText(e.target.value); handleInput(); }}
          onKeyDown={handleKeyDown}
          className={sending ? 'streaming-active' : ''}
          disabled={disabled}
          rows={1}
        />

        {/* Send / Stop button */}
        {sending ? (
          <button className="btn-stop" onClick={onStop} title="Stop generating">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2" /></svg>
          </button>
        ) : (
          <button className="btn-send" onClick={onSend} disabled={disabled || (!inputText.trim() && !attachments.length)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>
          </button>
        )}
      </div>
    </div>
  );
}
