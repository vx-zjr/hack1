import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';

export const AdminLayout = () => {
  const { user, logout } = useAuth(); const navigate = useNavigate();
  return <main className="app-shell"><header className="topbar"><div><p className="eyebrow">SEK // ADMIN</p><h1>管理控制台</h1></div><div className="top-actions"><span>{user?.username}</span><button onClick={() => void logout().then(() => navigate('/login'))}>退出</button></div></header>
    <nav className="admin-nav" aria-label="管理导航"><NavLink to="/admin/overview">概览</NavLink><NavLink to="/admin/users">用户</NavLink><NavLink to="/admin/resources">资源</NavLink><NavLink to="/admin/audit">审计</NavLink><NavLink to="/catalog">目录</NavLink></nav><Outlet /></main>;
};
