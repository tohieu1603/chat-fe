// Main chat hook — ported from OpenFang chat.js (Alpine.js → React hooks)
// Preserves same WS protocol, message flow, queue, HTTP fallback
'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { api } from '@/lib/api';
import type { Agent, ChatMessage, ToolCard, Attachment, UploadedFile, WsIncoming, SessionInfo } from '@/lib/types';

let msgId = 0;

// Strip raw function-call text that some models leak into output
function sanitizeToolText(text: string): string {
  if (!text) return text;
  text = text.replace(/\s*\w+<\/function[=,]?\s*\{[\s\S]*$/gm, '');
  text = text.replace(/<function=\w+>[\s\S]*?<\/function>/g, '');
  text = text.replace(/\s*\w+\{"type"\s*:\s*"function"[\s\S]*$/gm, '');
  text = text.replace(/<\/function[^>]*>/g, '');
  text = text.replace(/<\|[\w_]+\|>/g, '');
  return text.trim();
}

export function useChat() {
  const [currentAgent, setCurrentAgent] = useState<Agent | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [contextPressure, setContextPressure] = useState<string>('low');
  const [wsConnected, setWsConnected] = useState(false);
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);

  const messageQueueRef = useRef<{ text: string; files: UploadedFile[]; images: UploadedFile[] }[]>([]);
  const wsAgentRef = useRef<string | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sendingRef = useRef(false);
  const messagesRef = useRef<ChatMessage[]>([]);

  // Keep refs in sync with state
  useEffect(() => { messagesRef.current = messages; }, [messages]);
  useEffect(() => { sendingRef.current = sending; }, [sending]);

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      const el = document.getElementById('messages');
      if (el) el.scrollTop = el.scrollHeight;
    });
  }, []);

  const resetTypingTimeout = useCallback(() => {
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      setMessages((prev) => prev.filter((m) => !m.thinking));
      setSending(false);
    }, 120000);
  }, []);

  const clearTypingTimeout = useCallback(() => {
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
  }, []);

  // Handle incoming WS messages — direct port from handleWsMessage
  const handleWsMessage = useCallback((data: WsIncoming) => {
    switch (data.type) {
      case 'connected': break;

      case 'thinking': {
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (!last || !last.thinking) {
            const label = data.level ? `Thinking (${data.level})...` : 'Processing...';
            return [...prev, { id: ++msgId, role: 'agent', text: label, meta: '', thinking: true, streaming: true, tools: [], ts: Date.now() }];
          }
          if (data.level && last.thinking) {
            return [...prev.slice(0, -1), { ...last, text: `Thinking (${data.level})...` }];
          }
          return prev;
        });
        scrollToBottom();
        resetTypingTimeout();
        break;
      }

      case 'typing': {
        if (data.state === 'start') {
          setMessages((prev) => {
            const last = prev[prev.length - 1];
            if (!last || !last.thinking) {
              return [...prev, { id: ++msgId, role: 'agent', text: 'Processing...', meta: '', thinking: true, streaming: true, tools: [], ts: Date.now() }];
            }
            return prev;
          });
          scrollToBottom();
          resetTypingTimeout();
        } else if (data.state === 'tool') {
          setMessages((prev) => {
            const last = prev[prev.length - 1];
            if (last && (last.thinking || last.streaming)) {
              return [...prev.slice(0, -1), { ...last, text: `Using ${data.tool || 'tool'}...` }];
            }
            return prev;
          });
          resetTypingTimeout();
        } else if (data.state === 'stop') {
          clearTypingTimeout();
        }
        break;
      }

      case 'phase': {
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (!last || (!last.thinking && !last.streaming)) return prev;
          const detail = data.detail || data.phase || 'Working...';
          if (data.phase === 'context_warning') {
            return [...prev, { id: ++msgId, role: 'system', text: detail, meta: '', tools: [] }];
          }
          return [...prev.slice(0, -1), { ...last, text: detail }];
        });
        scrollToBottom();
        break;
      }

      case 'text_delta': {
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last && last.streaming) {
            const updated = { ...last };
            if (updated.thinking) { updated.text = ''; updated.thinking = false; }
            if (updated._toolTextDetected) return prev;
            updated.text += data.content;

            // Detect function-call patterns streamed as text
            const fcIdx = Math.max(
              updated.text.search(/\w+<\/function[=,>]/),
              updated.text.search(/<function=\w+>/)
            );
            if (fcIdx !== -1) {
              const fcPart = updated.text.substring(fcIdx);
              const toolMatch = fcPart.match(/^(\w+)<\/function/) || fcPart.match(/^<function=(\w+)>/);
              updated.text = updated.text.substring(0, fcIdx).trim();
              updated._toolTextDetected = true;
              if (toolMatch) {
                const tools = [...(updated.tools || [])];
                const inputMatch = fcPart.match(/[=,>]\s*(\{[\s\S]*)/);
                tools.push({
                  id: `${toolMatch[1]}-txt-${Date.now()}`,
                  name: toolMatch[1],
                  running: true,
                  expanded: false,
                  input: inputMatch ? inputMatch[1].replace(/<\/function>?\s*$/, '').trim() : '',
                  result: '',
                  is_error: false,
                });
                updated.tools = tools;
              }
            }
            return [...prev.slice(0, -1), updated];
          }
          return [...prev, { id: ++msgId, role: 'agent', text: data.content, meta: '', streaming: true, tools: [] }];
        });
        scrollToBottom();
        break;
      }

      case 'tool_start': {
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last && last.streaming) {
            const tools: ToolCard[] = [...(last.tools || []), {
              id: `${data.tool}-${Date.now()}`,
              name: data.tool,
              running: true,
              expanded: false,
              input: '',
              result: '',
              is_error: false,
            }];
            return [...prev.slice(0, -1), { ...last, tools }];
          }
          return prev;
        });
        scrollToBottom();
        break;
      }

      case 'tool_end': {
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last?.tools) {
            const tools = [...last.tools];
            for (let i = tools.length - 1; i >= 0; i--) {
              if (tools[i].name === data.tool && tools[i].running) {
                tools[i] = { ...tools[i], input: data.input || '' };
                break;
              }
            }
            return [...prev.slice(0, -1), { ...last, tools }];
          }
          return prev;
        });
        break;
      }

      case 'tool_result': {
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last?.tools) {
            const tools = [...last.tools];
            for (let i = tools.length - 1; i >= 0; i--) {
              if (tools[i].name === data.tool && tools[i].running) {
                const updated: ToolCard = { ...tools[i], running: false, result: data.result || '', is_error: !!data.is_error };
                // Extract image URLs from image_generate / browser_screenshot
                if ((data.tool === 'image_generate' || data.tool === 'browser_screenshot') && !data.is_error) {
                  try {
                    const parsed = JSON.parse(data.result || '');
                    if (parsed.image_urls?.length) updated._imageUrls = parsed.image_urls;
                  } catch { /* not JSON */ }
                }
                tools[i] = updated;
                break;
              }
            }
            return [...prev.slice(0, -1), { ...last, tools }];
          }
          return prev;
        });
        scrollToBottom();
        break;
      }

      case 'response': {
        clearTypingTimeout();
        if (data.context_pressure) setContextPressure(data.context_pressure);

        setMessages((prev) => {
          // Collect streamed text + tools
          let streamedText = '';
          let streamedTools: ToolCard[] = [];
          prev.forEach((m) => {
            if (m.streaming && !m.thinking && m.role === 'agent') {
              streamedText += m.text || '';
              streamedTools = streamedTools.concat(m.tools || []);
            }
          });
          streamedTools = streamedTools.map((t) => {
            const finished = { ...t, running: false };
            if (t.id.includes('-txt-') && !t.result) {
              finished.result = 'Model attempted this call as text (not executed)';
              finished.is_error = true;
            }
            return finished;
          });

          const cleaned = prev.filter((m) => !m.thinking && !m.streaming);
          let meta = `${data.input_tokens || 0} in / ${data.output_tokens || 0} out`;
          if (data.cost_usd != null) meta += ` | $${data.cost_usd.toFixed(4)}`;
          if (data.iterations) meta += ` | ${data.iterations} iter`;
          if (data.fallback_model) meta += ` | fallback: ${data.fallback_model}`;

          let finalText = (data.content?.trim()) ? data.content : streamedText;
          finalText = sanitizeToolText(finalText);

          return [...cleaned, {
            id: ++msgId,
            role: 'agent' as const,
            text: finalText,
            meta,
            tools: streamedTools,
            ts: Date.now(),
          }];
        });

        setSending(false);
        scrollToBottom();

        // Process queue
        setTimeout(() => processQueue(), 50);
        break;
      }

      case 'silent_complete': {
        clearTypingTimeout();
        setMessages((prev) => prev.filter((m) => !m.thinking && !m.streaming));
        setSending(false);
        setTimeout(() => processQueue(), 50);
        break;
      }

      case 'error': {
        clearTypingTimeout();
        setMessages((prev) => {
          const cleaned = prev.filter((m) => !m.thinking && !m.streaming);
          return [...cleaned, { id: ++msgId, role: 'system', text: `Error: ${data.content}`, meta: '', tools: [], ts: Date.now() }];
        });
        setSending(false);
        scrollToBottom();
        setTimeout(() => processQueue(), 50);
        break;
      }

      case 'command_result': {
        if (data.context_pressure) setContextPressure(data.context_pressure);
        setMessages((prev) => [...prev, { id: ++msgId, role: 'system', text: data.message || 'Command executed.', meta: '', tools: [] }]);
        scrollToBottom();
        break;
      }

      case 'canvas': {
        const canvasHtml = `<div class="canvas-panel"><iframe sandbox="allow-scripts" srcdoc="${(data.html || '').replace(/"/g, '&quot;')}" style="width:100%;min-height:300px;border:none;background:#fff;" loading="lazy"></iframe></div>`;
        setMessages((prev) => [...prev, { id: ++msgId, role: 'agent', text: canvasHtml, meta: 'canvas', isHtml: true, tools: [] }]);
        scrollToBottom();
        break;
      }

      case 'pong': break;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollToBottom, resetTypingTimeout, clearTypingTimeout]);

  // Process queued messages
  const processQueue = useCallback(() => {
    if (!messageQueueRef.current.length || sendingRef.current) return;
    const next = messageQueueRef.current.shift()!;
    _sendPayload(next.text, next.files, next.images);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Session management
  const loadSessions = useCallback(async (agentId: string) => {
    try {
      const data = await api.get(`/api/agents/${agentId}/sessions`);
      // API returns { sessions: [...] }
      const list = data.sessions || data;
      setSessions(Array.isArray(list) ? list : []);
    } catch { /* silent */ }
  }, []);

  const loadSession = useCallback(async (agentId: string) => {
    try {
      const data: { session_id?: string; messages?: Array<{ role: string; content: string; tools?: Array<{ name: string; input?: string; result?: string; is_error?: boolean }> }> } =
        await api.get(`/api/agents/${agentId}/session`);
      if (data.session_id) setCurrentSessionId(data.session_id);
      if (data.messages?.length) {
        const loaded: ChatMessage[] = data.messages.map((m) => {
          const role = m.role === 'User' ? 'user' as const : m.role === 'System' ? 'system' as const : 'agent' as const;
          let text = typeof m.content === 'string' ? m.content : JSON.stringify(m.content);
          text = sanitizeToolText(text);
          const tools: ToolCard[] = (m.tools || []).map((t, idx) => ({
            id: `${t.name || 'tool'}-hist-${idx}`,
            name: t.name || 'unknown',
            running: false,
            expanded: false,
            input: t.input || '',
            result: t.result || '',
            is_error: !!t.is_error,
          }));
          return { id: ++msgId, role, text, meta: '', tools };
        });
        setMessages(loaded);
      }
    } catch { /* silent */ }
  }, []);

  // Connect WebSocket to agent
  const connectWs = useCallback((agentId: string) => {
    if (wsAgentRef.current === agentId) return;
    wsAgentRef.current = agentId;

    api.wsConnect(agentId, {
      onOpen: () => setWsConnected(true),
      onMessage: (data) => handleWsMessage(data),
      onClose: () => {
        setWsConnected(false);
        wsAgentRef.current = null;
      },
    });
  }, [handleWsMessage]);

  // Create a new session for current agent
  const createSession = useCallback(async () => {
    if (!currentAgent) return;
    try {
      await api.post(`/api/agents/${currentAgent.id}/sessions`, {});
      setMessages([]);
      await loadSessions(currentAgent.id);
      await loadSession(currentAgent.id);
    } catch { /* silent */ }
  }, [currentAgent, loadSessions, loadSession]);

  // Switch to a specific session
  const switchSession = useCallback(async (sessionId: string) => {
    if (!currentAgent) return;
    try {
      await api.post(`/api/agents/${currentAgent.id}/sessions/${sessionId}/switch`, {});
      setMessages([]);
      await loadSession(currentAgent.id);
      // Reconnect WS to pick up new session context
      wsAgentRef.current = null;
      connectWs(currentAgent.id);
    } catch { /* silent */ }
  }, [currentAgent, loadSession, connectWs]);

  // Select an agent
  const selectAgent = useCallback((agent: Agent) => {
    setCurrentAgent(agent);
    setMessages([]);
    connectWs(agent.id);

    // Load existing session + sessions list
    api.get(`/api/agents/${agent.id}/session`).then((data: { session_id?: string; messages?: Array<{ role: string; content: string; tools?: Array<{ name: string; input?: string; result?: string; is_error?: boolean }> }> }) => {
      if (data.session_id) setCurrentSessionId(data.session_id);
      if (data.messages?.length) {
        const loaded: ChatMessage[] = data.messages.map((m) => {
          const role = m.role === 'User' ? 'user' as const : m.role === 'System' ? 'system' as const : 'agent' as const;
          let text = typeof m.content === 'string' ? m.content : JSON.stringify(m.content);
          text = sanitizeToolText(text);
          const tools: ToolCard[] = (m.tools || []).map((t, idx) => ({
            id: `${t.name || 'tool'}-hist-${idx}`,
            name: t.name || 'unknown',
            running: false,
            expanded: false,
            input: t.input || '',
            result: t.result || '',
            is_error: !!t.is_error,
          }));
          return { id: ++msgId, role, text, meta: '', tools };
        });
        setMessages(loaded);
      }
    }).catch(() => { /* silent */ });

    loadSessions(agent.id);
  }, [connectWs, loadSessions]);

  // Internal send payload — WS first, HTTP fallback
  const _sendPayload = useCallback(async (finalText: string, uploadedFiles: UploadedFile[], _msgImages: UploadedFile[]) => {
    setSending(true);

    // Try WebSocket first
    const wsPayload: { type: 'message'; content: string; attachments?: UploadedFile[] } = { type: 'message', content: finalText };
    if (uploadedFiles?.length) wsPayload.attachments = uploadedFiles;
    if (api.wsSend(wsPayload)) {
      setMessages((prev) => [...prev, { id: ++msgId, role: 'agent', text: '', meta: '', thinking: true, streaming: true, tools: [], ts: Date.now() }]);
      scrollToBottom();
      return;
    }

    // HTTP fallback
    setMessages((prev) => [...prev, { id: ++msgId, role: 'agent', text: '', meta: '', thinking: true, tools: [], ts: Date.now() }]);
    scrollToBottom();

    try {
      const httpBody: { message: string; attachments?: UploadedFile[] } = { message: finalText };
      if (uploadedFiles?.length) httpBody.attachments = uploadedFiles;
      const res = await api.post(`/api/agents/${currentAgent?.id}/message`, httpBody);
      setMessages((prev) => {
        const cleaned = prev.filter((m) => !m.thinking);
        let meta = `${res.input_tokens || 0} in / ${res.output_tokens || 0} out`;
        if (res.cost_usd != null) meta += ` | $${res.cost_usd.toFixed(4)}`;
        if (res.iterations) meta += ` | ${res.iterations} iter`;
        return [...cleaned, { id: ++msgId, role: 'agent' as const, text: res.response, meta, tools: [], ts: Date.now() }];
      });
    } catch (e: unknown) {
      const errMsg = e instanceof Error ? e.message : 'Unknown error';
      setMessages((prev) => {
        const cleaned = prev.filter((m) => !m.thinking);
        return [...cleaned, { id: ++msgId, role: 'system' as const, text: `Error: ${errMsg}`, meta: '', tools: [], ts: Date.now() }];
      });
    }

    setSending(false);
    scrollToBottom();
    setTimeout(() => processQueue(), 50);
  }, [currentAgent, scrollToBottom, processQueue]);

  // Send message — port from sendMessage()
  const sendMessage = useCallback(async () => {
    if (!currentAgent || (!inputText.trim() && !attachments.length)) return;
    const text = inputText.trim();
    setInputText('');

    // Upload attachments if any
    let fileRefs: string[] = [];
    let uploadedFiles: UploadedFile[] = [];
    if (attachments.length) {
      for (const att of attachments) {
        try {
          const res = await api.upload(currentAgent.id, att.file);
          fileRefs.push(`[File: ${att.file.name}]`);
          uploadedFiles.push(res);
        } catch {
          fileRefs.push(`[File: ${att.file.name} (upload failed)]`);
        }
      }
      // Clean up previews
      attachments.forEach((att) => { if (att.preview) URL.revokeObjectURL(att.preview); });
      setAttachments([]);
    }

    // Build final message text
    let finalText = text;
    if (fileRefs.length) {
      finalText = (text ? text + '\n' : '') + fileRefs.join('\n');
    }

    const msgImages = uploadedFiles.filter((f) => f.content_type?.startsWith('image/'));

    // Show user message immediately
    setMessages((prev) => [...prev, { id: ++msgId, role: 'user', text: finalText, meta: '', tools: [], images: msgImages, ts: Date.now() }]);
    scrollToBottom();

    // If already streaming, queue
    if (sendingRef.current) {
      messageQueueRef.current.push({ text: finalText, files: uploadedFiles, images: msgImages });
      return;
    }

    _sendPayload(finalText, uploadedFiles, msgImages);
  }, [currentAgent, inputText, attachments, scrollToBottom, _sendPayload]);

  // Stop current agent run
  const stopAgent = useCallback(async () => {
    if (!currentAgent) return;
    try {
      const res = await api.post(`/api/agents/${currentAgent.id}/stop`, {});
      setMessages((prev) => [...prev, { id: ++msgId, role: 'system', text: res.message || 'Run cancelled', meta: '', tools: [], ts: Date.now() }]);
      setSending(false);
      scrollToBottom();
    } catch { /* silent */ }
  }, [currentAgent, scrollToBottom]);

  // File attachment handling
  const addFiles = useCallback((files: FileList) => {
    const allowed = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'text/plain', 'application/pdf', 'text/markdown', 'application/json', 'text/csv'];
    const allowedExts = ['.txt', '.pdf', '.md', '.json', '.csv'];
    const newAttachments: Attachment[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file.size > 10 * 1024 * 1024) continue;
      let typeOk = allowed.includes(file.type);
      if (!typeOk) {
        const ext = file.name.includes('.') ? file.name.substring(file.name.lastIndexOf('.')).toLowerCase() : '';
        typeOk = allowedExts.includes(ext) || file.type.startsWith('image/');
      }
      if (!typeOk) continue;

      const preview = file.type.startsWith('image/') ? URL.createObjectURL(file) : null;
      newAttachments.push({ file, preview, uploading: false });
    }

    setAttachments((prev) => [...prev, ...newAttachments]);
  }, []);

  const removeAttachment = useCallback((idx: number) => {
    setAttachments((prev) => {
      const att = prev[idx];
      if (att?.preview) URL.revokeObjectURL(att.preview);
      return [...prev.slice(0, idx), ...prev.slice(idx + 1)];
    });
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      api.wsDisconnect();
      clearTypingTimeout();
    };
  }, [clearTypingTimeout]);

  return {
    // State
    currentAgent,
    messages,
    inputText,
    sending,
    attachments,
    contextPressure,
    wsConnected,
    sessions,
    currentSessionId,

    // Setters
    setInputText,
    setMessages,

    // Actions
    selectAgent,
    sendMessage,
    stopAgent,
    addFiles,
    removeAttachment,
    scrollToBottom,
    loadSessions,
    loadSession,
    createSession,
    switchSession,
  };
}
