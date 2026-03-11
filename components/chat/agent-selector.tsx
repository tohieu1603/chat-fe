// Agent selector — antd Select style
'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Select, Typography } from 'antd';
import { api } from '@/lib/api';
import type { Agent } from '@/lib/types';

const { Text } = Typography;

interface AgentSelectorProps {
  currentAgent: Agent | null;
  onSelect: (agent: Agent) => void;
  autoSelect?: boolean;
}

export default function AgentSelector({ currentAgent, onSelect, autoSelect = true }: AgentSelectorProps) {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const autoSelectedRef = useRef(false);

  const fetchAgents = useCallback(async () => {
    try {
      const data = await api.get('/api/agents');
      const list = Array.isArray(data) ? data : data.agents || [];
      setAgents(list);
      if (autoSelect && !autoSelectedRef.current && list.length > 0 && !currentAgent) {
        autoSelectedRef.current = true;
        onSelect(list[0]);
      }
    } catch {
      setAgents([]);
    } finally {
      setLoading(false);
    }
  }, [autoSelect, currentAgent, onSelect]);

  useEffect(() => { fetchAgents(); }, [fetchAgents]);

  return (
    <Select
      value={currentAgent?.id || undefined}
      placeholder="Select Agent"
      loading={loading}
      style={{ minWidth: 200 }}
      onChange={(value) => {
        const agent = agents.find((a) => a.id === value);
        if (agent) onSelect(agent);
      }}
      options={agents.map((a) => ({
        value: a.id,
        label: (
          <div>
            <Text strong style={{ fontSize: 13 }}>{a.name}</Text>
            <Text type="secondary" style={{ fontSize: 11, marginLeft: 8 }}>{a.model_name || 'no model'}</Text>
          </div>
        ),
      }))}
      notFoundContent={loading ? 'Loading...' : 'No agents'}
    />
  );
}
