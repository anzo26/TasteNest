import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AUTHOR, mockApi, renderApp } from '../test/utils.jsx';

const RECIPES = [
  {
    id: 'r1', title: 'Korenčkova juha', status: 'PUBLISHED', prepMinutes: 30, baseServings: 4,
    category: { id: 'c1', name: 'Juhe' },
  },
  {
    id: 'r2', title: 'Palačinke', status: 'HIDDEN', prepMinutes: 20, baseServings: 2,
    category: { id: 'c2', name: 'Sladice' },
  },
];

const originalShowModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
const originalClose = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'close');

beforeAll(() => {
  if (!originalShowModal) {
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      value() { this.setAttribute('open', ''); },
    });
  }
  if (!originalClose) {
    Object.defineProperty(HTMLDialogElement.prototype, 'close', {
      configurable: true,
      value() { this.removeAttribute('open'); },
    });
  }
});

afterEach(() => vi.unstubAllGlobals());
afterAll(() => {
  if (!originalShowModal) delete HTMLDialogElement.prototype.showModal;
  if (!originalClose) delete HTMLDialogElement.prototype.close;
});

function renderRecipes(deleteResponse = { status: 204 }) {
  const fetchMock = mockApi({
    'GET /recipes/mine': { body: { recipes: RECIPES } },
    'DELETE /recipes/r1': deleteResponse,
  });
  renderApp('/moji-recepti', { user: AUTHOR });
  return fetchMock;
}

async function openDialog(user) {
  const trigger = await screen.findByRole('button', { name: 'Izbriši Korenčkova juha' });
  await user.click(trigger);
  return { trigger, dialog: screen.getByRole('dialog', { name: 'Izbriši recept?' }) };
}

describe('MyRecipesPage deletion', () => {
  it('does not restore the publication notice when deleting another recipe', async () => {
    let publishedRecipe;
    const fetchMock = mockApi({
      'GET /categories': { body: { categories: [{ id: 'c1', name: 'Juhe' }] } },
      'GET /ingredients': { body: { ingredients: [{ id: 'i1', name: 'sol' }] } },
      'POST /recipes': ({ body }) => {
        publishedRecipe = { ...body, id: 'new-recipe', status: 'PUBLISHED', category: { id: 'c1', name: 'Juhe' } };
        return { status: 201, body: { recipe: publishedRecipe } };
      },
      'GET /recipes/mine': () => ({ body: { recipes: [publishedRecipe, RECIPES[1]] } }),
      'DELETE /recipes/new-recipe': { status: 204 },
    });
    renderApp('/recepti/nov', { user: AUTHOR });
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Naslov'), 'Nova juha');
    await user.selectOptions(screen.getByLabelText('Kategorija'), 'Juhe');
    await user.type(screen.getByLabelText('Čas priprave (min)'), '0');
    await user.type(screen.getByLabelText('Število porcij'), '1');
    await user.selectOptions(screen.getByLabelText('Sestavina 1'), 'sol');
    await user.type(screen.getByLabelText('Količina 1'), '1');
    await user.type(screen.getByLabelText('Postopek'), 'Skuhaj.');
    await user.click(screen.getByRole('button', { name: 'Objavi recept' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Recept »Nova juha« je objavljen.');
    await user.click(await screen.findByRole('button', { name: 'Izbriši Nova juha' }));
    const dialog = screen.getByRole('dialog', { name: 'Izbriši recept?' });
    await user.click(within(dialog).getByRole('button', { name: 'Izbriši' }));

    expect(await screen.findByText('Recept »Nova juha« je izbrisan.')).toHaveAttribute('role', 'status');
    expect(screen.queryByText('Recept »Nova juha« je objavljen.')).not.toBeInTheDocument();
    expect(screen.getAllByRole('status')).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Izbriši Palačinke' }));
    expect(screen.getByRole('dialog', { name: 'Izbriši recept?' })).toHaveTextContent('Recept »Palačinke«');
    expect(screen.queryByText('Recept »Nova juha« je objavljen.')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE')).toHaveLength(1);
  });

  it('shows deletion only on the author page', async () => {
    renderRecipes();

    expect(await screen.findByRole('button', { name: 'Izbriši Korenčkova juha' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Izbriši Palačinke' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the title and focuses Cancel in the native dialog', async () => {
    renderRecipes();
    const user = userEvent.setup();
    const { dialog } = await openDialog(user);

    expect(within(dialog).getByText(/Recept »Korenčkova juha« bo trajno izbrisan/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Prekliči' })).toHaveFocus();
    expect(within(dialog).getByRole('button', { name: 'Izbriši' })).toBeInTheDocument();
  });

  it.each(['button', 'Escape'])('cancels with %s without sending DELETE and restores focus', async (method) => {
    const fetchMock = renderRecipes();
    const user = userEvent.setup();
    const { trigger, dialog } = await openDialog(user);

    if (method === 'button') await user.click(within(dialog).getByRole('button', { name: 'Prekliči' }));
    else await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(screen.getByRole('link', { name: 'Korenčkova juha' })).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
  });

  it('deletes once and removes only the confirmed recipe after 204', async () => {
    const fetchMock = renderRecipes();
    const user = userEvent.setup();
    const { dialog } = await openDialog(user);

    await user.click(within(dialog).getByRole('button', { name: 'Izbriši' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Recept »Korenčkova juha« je izbrisan.');
    expect(screen.queryByRole('link', { name: 'Korenčkova juha' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Palačinke' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveFocus();
    const calls = fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE');
    expect(calls).toHaveLength(1);
    expect(new URL(calls[0][0]).pathname).toBe('/api/recipes/r1');
    expect(calls[0][1].headers.Authorization).toBe('Bearer test-token');
  });

  it('prevents a second request while deletion is pending', async () => {
    let finishDelete;
    const response = new Promise((resolve) => { finishDelete = resolve; });
    const fetchMock = vi.fn((url, init = {}) => {
      if (init.method === 'DELETE') return response;
      return Promise.resolve({ ok: true, status: 200, json: async () => ({ recipes: RECIPES }) });
    });
    vi.stubGlobal('fetch', fetchMock);
    renderApp('/moji-recepti', { user: AUTHOR });
    const user = userEvent.setup();
    const { dialog } = await openDialog(user);

    await user.click(within(dialog).getByRole('button', { name: 'Izbriši' }));
    const pendingButton = within(dialog).getByRole('button', { name: 'Brisanje …' });
    expect(pendingButton).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Prekliči' })).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE')).toHaveLength(1);

    finishDelete({ ok: true, status: 204 });
    expect(await screen.findByRole('status')).toHaveTextContent('je izbrisan');
  });

  it.each([
    [403, 'Izbrišete lahko samo svoje recepte.'],
    [404, 'Recept ne obstaja več. Seznam lahko znova naložite.'],
    [409, 'Recepta ni mogoče izbrisati, ker je povezan z drugimi podatki.'],
  ])('keeps the recipe and explains HTTP %s', async (status, message) => {
    renderRecipes({ status, body: { error: { message } } });
    const user = userEvent.setup();
    const { dialog, trigger } = await openDialog(user);
    await user.click(within(dialog).getByRole('button', { name: 'Izbriši' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByRole('link', { name: 'Korenčkova juha' })).toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('keeps the recipe and explains a network failure', async () => {
    renderRecipes(() => { throw new Error('offline'); });
    const user = userEvent.setup();
    const { dialog } = await openDialog(user);
    await user.click(within(dialog).getByRole('button', { name: 'Izbriši' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Strežnik ni dosegljiv. Poskusite znova.');
    expect(screen.getByRole('link', { name: 'Korenčkova juha' })).toBeInTheDocument();
  });

  it('redirects to login with an explanation after 401', async () => {
    renderRecipes({ status: 401, body: { error: { message: 'Prijava je obvezna.' } } });
    const user = userEvent.setup();
    const { dialog } = await openDialog(user);
    await user.click(within(dialog).getByRole('button', { name: 'Izbriši' }));

    expect(await screen.findByRole('heading', { name: 'Prijava' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Prijava je potrebna ali je potekla.');
  });

  it('does not offer deletion to guests', async () => {
    mockApi({});
    renderApp('/moji-recepti');
    expect(await screen.findByRole('heading', { name: 'Prijava' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Izbriši/ })).not.toBeInTheDocument();
  });

  it.each(['USER', 'ADMIN'])('does not offer deletion to %s', (role) => {
    mockApi({});
    renderApp('/moji-recepti', { user: { ...AUTHOR, role } });
    expect(screen.getByRole('heading', { name: 'Dostop ni dovoljen' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Izbriši/ })).not.toBeInTheDocument();
  });
});
