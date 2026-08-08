import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';

const fetchMock = vi.fn();
beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); window.history.pushState({}, '', '/admin/overview'); });

describe('admin flows', () => {
  it('shows admin navigation and overview counts', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ user: { id: 'a1', username: 'admin', role: 'admin', enabled: true } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ users: [{ id: 'a1', username: 'admin', role: 'admin', enabled: true }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ resources: [] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ logs: [] }), { status: 200 }));
    render(<App />);
    expect(await screen.findByRole('heading', { name: '系统概览' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '用户' })).toBeInTheDocument();
    expect(await screen.findByText('1')).toBeInTheDocument();
  });

  it('redirects a viewer away from admin routes', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ user: { id: 'u1', username: 'test', role: 'viewer', enabled: true } }), { status: 200 }));
    render(<App />);
    await waitFor(() => expect(window.location.pathname).toBe('/catalog'));
  });
});
