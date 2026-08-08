import { useEffect, useState } from 'react';
import { apiFetch, type Resource } from '../api/client';
import { useAuth } from '../auth/AuthProvider';

export const CatalogPage = () => {
  const { user, logout } = useAuth(); const [resources, setResources] = useState<Resource[]>([]); const [error, setError] = useState('');
  useEffect(() => { void apiFetch<{ resources: Resource[] }>('/api/resources').then((data) => setResources(data.resources)).catch((cause) => setError(cause instanceof Error ? cause.message : '加载失败')); }, []);
  return <main className="app-shell"><header className="topbar"><div><p className="eyebrow">SEK // CATALOG</p><h1>已发布资料</h1></div><div className="top-actions"><span>{user?.username} · {user?.role}</span>{user?.role === 'admin' && <a href="/admin/overview">管理台</a>}<button onClick={() => void logout()}>退出</button></div></header>
    {error && <p className="error" role="alert">{error}</p>}{!error && resources.length === 0 && <p className="empty">暂无已发布资料。</p>}
    <section className="resource-grid">{resources.map((resource) => <article className="resource-card" key={resource.id}><div><span className="status">{resource.publicationStatus}</span><h2>{resource.title}</h2><p>{resource.body}</p></div>{resource.imageMime && <a className="download" href={`/api/resources/${resource.id}/download`}>下载图片</a>}</article>)}</section>
  </main>;
};
