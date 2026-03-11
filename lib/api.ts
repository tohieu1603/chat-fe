// API client + WebSocket manager — ported from OpenFang api.js
// Keeps same protocol: WS primary, HTTP fallback

import type { UploadedFile, WsIncoming, WsOutgoing } from './types';

type ConnectionState = 'connected' | 'reconnecting' | 'disconnected';

const MAX_RECONNECT = 5;

let _authToken = '';
let _ws: WebSocket | null = null;
let _wsConnected = false;
let _wsAgentId: string | null = null;
let _reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let _reconnectAttempts = 0;
let _reconnectAttempt = 0;
let _connectionState: ConnectionState = 'connected';
const _connectionListeners: ((state: ConnectionState) => void)[] = [];

// WS message callback
let _wsOnMessage: ((data: WsIncoming) => void) | null = null;
let _wsOnOpen: (() => void) | null = null;
let _wsOnClose: (() => void) | null = null;

// OpenFang backend — HTTP goes through Next.js rewrites, WS connects directly
const BACKEND_WS = process.env.NEXT_PUBLIC_OPENFANG_WS_URL || 'ws://127.0.0.1:50051';

function getBase(): string {
  if (typeof window === 'undefined') return '';
  // HTTP API goes through Next.js rewrite (same origin)
  return window.location.origin;
}

function getWsBase(): string {
  // WebSocket connects directly to OpenFang backend (no proxy)
  return BACKEND_WS;
}

function setConnectionState(state: ConnectionState) {
  if (_connectionState === state) return;
  _connectionState = state;
  _connectionListeners.forEach((fn) => fn(state));
}

function headers(): Record<string, string> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  if (_authToken) h['Authorization'] = `Bearer ${_authToken}`;
  return h;
}

function friendlyError(status: number, serverMsg: string): string {
  if (status === 0 || !status) return 'Cannot reach server — is it running?';
  if (status === 401) return 'Not authorized — check your API key';
  if (status === 403) return 'Permission denied';
  if (status === 404) return serverMsg || 'Resource not found';
  if (status === 429) return 'Rate limited — slow down and try again';
  if (status === 500) return 'Server error — check logs';
  if (status === 502 || status === 503) return 'Server unavailable';
  return serverMsg || `Unexpected error (${status})`;
}

async function request(method: string, path: string, body?: unknown) {
  const opts: RequestInit = { method, headers: headers() };
  if (body !== undefined) opts.body = JSON.stringify(body);
  try {
    const r = await fetch(getBase() + path, opts);
    if (_connectionState !== 'connected') setConnectionState('connected');
    if (!r.ok) {
      const text = await r.text();
      let msg = r.statusText;
      try {
        const json = JSON.parse(text);
        msg = json.error || r.statusText;
      } catch { /* use statusText */ }
      throw new Error(friendlyError(r.status, msg));
    }
    const ct = r.headers.get('content-type') || '';
    if (ct.includes('application/json')) return r.json();
    const t = await r.text();
    try { return JSON.parse(t); } catch { return { text: t }; }
  } catch (e: unknown) {
    if (e instanceof TypeError && e.message.includes('Failed to fetch')) {
      setConnectionState('disconnected');
      throw new Error('Cannot connect to server');
    }
    throw e;
  }
}

// Internal WS connect with auto-reconnect
function _doConnect(agentId: string) {
  try {
    let url = `${getWsBase()}/api/agents/${agentId}/ws`;
    if (_authToken) url += `?token=${encodeURIComponent(_authToken)}`;
    _ws = new WebSocket(url);

    _ws.onopen = () => {
      _wsConnected = true;
      _reconnectAttempts = 0;
      setConnectionState('connected');
      if (_reconnectAttempt > 0) _reconnectAttempt = 0;
      _wsOnOpen?.();
    };

    _ws.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data) as WsIncoming;
        _wsOnMessage?.(data);
      } catch { /* ignore parse errors */ }
    };

    _ws.onclose = (e) => {
      _wsConnected = false;
      _ws = null;
      if (_wsAgentId && _reconnectAttempts < MAX_RECONNECT && e.code !== 1000) {
        _reconnectAttempts++;
        _reconnectAttempt = _reconnectAttempts;
        setConnectionState('reconnecting');
        const delay = Math.min(1000 * Math.pow(2, _reconnectAttempts - 1), 10000);
        _reconnectTimer = setTimeout(() => _doConnect(_wsAgentId!), delay);
        return;
      }
      if (_wsAgentId && _reconnectAttempts >= MAX_RECONNECT) {
        setConnectionState('disconnected');
      }
      _wsOnClose?.();
    };

    _ws.onerror = () => {
      _wsConnected = false;
    };
  } catch {
    _wsConnected = false;
  }
}

// Public API — same interface as OpenFangAPI
export const api = {
  setAuthToken(token: string) { _authToken = token; },
  getToken() { return _authToken; },

  get(path: string) { return request('GET', path); },
  post(path: string, body?: unknown) { return request('POST', path, body); },
  put(path: string, body?: unknown) { return request('PUT', path, body); },
  del(path: string) { return request('DELETE', path); },

  upload(agentId: string, file: File): Promise<UploadedFile> {
    const hdrs: Record<string, string> = {
      'Content-Type': file.type || 'application/octet-stream',
      'X-Filename': file.name,
    };
    if (_authToken) hdrs['Authorization'] = `Bearer ${_authToken}`;
    return fetch(`${getBase()}/api/agents/${agentId}/upload`, {
      method: 'POST',
      headers: hdrs,
      body: file,
    }).then((r) => {
      if (!r.ok) throw new Error('Upload failed');
      return r.json();
    });
  },

  // WebSocket
  wsConnect(
    agentId: string,
    callbacks: {
      onOpen?: () => void;
      onMessage?: (data: WsIncoming) => void;
      onClose?: () => void;
    }
  ) {
    api.wsDisconnect();
    _wsOnOpen = callbacks.onOpen || null;
    _wsOnMessage = callbacks.onMessage || null;
    _wsOnClose = callbacks.onClose || null;
    _wsAgentId = agentId;
    _reconnectAttempts = 0;
    _doConnect(agentId);
  },

  wsDisconnect() {
    _wsAgentId = null;
    _reconnectAttempts = MAX_RECONNECT;
    if (_reconnectTimer) { clearTimeout(_reconnectTimer); _reconnectTimer = null; }
    if (_ws) { _ws.close(1000); _ws = null; }
    _wsConnected = false;
  },

  wsSend(data: WsOutgoing): boolean {
    if (_ws && _ws.readyState === WebSocket.OPEN) {
      _ws.send(JSON.stringify(data));
      return true;
    }
    return false;
  },

  isWsConnected() { return _wsConnected; },
  getConnectionState() { return _connectionState; },
  onConnectionChange(fn: (state: ConnectionState) => void) {
    _connectionListeners.push(fn);
  },
};
