// Types ported from OpenFang chat.js + api.js

export interface Agent {
  id: string;
  name: string;
  model_name?: string;
  model_provider?: string;
  system_prompt?: string;
  status?: string;
}

export interface ToolCard {
  id: string;
  name: string;
  running: boolean;
  expanded: boolean;
  input: string;
  result: string;
  is_error: boolean;
  _imageUrls?: string[];
  _audioFile?: string;
  _audioDuration?: number;
}

export interface ChatMessage {
  id: number;
  role: 'user' | 'agent' | 'system';
  text: string;
  meta: string;
  tools: ToolCard[];
  thinking?: boolean;
  streaming?: boolean;
  isHtml?: boolean;
  images?: { file_id: string; filename: string; content_type: string }[];
  ts?: number;
  _copied?: boolean;
  _reasoning?: string;
  _toolTextDetected?: boolean;
}

export interface UploadedFile {
  file_id: string;
  filename: string;
  content_type: string;
  transcription?: string;
}

export interface Attachment {
  file: File;
  preview: string | null;
  uploading: boolean;
}

// WebSocket incoming message types
export type WsIncoming =
  | { type: 'connected' }
  | { type: 'thinking'; level?: string }
  | { type: 'typing'; state: 'start' | 'tool' | 'stop'; tool?: string }
  | { type: 'phase'; phase?: string; detail?: string }
  | { type: 'text_delta'; content: string }
  | { type: 'tool_start'; tool: string }
  | { type: 'tool_end'; tool: string; input?: string }
  | { type: 'tool_result'; tool: string; result?: string; is_error?: boolean }
  | { type: 'response'; content?: string; input_tokens?: number; output_tokens?: number; cost_usd?: number; iterations?: number; fallback_model?: string; context_pressure?: string }
  | { type: 'silent_complete' }
  | { type: 'error'; content: string }
  | { type: 'agents_updated'; agents?: Agent[] }
  | { type: 'command_result'; message?: string; context_pressure?: string }
  | { type: 'canvas'; title?: string; canvas_id?: string; html?: string }
  | { type: 'pong' };

export interface SessionInfo {
  session_id: string;
  message_count: number;
  created_at?: string;
  label?: string | null;
  active?: boolean;
  agent_id?: string;
  agent_name?: string;
}

// WebSocket outgoing payload
export interface WsOutgoing {
  type: 'message' | 'command';
  content?: string;
  command?: string;
  args?: string;
  attachments?: UploadedFile[];
}
