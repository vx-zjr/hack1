import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';

const fetchMock = vi.fn();
beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); });

describe('admin web shell', () => {
  it('shows login and server validation errors', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: 'UNAUTHENTICATED', message: 'Authentication required' } }), { status: 401 }));
    render(<App />); expect(await screen.findByRole('heading', { name: '资料管理入口' })).toBeInTheDocument();
  });

  it('renders a viewer catalog from the API', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ user: { id: 'u1', username: 'test', role: 'viewer', enabled: true } }), { status: 200 }));
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ resources: [{ id: 'r1', title: 'Manual', body: 'Read me', imageMime: 'image/png', imageSize: 10, publicationStatus: 'published' }] }), { status: 200 }));
    window.history.pushState({}, '', '/catalog'); render(<App />);
    expect(await screen.findByRole('heading', { name: '已发布资料' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('Manual')).toBeInTheDocument());
    expect(screen.getByRole('link', { name: '下载图片' })).toHaveAttribute('href', '/api/resources/r1/download');
  });
});
