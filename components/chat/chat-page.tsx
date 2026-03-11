// Main chat page — antd Layout with theme switching
'use client';

import { useState, useCallback, useEffect } from 'react';
import { ConfigProvider, Layout, Tag, Space, Typography, theme as antTheme } from 'antd';
import { useChat } from '@/hooks/use-chat';
import Sidebar from './sidebar';
import AgentSelector from './agent-selector';
import ChatMessages from './chat-messages';
import ChatInput from './chat-input';
import SessionSelector from './session-selector';

const { Content } = Layout;
const { Text } = Typography;

function ChatLayout({ currentTheme, onThemeChange }: {
  currentTheme: 'light' | 'dark';
  onThemeChange: (t: 'light' | 'dark') => void;
}) {
  const {
    currentAgent, messages, inputText, sending, attachments, wsConnected,
    sessions, currentSessionId,
    setInputText, selectAgent, sendMessage, stopAgent, addFiles, removeAttachment,
    loadSessions, createSession, switchSession,
  } = useChat();

  const [activeNav, setActiveNav] = useState('chat');
  const { token } = antTheme.useToken();
  const modelShort = currentAgent?.model_name || '';

  return (
    <Layout style={{ minHeight: '100vh', background: token.colorBgLayout }}>
      <Sidebar
        currentAgent={currentAgent}
        wsConnected={wsConnected}
        activeNav={activeNav}
        onNavChange={setActiveNav}
        onThemeChange={onThemeChange}
        currentTheme={currentTheme}
      />

      <Content style={{
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        background: token.colorBgLayout,
      }}>
        {/* Header */}
        <div style={{
          padding: '10px 20px',
          borderBottom: `1px solid ${token.colorBorderSecondary}`,
          background: token.colorBgContainer,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexShrink: 0,
        }}>
          <AgentSelector currentAgent={currentAgent} onSelect={selectAgent} />

          <Space size={12}>
            {currentAgent && (
              <SessionSelector
                agentId={currentAgent.id}
                sessions={sessions}
                currentSessionId={currentSessionId}
                onSwitch={switchSession}
                onCreateNew={createSession}
                onRefresh={() => loadSessions(currentAgent.id)}
              />
            )}
            <Tag
              color={wsConnected ? 'success' : 'default'}
              style={{ margin: 0, fontSize: 11, fontWeight: 600 }}
            >
              {wsConnected ? 'READY' : 'OFFLINE'}
            </Tag>
          </Space>
        </div>

        {/* Chat area */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <ChatMessages messages={messages} />
          <ChatInput
            inputText={inputText}
            setInputText={setInputText}
            sending={sending}
            attachments={attachments}
            onSend={sendMessage}
            onStop={stopAgent}
            onAddFiles={addFiles}
            onRemoveAttachment={removeAttachment}
            disabled={!currentAgent}
          />
          {modelShort && (
            <div style={{ padding: '0 24px 8px', background: token.colorBgContainer }}>
              <Text type="secondary" style={{ fontSize: 11, fontFamily: 'monospace' }}>
                {modelShort}
              </Text>
            </div>
          )}
        </div>
      </Content>
    </Layout>
  );
}

export default function ChatPage() {
  const [currentTheme, setCurrentTheme] = useState<'light' | 'dark'>('light');

  const handleThemeChange = useCallback((theme: 'light' | 'dark') => {
    setCurrentTheme(theme);
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem('themeMode');
    if (saved === 'dark') handleThemeChange('dark');
    else if (saved === 'light') handleThemeChange('light');
    else if (window.matchMedia('(prefers-color-scheme: dark)').matches) handleThemeChange('dark');
  }, [handleThemeChange]);

  return (
    <ConfigProvider
      theme={{
        algorithm: currentTheme === 'dark' ? antTheme.darkAlgorithm : antTheme.defaultAlgorithm,
        token: {
          colorPrimary: '#FF5C00',
          borderRadius: 8,
        },
      }}
    >
      <ChatLayout currentTheme={currentTheme} onThemeChange={handleThemeChange} />
    </ConfigProvider>
  );
}
