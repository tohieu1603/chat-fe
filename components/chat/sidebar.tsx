// Sidebar — fully antd themed
'use client';

import { useState, useEffect, useCallback } from 'react';
import { Layout, Menu, Typography, Badge, Space, Segmented, Tag, Divider, theme as antTheme } from 'antd';
import {
  MessageOutlined,
  DesktopOutlined,
  SunOutlined,
  MoonOutlined,
  LaptopOutlined,
  ApiOutlined,
} from '@ant-design/icons';
import type { Agent } from '@/lib/types';

const { Sider } = Layout;
const { Text } = Typography;

interface SidebarProps {
  currentAgent: Agent | null;
  wsConnected: boolean;
  activeNav: string;
  onNavChange: (nav: string) => void;
  onThemeChange: (theme: 'light' | 'dark') => void;
  currentTheme: 'light' | 'dark';
}

type ThemeMode = 'light' | 'system' | 'dark';

export default function Sidebar({
  currentAgent, wsConnected, activeNav, onNavChange,
  onThemeChange, currentTheme,
}: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [themeMode, setThemeMode] = useState<ThemeMode>('system');
  const { token } = antTheme.useToken();

  useEffect(() => {
    const saved = localStorage.getItem('themeMode') as ThemeMode | null;
    if (saved) {
      setThemeMode(saved);
      applyThemeMode(saved);
    } else {
      applyThemeMode('system');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyThemeMode = useCallback((mode: ThemeMode) => {
    let resolved: 'light' | 'dark';
    if (mode === 'system') {
      resolved = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } else {
      resolved = mode;
    }
    onThemeChange(resolved);
  }, [onThemeChange]);

  const handleThemeChange = useCallback((value: string | number) => {
    const mode = value as ThemeMode;
    setThemeMode(mode);
    localStorage.setItem('themeMode', mode);
    applyThemeMode(mode);
  }, [applyThemeMode]);

  const modelLabel = currentAgent
    ? [currentAgent.model_provider, currentAgent.model_name].filter(Boolean).join(':')
    : null;

  const menuItems = [
    {
      key: 'chat-group',
      label: 'CHAT',
      type: 'group' as const,
      children: [
        { key: 'chat', icon: <MessageOutlined />, label: 'Chat' },
      ],
    },
    {
      key: 'agents-group',
      label: 'AGENTS',
      type: 'group' as const,
      children: [
        { key: 'sessions', icon: <DesktopOutlined />, label: 'Sessions' },
      ],
    },
  ];

  const siderBg = token.colorBgContainer;

  return (
    <Sider
      collapsible
      collapsed={collapsed}
      onCollapse={setCollapsed}
      width={230}
      collapsedWidth={64}
      style={{
        background: siderBg,
        borderRight: `1px solid ${token.colorBorderSecondary}`,
        overflow: 'auto',
        height: '100vh',
        position: 'sticky',
        top: 0,
        left: 0,
        display: 'flex',
        flexDirection: 'column',
      }}
      trigger={null}
    >
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        {/* Brand */}
        <div style={{
          padding: collapsed ? '16px 8px 14px' : '16px 20px 14px',
          borderBottom: `1px solid ${token.colorBorderSecondary}`,
          textAlign: collapsed ? 'center' : 'left',
        }}>
          <Text strong style={{ color: '#FF5C00', fontSize: 14, letterSpacing: '0.08em' }}>
            {collapsed ? 'CC' : 'CHATCHANEL'}
          </Text>
          {!collapsed && (
            <div style={{ fontSize: 10, color: token.colorTextQuaternary, fontFamily: 'monospace', marginTop: 2 }}>
              v0.1.0
            </div>
          )}
        </div>

        {/* Agent info card */}
        {currentAgent && !collapsed && (
          <div style={{
            padding: '12px 20px',
            borderBottom: `1px solid ${token.colorBorderSecondary}`,
          }}>
            <Space direction="vertical" size={4} style={{ width: '100%' }}>
              <Space size={8} align="center">
                <ApiOutlined style={{ color: token.colorPrimary, fontSize: 14 }} />
                <Text strong style={{ fontSize: 13 }}>{currentAgent.name}</Text>
              </Space>
              {modelLabel && (
                <Tag
                  color="default"
                  style={{
                    fontSize: 10,
                    fontFamily: 'monospace',
                    margin: 0,
                    padding: '0 6px',
                    borderRadius: 4,
                  }}
                >
                  {modelLabel}
                </Tag>
              )}
              <Space size={6} style={{ marginTop: 2 }}>
                <Badge status={wsConnected ? 'success' : 'error'} />
                <Text style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: wsConnected ? token.colorSuccess : token.colorTextQuaternary,
                }}>
                  {wsConnected ? 'READY' : 'OFFLINE'}
                </Text>
                {wsConnected && (
                  <Tag color="orange" style={{ fontSize: 9, lineHeight: '16px', margin: 0, padding: '0 4px' }}>
                    WS
                  </Tag>
                )}
              </Space>
            </Space>
          </div>
        )}

        {/* Navigation */}
        <div style={{ flex: 1, overflow: 'auto' }}>
          <Menu
            mode="inline"
            selectedKeys={[activeNav]}
            onClick={({ key }) => onNavChange(key)}
            items={menuItems}
            style={{
              background: 'transparent',
              border: 'none',
            }}
          />
        </div>

        {/* Collapse toggle */}
        <Divider style={{ margin: 0 }} />

        {/* Theme switcher */}
        <div style={{
          padding: collapsed ? '12px 8px' : '12px 16px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 8,
        }}>
          {collapsed ? (
            <button
              onClick={() => handleThemeChange(
                themeMode === 'dark' ? 'light' : themeMode === 'light' ? 'system' : 'dark'
              )}
              style={{
                background: token.colorBgElevated,
                border: `1px solid ${token.colorBorderSecondary}`,
                borderRadius: 6,
                padding: '4px 8px',
                cursor: 'pointer',
                color: token.colorTextSecondary,
                fontSize: 14,
                width: 32,
                height: 32,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {themeMode === 'dark' ? <MoonOutlined /> : themeMode === 'light' ? <SunOutlined /> : <LaptopOutlined />}
            </button>
          ) : (
            <Segmented
              size="small"
              value={themeMode}
              onChange={handleThemeChange}
              options={[
                { value: 'light', icon: <SunOutlined /> },
                { value: 'system', icon: <LaptopOutlined /> },
                { value: 'dark', icon: <MoonOutlined /> },
              ]}
              block
            />
          )}

          {/* Collapse button */}
          <button
            onClick={() => setCollapsed(!collapsed)}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              color: token.colorTextQuaternary,
              fontSize: 16,
              padding: '4px 0',
              width: '100%',
              textAlign: 'center',
            }}
          >
            {collapsed ? '»' : '«'}
          </button>
        </div>
      </div>
    </Sider>
  );
}
