import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../auth/AuthProvider';
import { ProfilePage } from './ProfilePage';

const session = {
  user: {
    id: 'user-1',
    email: 'ana@example.com',
    name: 'Ana',
    photoUrl: null,
    preferredShift: 'ANY',
  },
  expiresAt: '2026-11-20T00:00:00.000Z',
};

function renderProfile() {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <ProfilePage />
      </AuthProvider>
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('ProfilePage', () => {
  it('shows the profile and clears it on logout', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => session,
      })
      .mockResolvedValueOnce({ ok: true, status: 204, json: async () => {} });
    vi.stubGlobal('fetch', fetchMock);

    renderProfile();

    expect(await screen.findByText('Ana')).toBeTruthy();
    expect(screen.getByText('ana@example.com')).toBeTruthy();

    screen.getByRole('button', { name: 'Cerrar sesión' }).click();

    await waitFor(() => expect(screen.queryByText('Ana')).toBeNull());
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:3000/api/auth/logout',
      expect.objectContaining({ method: 'POST' }),
    );
  });
});
