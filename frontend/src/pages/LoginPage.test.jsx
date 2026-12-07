import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import Layout from '../components/Layout.jsx';
import LoginPage from './LoginPage.jsx';
import RequireAuth from '../components/RequireAuth.jsx';
import { AUTHOR, EMPTY_CATALOG, mockApi, renderApp, renderWithProviders } from '../test/utils.jsx';

const USER = { id: 'u1', name: 'Maja Novak', email: 'maja@example.com', role: 'USER' };

function mockLogin() {
  return mockApi({
    ...EMPTY_CATALOG,
    'POST /auth/login': ({ body }) => (body.password === 'pravilno123'
      ? { body: { token: 'jwt-token', user: USER } }
      : { status: 401, body: { error: { message: 'Napačen e-naslov ali geslo.' } } }),
  });
}

async function logIn(password = 'pravilno123') {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('E-naslov'), USER.email);
  await user.type(screen.getByLabelText('Geslo'), password);
  await user.click(screen.getByRole('button', { name: 'Prijava' }));
  return user;
}

describe('LoginPage (US-02)', () => {
  afterEach(() => vi.unstubAllGlobals());

  // AC2
  it('shows the server message when login fails', async () => {
    mockLogin();
    renderApp('/prijava');

    await logIn('napacno');

    expect(await screen.findByRole('alert')).toHaveTextContent('Napačen e-naslov ali geslo.');
    expect(screen.queryByRole('button', { name: 'Odjava' })).not.toBeInTheDocument();
  });

  it('requires both fields before sending a request', async () => {
    const fetchMock = mockLogin();
    renderApp('/prijava');

    await userEvent.setup().click(screen.getByRole('button', { name: 'Prijava' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Vnesite e-naslov in geslo.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  // AC1
  it('logs in, shows the user in the navigation and allows logout', async () => {
    mockLogin();
    renderApp('/prijava');

    const user = await logIn();

    // The session is set before the redirect renders, so wait for the target page itself.
    expect(await screen.findByRole('heading', { name: 'Raziskuj recepte' })).toBeInTheDocument();
    expect(screen.getByText(USER.name)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Odjava' }));
    expect(screen.getByRole('link', { name: 'Prijava' })).toBeInTheDocument();
  });

  // AC5
  it('keeps the token out of browser storage, so a reload requires a new login', async () => {
    mockLogin();
    const { unmount } = renderApp('/prijava');
    await logIn();
    await screen.findByText(USER.name);

    expect({ ...localStorage }).toEqual({});
    expect({ ...sessionStorage }).toEqual({});

    unmount();
    renderApp('/');
    expect(screen.getByRole('link', { name: 'Prijava' })).toBeInTheDocument();
  });
});

describe('RequireAuth', () => {
  afterEach(() => vi.unstubAllGlobals());

  const routes = (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<h1>Recepti</h1>} />
        <Route path="prijava" element={<LoginPage />} />
        <Route path="zasebno" element={<RequireAuth><h1>Zasebna stran</h1></RequireAuth>} />
        <Route path="admin" element={<RequireAuth roles={['ADMIN']}><h1>Admin</h1></RequireAuth>} />
      </Route>
    </Routes>
  );

  it('redirects guests to login and returns them after a successful login', async () => {
    mockLogin();
    renderWithProviders(routes, { route: '/zasebno' });

    expect(screen.getByRole('heading', { name: 'Prijava' })).toBeInTheDocument();
    await logIn();

    expect(await screen.findByRole('heading', { name: 'Zasebna stran' })).toBeInTheDocument();
  });

  it('blocks users without the required role', async () => {
    mockLogin();
    renderWithProviders(routes, { route: '/admin' });
    await logIn();

    expect(await screen.findByRole('heading', { name: 'Dostop ni dovoljen' })).toBeInTheDocument();
  });

  it.each([
    { path: '/priljubljeni', account: USER, heading: 'Priljubljeni recepti' },
    { path: '/moji-recepti', account: AUTHOR, heading: 'Moji recepti' },
  ])('logs out deliberately from $path without a session-expiry warning', async ({ path, account, heading }) => {
    mockApi({
      'GET /recipes/favorites': { body: { recipes: [{
        id: 'r1', title: 'Testni recept', prepMinutes: 10, baseServings: 2,
        category: { name: 'Juhe' },
      }] } },
      'GET /recipes/mine': { body: { recipes: [] } },
    });
    const user = userEvent.setup();
    renderApp(path, { user: account });
    expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument();
    if (path === '/priljubljeni') {
      expect(await screen.findByText('Testni recept')).toBeInTheDocument();
    }

    await user.click(screen.getByRole('button', { name: 'Odjava' }));

    expect(await screen.findByRole('heading', { name: 'Prijava' })).toBeInTheDocument();
    expect(screen.queryByText('Prijava je potrebna ali je potekla. Za nadaljevanje se prijavite.')).not.toBeInTheDocument();
    expect(screen.queryByText('Testni recept')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Priljubljeni recepti' })).not.toBeInTheDocument();
  });

  it.each(['/priljubljeni', '/moji-recepti'])('keeps the login warning for a guest opening %s directly', async (path) => {
    const fetchMock = mockApi({});
    renderApp(path);

    expect(await screen.findByRole('heading', { name: 'Prijava' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Prijava je potrebna ali je potekla.');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
