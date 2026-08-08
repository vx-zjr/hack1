import { useEffect, useState } from 'react';
import { apiFetch, type User } from '../api/client';

export const AdminUsersPage = () => {
  const [users, setUsers] = useState<User[]>([]); const [username, setUsername] = useState(''); const [password, setPassword] = useState(''); const [error, setError] = useState('');
  const load = async () => { try { setUsers((await apiFetch<{ users: User[] }>('/api/users')).users); } catch (cause) { setError(cause instanceof Error ? cause.message : '加载失败'); } };
  useEffect(() => { void load(); }, []);
  const create = async (event: React.FormEvent) => { event.preventDefault(); setError(''); try { await apiFetch('/api/users', { method: 'POST', body: JSON.stringify({ username, password, role: 'viewer' }) }); setUsername(''); setPassword(''); await load(); } catch (cause) { setError(cause instanceof Error ? cause.message : '创建失败'); } };
  const toggle = async (user: User) => { try { await apiFetch(`/api/users/${user.id}`, { method: 'PATCH', body: JSON.stringify({ enabled: !user.enabled }) }); await load(); } catch (cause) { setError(cause instanceof Error ? cause.message : '更新失败'); } };
  return <section><div className="section-heading"><div><h2>用户管理</h2><p className="muted">创建账号、停用访问和查看角色。</p></div></div>{error && <p className="error">{error}</p>}<form className="inline-form" onSubmit={create}><input aria-label="新用户名" placeholder="新用户名" value={username} onChange={(event) => setUsername(event.target.value)} required /><input aria-label="初始密码" placeholder="至少 8 位密码" value={password} onChange={(event) => setPassword(event.target.value)} type="password" required /><button className="primary" type="submit">创建 viewer</button></form><div className="table-wrap"><table><thead><tr><th>用户名</th><th>角色</th><th>状态</th><th /></tr></thead><tbody>{users.map((user) => <tr key={user.id}><td>{user.username}</td><td>{user.role}</td><td>{user.enabled ? '启用' : '停用'}</td><td><button onClick={() => void toggle(user)}>{user.enabled ? '停用' : '启用'}</button></td></tr>)}</tbody></table></div></section>;
};
