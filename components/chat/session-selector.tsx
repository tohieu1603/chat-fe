// Session selector dropdown — antd Popover style
'use client';

import { useState } from 'react';
import { Badge, Button, Popover, List, Typography, Space } from 'antd';
import { DesktopOutlined, PlusOutlined } from '@ant-design/icons';
import type { SessionInfo } from '@/lib/types';

const { Text } = Typography;

interface SessionSelectorProps {
  agentId: string;
  sessions: SessionInfo[];
  currentSessionId: string | null;
  onSwitch: (id: string) => void;
  onCreateNew: () => void;
  onRefresh: () => void;
}

export default function SessionSelector({
  sessions, currentSessionId, onSwitch, onCreateNew, onRefresh,
}: SessionSelectorProps) {
  const [open, setOpen] = useState(false);

  const handleSwitch = (sessionId: string) => {
    onSwitch(sessionId);
    setOpen(false);
  };

  const handleNew = () => {
    onCreateNew();
    setOpen(false);
  };

  const content = (
    <div style={{ width: 260 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <Text strong style={{ fontSize: 13 }}>Sessions</Text>
        <Button size="small" type="text" icon={<PlusOutlined />} onClick={handleNew}>
          New
        </Button>
      </div>
      <List
        size="small"
        dataSource={sessions}
        locale={{ emptyText: 'No sessions' }}
        renderItem={(s) => {
          const isActive = s.session_id === currentSessionId || s.active;
          const label = s.label || `Session ${s.session_id.slice(0, 8)}`;
          return (
            <List.Item
              style={{
                cursor: 'pointer',
                padding: '8px 8px',
                borderRadius: 6,
                background: isActive ? 'rgba(255,92,0,0.08)' : undefined,
              }}
              onClick={() => handleSwitch(s.session_id)}
            >
              <Space>
                <Badge status={isActive ? 'success' : 'default'} />
                <div>
                  <Text style={{ fontSize: 13, fontWeight: isActive ? 600 : 400 }}>{label}</Text>
                  <br />
                  <Text type="secondary" style={{ fontSize: 11 }}>{s.message_count} messages</Text>
                </div>
              </Space>
            </List.Item>
          );
        }}
      />
    </div>
  );

  return (
    <Popover
      content={content}
      trigger="click"
      open={open}
      onOpenChange={(v) => { setOpen(v); if (v) onRefresh(); }}
      placement="bottomRight"
    >
      <Badge count={sessions.length > 1 ? sessions.length : 0} size="small" offset={[-2, 2]} color="#FF5C00">
        <Button size="small" icon={<DesktopOutlined />} />
      </Badge>
    </Popover>
  );
}
