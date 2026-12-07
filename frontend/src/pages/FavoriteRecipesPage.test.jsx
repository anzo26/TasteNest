import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AUTHOR, mockApi, renderApp } from '../test/utils.jsx';

const USER = { id: 'user-1', name: 'Ula', role: 'USER' };
const RECIPE = {
  id: 'r1', title: 'Korenčkova juha', description: 'Kremna juha',
  prepMinutes: 35, baseServings: 4, category: { name: 'Juhe' },
};

describe('FavoriteRecipesPage (US-07)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([USER, AUTHOR])('shows private recipe cards and navigation for $role', async (account) => {
    const fetchMock = mockApi({ 'GET /recipes/favorites': { body: { recipes: [RECIPE] } } });
    renderApp('/priljubljeni', { user: account });
    expect(await screen.findByRole('link', { name: 'Odpri recept Korenčkova juha' }))
      .toHaveAttribute('href', '/recepti/r1');
    expect(screen.getByRole('link', { name: 'Priljubljeni recepti' })).toHaveAttribute('href', '/priljubljeni');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('distinguishes an empty list from loading and errors', async () => {
    let finishLoad;
    vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve) => { finishLoad = resolve; })));
    renderApp('/priljubljeni', { user: USER });
    expect(screen.getByRole('status')).toHaveTextContent('Nalaganje');
    await act(async () => finishLoad({ ok: true, status: 200, json: async () => ({ recipes: [] }) }));
    expect(await screen.findByText('Še nimate priljubljenih receptov')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('retries an API error and then shows cards', async () => {
    let attempts = 0;
    mockApi({ 'GET /recipes/favorites': () => {
      attempts += 1;
      return attempts === 1
        ? { status: 503, body: { error: { message: 'Začasna napaka.' } } }
        : { body: { recipes: [RECIPE] } };
    } });
    const user = userEvent.setup();
    renderApp('/priljubljeni', { user: USER });
    expect(await screen.findByRole('alert')).toHaveTextContent('Začasna napaka.');
    expect(screen.queryByText('Še nimate priljubljenih receptov')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Poskusi znova' }));
    expect(await screen.findByRole('link', { name: 'Odpri recept Korenčkova juha' })).toBeInTheDocument();
    expect(attempts).toBe(2);
  });

  it('keeps the error and retry action after another failed attempt', async () => {
    const fetchMock = mockApi({ 'GET /recipes/favorites': { status: 503, body: { error: { message: 'Začasna napaka.' } } } });
    const user = userEvent.setup();
    renderApp('/priljubljeni', { user: USER });
    await screen.findByRole('alert');
    await user.click(screen.getByRole('button', { name: 'Poskusi znova' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Začasna napaka.');
    expect(screen.getByRole('button', { name: 'Poskusi znova' })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('redirects guests and denies ADMIN without fetching private recipes', () => {
    const fetchMock = mockApi({});
    const guestView = renderApp('/priljubljeni');
    expect(screen.getByRole('heading', { name: 'Prijava' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Priljubljeni recepti' })).not.toBeInTheDocument();
    guestView.unmount();

    renderApp('/priljubljeni', { user: { ...USER, role: 'ADMIN' } });
    expect(screen.getByText('Dostop ni dovoljen')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Priljubljeni recepti' })).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
