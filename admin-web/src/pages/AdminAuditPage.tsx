import { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';

interface AuditLog { id: string; action: string; user_id: string | null; resource_id: string | null; created_at: number; }
export const AdminAuditPage = () => { const [logs, setLogs] = useState<AuditLog[]>([]); useEffect(() => { void apiFetch<{ logs: AuditLog[] }>('/api/audit-logs').then((data) => setLogs(data.logs)); }, []); return <section><h2>审计日志</h2><div className="table-wrap"><table><thead><tr><th>时间</th><th>动作</th><th>用户</th><th>资源</th></tr></thead><tbody>{logs.map((log) => <tr key={log.id}><td>{new Date(log.created_at).toLocaleString()}</td><td>{log.action}</td><td>{log.user_id ?? 'anonymous'}</td><td>{log.resource_id ?? '—'}</td></tr>)}</tbody></table></div></section>; };
