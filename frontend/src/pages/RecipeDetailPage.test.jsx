import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, Route, Routes } from 'react-router';
import RecipeDetailPage from './RecipeDetailPage.jsx';
import { AUTHOR, EMPTY_CATALOG, mockApi, renderApp, renderWithProviders } from '../test/utils.jsx';

const RECIPE = {
  id: 'r1',
  title: 'Korenčkova juha',
  description: 'Kremna juha brez smetane.',
  instructions: 'Prepraži čebulo.\nDodaj korenje in kuhaj.',
  prepMinutes: 35,
  baseServings: 4,
  status: 'PUBLISHED',
  author: { id: AUTHOR.id, name: AUTHOR.name },
  category: { id: 'cat-soup', name: 'Juhe' },
  ingredients: [
    { ingredientId: 'i1', name: 'korenje', quantity: 0.6, unit: 'kg' },
    { ingredientId: 'i2', name: 'čebula', quantity: 1, unit: 'kos' },
  ],
};

describe('RecipeDetailPage (US-04)', () => {
  afterEach(() => vi.unstubAllGlobals());

  // AC4 – public details without login
  it('shows the full recipe to guests', async () => {
    mockApi({ 'GET /recipes/r1': { body: { recipe: RECIPE } } });
    renderApp('/recepti/r1');

    expect(await screen.findByRole('heading', { name: 'Korenčkova juha' })).toBeInTheDocument();
    expect(screen.getByText(`Avtor: ${AUTHOR.name} · 35 min · 4 porcije`)).toBeInTheDocument();
    expect(screen.getByText('0,6 kg korenje')).toBeInTheDocument();
    expect(screen.getByText('1 kos čebula')).toBeInTheDocument();
    expect(screen.getByText(/Dodaj korenje in kuhaj/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Uredi recept' })).not.toBeInTheDocument();
  });

  it('offers editing to the recipe author', async () => {
    mockApi({
      'GET /recipes/r1': { body: { recipe: RECIPE } },
      'GET /recipes/r1/favorite': { body: { isFavorite: false } },
    });
    renderApp('/recepti/r1', { user: AUTHOR });

    expect(await screen.findByRole('link', { name: 'Uredi recept' })).toHaveAttribute('href', '/recepti/r1/uredi');
  });

  it('explains when a recipe is missing or withdrawn', async () => {
    mockApi({ 'GET /recipes/r9': { status: 404, body: { error: { message: 'Recept ne obstaja.' } } } });
    renderApp('/recepti/r9');

    expect(await screen.findByRole('heading', { name: 'Recept ne obstaja' })).toBeInTheDocument();
  });
});

describe('RecipeDetailPage (US-07)', () => {
  afterEach(() => vi.unstubAllGlobals());

  const USER = { id: 'user-1', name: 'Ula', role: 'USER' };

  it('lets USER add and remove a favorite, starting from the confirmed state', async () => {
    let favorite = false;
    const fetchMock = mockApi({
      'GET /recipes/r1': { body: { recipe: RECIPE } },
      'GET /recipes/r1/favorite': () => ({ body: { isFavorite: favorite } }),
      'POST /recipes/r1/favorite': () => { favorite = true; return { status: 201, body: { isFavorite: true } }; },
      'DELETE /recipes/r1/favorite': () => { favorite = false; return { status: 204 }; },
    });
    const user = userEvent.setup();
    renderApp('/recepti/r1', { user: USER });

    const add = await screen.findByRole('button', { name: 'Dodaj med priljubljene' });
    expect(add).toHaveAttribute('aria-pressed', 'false');
    await user.click(add);
    const remove = await screen.findByRole('button', { name: 'Odstrani iz priljubljenih' });
    expect(remove).toHaveAttribute('aria-pressed', 'true');
    await user.click(remove);
    expect(await screen.findByRole('button', { name: 'Dodaj med priljubljene' })).toHaveAttribute('aria-pressed', 'false');
    expect(fetchMock.mock.calls.filter(([, init]) => ['POST', 'DELETE'].includes(init?.method))).toHaveLength(2);
  });

  it('shows the confirmed favorite state to AUTHOR', async () => {
    mockApi({
      'GET /recipes/r1': { body: { recipe: RECIPE } },
      'GET /recipes/r1/favorite': { body: { isFavorite: true } },
    });
    renderApp('/recepti/r1', { user: AUTHOR });
    expect(await screen.findByRole('button', { name: 'Odstrani iz priljubljenih' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('does not request private state for guests, ADMIN or a hidden recipe', async () => {
    const routes = { 'GET /recipes/r1': { body: { recipe: RECIPE } } };
    const fetchMock = mockApi(routes);
    const guestView = renderApp('/recepti/r1');
    await screen.findByRole('heading', { name: RECIPE.title });
    expect(screen.queryByRole('button', { name: /priljubljene/i })).not.toBeInTheDocument();
    guestView.unmount();

    const adminView = renderApp('/recepti/r1', { user: { ...USER, role: 'ADMIN' } });
    await screen.findByRole('heading', { name: RECIPE.title });
    expect(screen.queryByRole('button', { name: /priljubljene/i })).not.toBeInTheDocument();
    adminView.unmount();

    const hiddenFetch = mockApi({ 'GET /recipes/r1': { body: { recipe: { ...RECIPE, status: 'HIDDEN' } } } });
    renderApp('/recepti/r1', { user: AUTHOR });
    await screen.findByText('Recept je umaknjen in ni javno viden.');
    expect(screen.queryByRole('button', { name: /priljubljene/i })).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.every(([url]) => !url.includes('/favorite'))).toBe(true);
    expect(hiddenFetch.mock.calls.every(([url]) => !url.includes('/favorite'))).toBe(true);
  });

  it('shows an API error and retries the initial state request', async () => {
    let attempts = 0;
    mockApi({
      'GET /recipes/r1': { body: { recipe: RECIPE } },
      'GET /recipes/r1/favorite': () => {
        attempts += 1;
        return attempts === 1
          ? { status: 404, body: { error: { message: 'Recept ni dostopen.' } } }
          : { body: { isFavorite: false } };
      },
    });
    const user = userEvent.setup();
    renderApp('/recepti/r1', { user: USER });
    expect(await screen.findByRole('alert')).toHaveTextContent('Recept ni dostopen.');
    expect(screen.queryByRole('button', { name: 'Dodaj med priljubljene' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Poskusi znova' }));
    expect(await screen.findByRole('button', { name: 'Dodaj med priljubljene' })).toBeInTheDocument();
  });

  it('keeps the confirmed state after a rejected mutation', async () => {
    mockApi({
      'GET /recipes/r1': { body: { recipe: RECIPE } },
      'GET /recipes/r1/favorite': { body: { isFavorite: false } },
      'POST /recipes/r1/favorite': { status: 403, body: { error: { message: 'Dostop ni dovoljen.' } } },
    });
    const user = userEvent.setup();
    renderApp('/recepti/r1', { user: USER });
    await user.click(await screen.findByRole('button', { name: 'Dodaj med priljubljene' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Dostop ni dovoljen.');
    expect(screen.getByRole('button', { name: 'Dodaj med priljubljene' })).toHaveAttribute('aria-pressed', 'false');
  });

  it.each([true, false])('rechecks server state after an uncertain POST (server changed: %s)', async (changed) => {
    let reads = 0;
    const fetchMock = mockApi({
      'GET /recipes/r1': { body: { recipe: RECIPE } },
      'GET /recipes/r1/favorite': () => ({ body: { isFavorite: ++reads > 1 && changed } }),
    });
    const originalFetch = globalThis.fetch;
    vi.stubGlobal('fetch', vi.fn((url, init) => {
      if (init?.method === 'POST') return Promise.reject(new Error('connection lost'));
      return originalFetch(url, init);
    }));
    const user = userEvent.setup();
    renderApp('/recepti/r1', { user: USER });
    await user.click(await screen.findByRole('button', { name: 'Dodaj med priljubljene' }));
    expect(await screen.findByRole('button', { name: changed ? 'Odstrani iz priljubljenih' : 'Dodaj med priljubljene' }))
      .toHaveAttribute('aria-pressed', String(changed));
    expect(reads).toBe(2);
    expect(fetchMock).toHaveBeenCalled();
  });

  it('keeps the result unknown when rechecking fails, then allows a retry', async () => {
    let reads = 0;
    const originalFetch = mockApi({
      'GET /recipes/r1': { body: { recipe: RECIPE } },
      'GET /recipes/r1/favorite': () => {
        reads += 1;
        return reads === 2
          ? { status: 503, body: { error: { message: 'Preverjanje ni uspelo.' } } }
          : { body: { isFavorite: reads === 3 } };
      },
    });
    vi.stubGlobal('fetch', vi.fn((url, init) => init?.method === 'POST'
      ? Promise.reject(new Error('connection lost')) : originalFetch(url, init)));
    const user = userEvent.setup();
    renderApp('/recepti/r1', { user: USER });
    await user.click(await screen.findByRole('button', { name: 'Dodaj med priljubljene' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Preverjanje ni uspelo.');
    expect(screen.queryByRole('button', { name: /med priljubljene|iz priljubljenih/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Poskusi znova' }));
    expect(await screen.findByRole('button', { name: 'Odstrani iz priljubljenih' })).toBeInTheDocument();
  });

  it('rechecks after an uncertain DELETE instead of assuming removal', async () => {
    let reads = 0;
    const regularFetch = mockApi({
      'GET /recipes/r1': { body: { recipe: RECIPE } },
      'GET /recipes/r1/favorite': () => ({ body: { isFavorite: ++reads === 1 } }),
    });
    vi.stubGlobal('fetch', vi.fn((url, init) => init?.method === 'DELETE'
      ? Promise.reject(new Error('connection lost')) : regularFetch(url, init)));
    const user = userEvent.setup();
    renderApp('/recepti/r1', { user: USER });
    await user.click(await screen.findByRole('button', { name: 'Odstrani iz priljubljenih' }));
    expect(await screen.findByRole('button', { name: 'Dodaj med priljubljene' })).toHaveAttribute('aria-pressed', 'false');
    expect(reads).toBe(2);
  });

  it('disables the action and sends only one mutation while waiting', async () => {
    let finishPost;
    const regularFetch = mockApi({
      'GET /recipes/r1': { body: { recipe: RECIPE } },
      'GET /recipes/r1/favorite': { body: { isFavorite: false } },
    });
    const fetchMock = vi.fn((url, init) => init?.method === 'POST'
      ? new Promise((resolve) => { finishPost = resolve; }) : regularFetch(url, init));
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderApp('/recepti/r1', { user: USER });
    await user.click(await screen.findByRole('button', { name: 'Dodaj med priljubljene' }));
    const saving = screen.getByRole('button', { name: 'Shranjevanje …' });
    expect(saving).toBeDisabled();
    await user.click(saving);
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1);
    await act(async () => finishPost({ ok: true, status: 201, json: async () => ({ isFavorite: true }) }));
    expect(await screen.findByRole('button', { name: 'Odstrani iz priljubljenih' })).toBeEnabled();
  });

  it('clears private state on logout and does not request it as a guest', async () => {
    const fetchMock = mockApi({
      ...EMPTY_CATALOG,
      'GET /recipes/r1': { body: { recipe: RECIPE } },
      'GET /recipes/r1/favorite': { body: { isFavorite: true } },
    });
    const user = userEvent.setup();
    renderApp('/recepti/r1', { user: USER });
    await screen.findByRole('button', { name: 'Odstrani iz priljubljenih' });
    await user.click(screen.getByRole('button', { name: 'Odjava' }));
    expect(screen.queryByRole('button', { name: 'Odstrani iz priljubljenih' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Priljubljeni recepti' })).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([url]) => url.endsWith('/recipes/r1/favorite'))).toHaveLength(1);
  });

  it('loads the new account state after logout, login and navigation', async () => {
    let reads = 0;
    mockApi({
      ...EMPTY_CATALOG,
      'GET /recipes': { body: { recipes: [RECIPE] } },
      'GET /recipes/r1': { body: { recipe: RECIPE } },
      'GET /recipes/r1/favorite': () => ({ body: { isFavorite: ++reads === 1 } }),
      'POST /auth/login': { body: { token: 'new-token', user: { ...USER, id: 'user-2', name: 'Druga' } } },
    });
    const user = userEvent.setup();
    renderApp('/recepti/r1', { user: USER });
    await screen.findByRole('button', { name: 'Odstrani iz priljubljenih' });
    await user.click(screen.getByRole('button', { name: 'Odjava' }));
    await user.click(screen.getByRole('link', { name: 'Prijava' }));
    await user.type(screen.getByRole('textbox', { name: 'E-naslov' }), 'druga@example.com');
    await user.type(screen.getByLabelText('Geslo'), 'geslo1234');
    await user.click(screen.getByRole('button', { name: 'Prijava' }));
    await user.click(await screen.findByRole('link', { name: 'Odpri recept Korenčkova juha' }));
    expect(await screen.findByRole('button', { name: 'Dodaj med priljubljene' })).toHaveAttribute('aria-pressed', 'false');
    expect(reads).toBe(2);
  });

  it('ignores a late response from the previous recipe after navigation', async () => {
    let finishOldState;
    const regularFetch = mockApi({
      'GET /recipes/r1': { body: { recipe: RECIPE } },
      'GET /recipes/r2': { body: { recipe: { ...RECIPE, id: 'r2', title: 'Druga juha' } } },
      'GET /recipes/r2/favorite': { body: { isFavorite: false } },
    });
    vi.stubGlobal('fetch', vi.fn((url, init) => url.endsWith('/recipes/r1/favorite')
      ? new Promise((resolve) => { finishOldState = resolve; }) : regularFetch(url, init)));
    const user = userEvent.setup();
    renderWithProviders(
      <>
        <Link to="/recepti/r2">Drugi recept</Link>
        <Routes><Route path="/recepti/:id" element={<RecipeDetailPage />} /></Routes>
      </>,
      { route: '/recepti/r1', user: USER },
    );
    await screen.findByRole('heading', { name: RECIPE.title });
    await user.click(screen.getByRole('link', { name: 'Drugi recept' }));
    expect(await screen.findByRole('heading', { name: 'Druga juha' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Dodaj med priljubljene' })).toHaveAttribute('aria-pressed', 'false');
    await act(async () => finishOldState({ ok: true, status: 200, json: async () => ({ isFavorite: true }) }));
    expect(screen.getByRole('button', { name: 'Dodaj med priljubljene' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('logs out after a rejected private state request', async () => {
    mockApi({
      ...EMPTY_CATALOG,
      'GET /recipes/r1': { body: { recipe: RECIPE } },
      'GET /recipes/r1/favorite': { status: 401, body: { error: { message: 'Prijava je potekla.' } } },
    });
    renderApp('/recepti/r1', { user: USER });
    expect(await screen.findByRole('link', { name: 'Prijava' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /priljubljene/i })).not.toBeInTheDocument();
  });
});
