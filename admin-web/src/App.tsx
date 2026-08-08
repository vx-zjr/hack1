import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthProvider';
import { LoginPage } from './pages/LoginPage';
import { CatalogPage } from './pages/CatalogPage';
import { AdminLayout } from './components/AdminLayout';
import { AdminOverviewPage } from './pages/AdminOverviewPage';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { AdminResourcesPage } from './pages/AdminResourcesPage';
import { AdminAuditPage } from './pages/AdminAuditPage';
import './styles.css';

const Protected = ({ children }: { children: React.ReactNode }) => { const { user, loading } = useAuth(); if (loading) return <main className="loading">连接管理服务…</main>; return user ? children : <Navigate to="/login" replace />; };
const AdminOnly = ({ children }: { children: React.ReactNode }) => { const { user, loading } = useAuth(); if (loading) return <main className="loading">验证权限…</main>; return user?.role === 'admin' ? children : <Navigate to="/catalog" replace />; };

export const App = () => <AuthProvider><BrowserRouter><Routes>
  <Route path="/login" element={<LoginPage />} />
  <Route path="/catalog" element={<Protected><CatalogPage /></Protected>} />
  <Route path="/admin" element={<AdminOnly><AdminLayout /></AdminOnly>}>
    <Route index element={<Navigate to="overview" replace />} />
    <Route path="overview" element={<AdminOverviewPage />} />
    <Route path="users" element={<AdminUsersPage />} />
    <Route path="resources" element={<AdminResourcesPage />} />
    <Route path="audit" element={<AdminAuditPage />} />
  </Route>
  <Route path="*" element={<Navigate to="/catalog" replace />} />
</Routes></BrowserRouter></AuthProvider>;
