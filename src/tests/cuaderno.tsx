import React from 'react';
import { expect, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { AppLayout } from '../components/AppLayout';
import { SessionNavProvider } from '../utils/SessionNavProvider';
import type { Profile, ViewType } from '../types';
import { CuadernoDePrueba, type Salto } from './CuadernoDePrueba';

/** Apoyo de las pruebas de borradores: una vista montada sobre el proveedor de sesión real. */
export const perfil: Profile = { id: 'p-borrador', name: 'Francisca', avatar: 'F', createdAt: '2026-10-09' };

export const montar = (vista: React.ReactNode, salto?: Salto) =>
  render(
    <SessionNavProvider>
      <CuadernoDePrueba vista={vista} salto={salto} />
    </SessionNavProvider>,
  );

export const irYVolver = async (user: UserEvent) => {
  await user.click(screen.getByRole('button', { name: 'salir de la vista' }));
  await user.click(screen.getByRole('button', { name: 'volver a la vista' }));
};

export const montarConBarra = (currentView: ViewType, vista: React.ReactNode) =>
  render(
    <SessionNavProvider>
      <AppLayout profile={perfil} currentView={currentView} onViewChange={vi.fn()} onLockProfile={vi.fn()}>
        {vista}
      </AppLayout>
    </SessionNavProvider>,
  );

/** Crear algo desde Acción Rápida remonta la vista (refrescarContenido). */
export const crearDesdeAccionRapida = async (user: UserEvent) => {
  await user.click(screen.getByRole('button', { name: /\+ acción rápida/i }));
  const modal = within(screen.getByRole('dialog'));
  await user.type(modal.getByPlaceholderText('¿Qué necesitas registrar?'), 'Creada aparte');
  await user.click(modal.getByRole('button', { name: /crear tarea/i }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
};

export const enElAlmacenamiento = () => JSON.stringify({ ...localStorage, ...sessionStorage });
