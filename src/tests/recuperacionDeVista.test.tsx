import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../routes';
import { App } from '../App';
import type { Profile } from '../types';

// Un archivo que no se pudo descargar llega a React como un error al pintar la vista diferida.
vi.mock('../components/AgendaView', () => ({
  AgendaView: () => {
    throw new Error('Failed to fetch dynamically imported module');
  },
}));
vi.mock('../components/ProfileGateView', () => ({
  ProfileGateView: () => {
    throw new Error('Failed to fetch dynamically imported module');
  },
}));
vi.mock('../components/ToastHost', () => ({
  default: () => {
    throw new Error('Failed to fetch dynamically imported module');
  },
}));

const perfil: Profile = { id: 'p-auth', name: 'Carolina', avatar: 'C', createdAt: '2026-10-09' };
const espera = { timeout: 10000 };

// Técnica: tabla de decisión (qué falla: vista protegida, vista pública o avisos).
describe('un archivo caído no bloquea la app', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it('si falla Agenda, el menú sigue y volver al Dashboard funciona', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/agenda']}>
        <AppRoutes activeProfile={perfil} onSelectProfile={vi.fn()} onLockProfile={vi.fn()} />
      </MemoryRouter>,
    );
    const aviso = await screen.findByRole('alert', {}, espera);
    expect(aviso).toHaveTextContent(/puedes abrir otra vista/i);
    expect(aviso).toHaveTextContent(/se pierde lo que no hayas guardado/i);

    await user.click(screen.getAllByRole('button', { name: 'Dashboard' })[0]);
    expect(await screen.findByText(/carolina./i, {}, espera)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('si falla el acceso, otra dirección se abre sin recargar', async () => {
    window.location.hash = '#/login';
    render(<App />);
    expect(await screen.findByRole('alert', {}, espera)).toBeInTheDocument();

    window.location.hash = '#/no-existe';
    expect(await screen.findByRole('heading', { level: 1, name: /página/i }, espera)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('si fallan los avisos, la app se muestra igual', async () => {
    window.location.hash = '#/no-existe';
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1, name: /página/i }, espera)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
