import { useState } from 'react';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { useNavigate } from 'react-router-dom';

export const LoginPage = () => {
  const { login } = useAuth(); const navigate = useNavigate(); const [username, setUsername] = useState(''); const [password, setPassword] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (event: React.FormEvent) => { event.preventDefault(); setError(''); setBusy(true); try { await login(username, password); navigate('/catalog'); } catch (cause) { setError(cause instanceof ApiError ? cause.message : '登录失败，请稍后重试'); } finally { setBusy(false); } };
  return <main className="auth-shell"><form className="auth-card" onSubmit={submit}>
    <p className="eyebrow">SEK // ADMIN CONSOLE</p><h1>资料管理入口</h1><p className="muted">登录后查看已发布资料，管理员可上传和发布内容。</p>
    <label>用户名<input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" required /></label>
    <label>密码<input value={password} onChange={(event) => setPassword(event.target.value)} type="password" autoComplete="current-password" required /></label>
    {error && <p className="error" role="alert">{error}</p>}
    <button className="primary" disabled={busy}>{busy ? '验证中…' : '登录'}</button>
  </form></main>;
};
