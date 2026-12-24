import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NotesView } from '../components/NotesView';
import { VaultModal } from '../components/vault/VaultModal';
import { StorageService } from '../services/storage';

const perfil = { id: 'p-filtros', name: 'Francisca', avatar: 'F', createdAt: '2026-10-09' };

// WCAG 4.1.2: el botón activo se anuncia; son filtros, no pestañas ARIA.
describe('los botones de filtro dicen cuál está activo', () => {
  beforeEach(() => {
    localStorage.clear();
    StorageService.saveProfile(perfil);
  });

  const activos = (grupo: string) =>
    within(screen.getByRole('group', { name: grupo }))
      .getAllByRole('button')
      .map(boton => boton.getAttribute('aria-pressed'));

  it('en Notas', async () => {
    const user = userEvent.setup();
    render(<NotesView profileId={perfil.id} />);
    expect(activos('Filtro de notas')).toEqual(['true', 'false', 'false']);

    await user.click(screen.getByRole('button', { name: /notas rápidas/i }));

    expect(activos('Filtro de notas')).toEqual(['false', 'false', 'true']);
  });

  it('en la Bóveda', async () => {
    const user = userEvent.setup();
    render(<VaultModal isOpen onClose={vi.fn()} profile={perfil} />);
    expect(activos('Sección de la bóveda')).toEqual(['true', 'false']);

    await user.click(screen.getByRole('button', { name: /restaurar \/ importar/i }));

    expect(activos('Sección de la bóveda')).toEqual(['false', 'true']);
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
  });
});
