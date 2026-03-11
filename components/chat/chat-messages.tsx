// Message list — scrollable area
'use client';

import type { ChatMessage } from '@/lib/types';
import ChatMessageItem from './chat-message-item';

export default function ChatMessages({ messages }: { messages: ChatMessage[] }) {
  return (
    <div className="messages" id="messages">
      {messages.length === 0 && (
        <div className="empty-state">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.3 }}>
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
          <p className="text-dim text-sm mt-3">Select an agent and start chatting</p>
        </div>
      )}
      {messages.map((msg, idx) => {
        const isGrouped = idx > 0 && messages[idx - 1].role === msg.role && !msg.thinking && !messages[idx - 1].thinking;
        return <ChatMessageItem key={msg.id} msg={msg} isGrouped={isGrouped} />;
      })}
    </div>
  );
}
