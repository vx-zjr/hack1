import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthProvider';
import { LoginPage } from './pages/LoginPage';
import { CatalogPage } from './pages/CatalogPage';
import './styles.css';

const Protected = ({ children }: { children: React.ReactNode }) => { const { user, loading } = useAuth(); if (loading) return <main className="loading">连接管理服务…</main>; return user ? children : <Navigate to="/login" replace />; };
const AdminOnly = ({ children }: { children: React.ReactNode }) => { const { user, loading } = useAuth(); if (loading) return <main className="loading">验证权限…</main>; return user?.role === 'admin' ? children : <Navigate to="/catalog" replace />; };

export const App = () => <AuthProvider><BrowserRouter><Routes>
  <Route path="/login" element={<LoginPage />} />
  <Route path="/catalog" element={<Protected><CatalogPage /></Protected>} />
  <Route path="/admin/*" element={<AdminOnly><main className="app-shell"><h1>管理台正在加载</h1><p className="muted">资源与用户模块即将可用。</p></main></AdminOnly>} />
  <Route path="*" element={<Navigate to="/catalog" replace />} />
</Routes></BrowserRouter></AuthProvider>;
