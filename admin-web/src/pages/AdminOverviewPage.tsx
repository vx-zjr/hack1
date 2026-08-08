import { useEffect, useState } from 'react';
import { apiFetch, type Resource, type User } from '../api/client';

export const AdminOverviewPage = () => {
  const [users, setUsers] = useState<User[]>([]); const [resources, setResources] = useState<Resource[]>([]); const [logs, setLogs] = useState<unknown[]>([]); const [error, setError] = useState('');
  useEffect(() => { void Promise.all([apiFetch<{ users: User[] }>('/api/users'), apiFetch<{ resources: Resource[] }>('/api/resources?status=draft'), apiFetch<{ logs: unknown[] }>('/api/audit-logs')]).then(([u, r, l]) => { setUsers(u.users); setResources(r.resources); setLogs(l.logs); }).catch((cause) => setError(cause instanceof Error ? cause.message : '加载失败')); }, []);
  return <section><h2>系统概览</h2>{error && <p className="error">{error}</p>}<div className="stats-grid"><div className="stat-card"><span>用户</span><strong>{users.length}</strong></div><div className="stat-card"><span>待发布</span><strong>{resources.length}</strong></div><div className="stat-card"><span>审计事件</span><strong>{logs.length}</strong></div></div></section>;
};
