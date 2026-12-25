import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useState } from 'react';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { FoldersView } from '../components/FoldersView';
import { NotesView } from '../components/NotesView';
import { StorageService } from '../services/storage';
import { crearDesdeAccionRapida, enElAlmacenamiento, irYVolver, montar, montarConBarra, perfil } from './cuaderno';
import { simularConfirmacion } from './confirmacion';

const vista = <NotesView profileId={perfil.id} />;
const tituloPliego = () => screen.queryByLabelText(/editar título del pliego/i);
const textoPliego = () => screen.getByLabelText(/editar contenido del pliego/i);
const tomo = (titulo: string) => screen.getByTitle(titulo);
const guardarPliego = () => screen.getByRole('button', { name: /guardar pliego/i });

const escribirPliego = async (user: UserEvent, texto: string) => {
  await user.click(screen.getByRole('button', { name: /editar pliego/i }));
  await user.clear(textoPliego());
  await user.type(textoPliego(), texto);
};

const nota = (id: string, folderId: string, title: string) =>
  StorageService.saveNote({ id, profileId: perfil.id, folderId, title, content: `Texto de ${title}`, isReflection: false, tags: [], createdAt: '2026-10-01', updatedAt: '2026-10-01' });

const contenidoDe = (id: string) => StorageService.getNotes(perfil.id).find(n => n.id === id)?.content;
/** El título también puede estar en la fila de borradores: aquí se pulsa el de la tarjeta. */
const tarjeta = (titulo: string) => screen.getByLabelText(titulo, { selector: '[tabindex="0"]' });

describe('borradores de Notas', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.location.hash = '';
    vi.restoreAllMocks();
    StorageService.saveProfile(perfil);
  });

  it('conserva lo escrito al cambiar de vista y no lo deja en el almacenamiento', async () => {
    const user = userEvent.setup();
    montar(vista);
    await escribirPliego(user, 'Borrador secreto');

    await irYVolver(user);

    expect(textoPliego()).toHaveValue('Borrador secreto');
    expect(enElAlmacenamiento()).not.toContain('Borrador secreto');
  });

  it('conserva lo escrito cuando Acción Rápida refresca el contenido', async () => {
    const user = userEvent.setup();
    montarConBarra('notes', vista);
    await escribirPliego(user, 'Borrador secreto');

    await crearDesdeAccionRapida(user);

    expect(textoPliego()).toHaveValue('Borrador secreto');
  });

  // Técnica: tabla de decisión (el tomo de destino tiene nota seleccionada o no).
  it.each([
    ['con nota', true],
    ['sin nota', false],
  ])('guardar tras cambiar a un tomo %s no toca la nota del otro', async (_caso, conNota) => {
    const user = userEvent.setup();
    nota('n-1', 'tomo-01', 'Primera');
    if (conNota) nota('n-2', 'tomo-02', 'Segunda');
    montar(vista);
    await user.click(tarjeta('Primera'));
    await escribirPliego(user, 'Cambio en curso');

    await user.click(tomo('02. Ideas & Taller'));
    if (conNota) await user.click(tarjeta('Segunda'));
    expect(tituloPliego()).not.toBeInTheDocument();
    await user.click(guardarPliego());

    expect(contenidoDe('n-1')).toBe('Texto de Primera');
    await user.click(tomo('01. Diario Íntimo'));
    await user.click(tarjeta('Primera'));
    expect(textoPliego()).toHaveValue('Cambio en curso');
  });

  it('mantiene dos borradores a la vez y cada uno se guarda en su nota', async () => {
    const user = userEvent.setup();
    nota('n-1', 'tomo-01', 'Primera');
    nota('n-2', 'tomo-01', 'Otra');
    montar(vista);
    await user.click(tarjeta('Primera'));
    await escribirPliego(user, 'Uno');
    await user.click(tarjeta('Otra'));
    await escribirPliego(user, 'Dos');

    await user.click(tarjeta('Primera'));
    expect(textoPliego()).toHaveValue('Uno');
    await user.click(guardarPliego());
    expect(contenidoDe('n-1')).toBe('Uno');
    expect(contenidoDe('n-2')).toBe('Texto de Otra');
    await user.click(tarjeta('Otra'));
    expect(textoPliego()).toHaveValue('Dos');
  });

  it('si el guardado falla, el borrador se queda', async () => {
    const user = userEvent.setup();
    montar(vista);
    await escribirPliego(user, 'No se pierde');
    vi.spyOn(StorageService, 'saveNote').mockReturnValue(false);

    await user.click(guardarPliego());
    await irYVolver(user);

    expect(textoPliego()).toHaveValue('No se pierde');
  });

  it('borrar la nota quita su borrador', async () => {
    const user = userEvent.setup();
    nota('n-1', 'tomo-01', 'Primera');
    simularConfirmacion(true);
    montar(vista);
    await user.click(tarjeta('Primera'));
    await escribirPliego(user, 'Se va con la nota');

    await user.click(screen.getByRole('button', { name: 'Eliminar nota Primera' }));

    expect(tituloPliego()).not.toBeInTheDocument();
  });

  // Técnica: tabla de decisión (hay cambios o no × se acepta descartar o no).
  it.each([
    ['sin cambios sale sin preguntar', false, false, false],
    ['con cambios y descarte aceptado sale', true, true, false],
    ['con cambios y descarte cancelado sigue editando', true, false, true],
  ])('"Ver Pliego" %s', async (_caso, cambia, acepta, sigueEditando) => {
    const user = userEvent.setup();
    const confirmacion = simularConfirmacion(acepta);
    montar(vista);
    await user.click(screen.getByRole('button', { name: /editar pliego/i }));
    if (cambia) await user.type(textoPliego(), ' más');

    await user.click(screen.getByRole('button', { name: /ver pliego/i }));

    expect(confirmacion.mock.calls.map(([d]) => d.boton)).toEqual(cambia ? ['Descartar'] : []);
    expect(tituloPliego() !== null).toBe(sigueEditando);
  });

  it('un salto de Ctrl+K muestra el destino sin perder la edición en curso', async () => {
    const user = userEvent.setup();
    nota('n-1', 'tomo-01', 'Primera');
    nota('n-2', 'tomo-02', 'Segunda');
    montar(vista, { targetView: 'notes', entityType: 'note', entityId: 'n-2' });
    await user.click(tarjeta('Primera'));
    await escribirPliego(user, 'En curso');

    await user.click(screen.getByRole('button', { name: 'saltar' }));
    await waitFor(() => expect(tomo('02. Ideas & Taller')).toHaveAttribute('aria-current', 'page'));
    expect(tituloPliego()).not.toBeInTheDocument();

    await user.click(tomo('01. Diario Íntimo'));
    await user.click(tarjeta('Primera'));
    expect(textoPliego()).toHaveValue('En curso');
  });
});

const DosVistas = () => {
  const [enCarpetas, setEnCarpetas] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setEnCarpetas(v => !v)}>ir a carpetas</button>
      {enCarpetas ? <FoldersView profileId={perfil.id} /> : vista}
    </>
  );
};

// El pliego y el modal editan la misma nota: el modal parte del borrador en vez de pisarlo.
describe('el modal de nota parte del borrador del pliego', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.location.hash = '';
    vi.restoreAllMocks();
    StorageService.saveProfile(perfil);
    StorageService.saveFolder({ id: 'tomo-01', profileId: perfil.id, name: 'Diario', createdAt: '2026-10-01' });
    nota('n-1', 'tomo-01', 'Primera');
  });

  const campo = (nombre: string) => screen.getByRole('textbox', { name: nombre });
  const modal = () => within(screen.getByRole('dialog'));
  const abrirEnNotas = (user: UserEvent) => user.click(screen.getByRole('button', { name: 'Editar nota Primera' }));
  const abrirEnCarpetas = async (user: UserEvent) => {
    await user.click(screen.getByRole('button', { name: 'ir a carpetas' }));
    await user.click(screen.getByRole('button', { name: 'Ver ficha Primera' }));
  };
  const montarAmbas = () => montar(<DosVistas />);

  it.each([
    ['Notas', abrirEnNotas],
    ['Carpetas', abrirEnCarpetas],
  ])('en %s abre con el borrador, cancelar lo deja y guardar lo consume', async (donde, abrir) => {
    const user = userEvent.setup();
    montarAmbas();
    await user.click(tarjeta('Primera'));
    await escribirPliego(user, 'Del pliego');
    await user.clear(screen.getByLabelText(/editar título del pliego/i));

    await abrir(user);
    expect(modal().getByRole('textbox', { name: 'Contenido' })).toHaveValue('Del pliego');
    expect(modal().getByRole('textbox', { name: 'Título' })).toHaveValue('Primera');
    await user.click(modal().getByRole('button', { name: 'Cancelar' }));
    expect(contenidoDe('n-1')).toBe('Texto de Primera');

    await user.click(screen.getByRole('button', { name: /editar nota primera|ver ficha primera/i }));
    await user.type(campo('Contenido'), ' y del modal');
    await user.click(modal().getByRole('button', { name: 'Guardar Nota' }));

    expect(contenidoDe('n-1')).toBe('Del pliego y del modal');
    if (donde === 'Carpetas') await user.click(screen.getByRole('button', { name: 'ir a carpetas' }));
    expect(tituloPliego()).not.toBeInTheDocument();
  });

  it('borrar la nota desde Carpetas quita también su borrador', async () => {
    const user = userEvent.setup();
    simularConfirmacion(true);
    montarAmbas();
    await user.click(tarjeta('Primera'));
    await escribirPliego(user, 'Se va con la nota');
    await user.click(screen.getByRole('button', { name: 'ir a carpetas' }));

    await user.click(screen.getByRole('button', { name: 'Eliminar nota Primera' }));
    nota('n-1', 'tomo-01', 'Primera');
    await user.click(screen.getByRole('button', { name: 'ir a carpetas' }));

    expect(tituloPliego()).not.toBeInTheDocument();
  });
});

describe('aviso de borradores pendientes en otro destino', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.location.hash = '';
    vi.restoreAllMocks();
    StorageService.saveProfile(perfil);
    nota('n-1', 'tomo-01', 'Primera');
    nota('n-2', 'tomo-02', 'Segunda');
  });

  const fila = () => screen.queryByRole('region', { name: 'Borradores sin guardar' });
  const pendientes = () => within(fila()!).getAllByRole('button').map(b => b.textContent);
  const ir = (user: UserEvent, nombre: string) => user.click(within(fila()!).getByRole('button', { name: nombre }));

  it('lista cada destino con cambios, menos el visible, y lleva a él con el borrador abierto', async () => {
    const user = userEvent.setup();
    montar(vista);
    await escribirPliego(user, 'En la hoja nueva');
    expect(fila()).not.toBeInTheDocument();

    await user.click(tomo('02. Ideas & Taller'));
    await user.click(tarjeta('Segunda'));
    expect(pendientes()).toEqual(['Hoja nueva de 01. Diario Íntimo']);
    await escribirPliego(user, 'En la segunda');
    await user.click(tomo('01. Diario Íntimo'));
    await user.click(tarjeta('Primera'));
    expect(pendientes()).toEqual(['Hoja nueva de 01. Diario Íntimo', 'Segunda']);

    await ir(user, 'Segunda');
    expect(tomo('02. Ideas & Taller')).toHaveAttribute('aria-current', 'page');
    expect(textoPliego()).toHaveValue('En la segunda');
    expect(screen.getByLabelText(/editar título del pliego/i)).toHaveFocus();

    await ir(user, 'Hoja nueva de 01. Diario Íntimo');
    expect(textoPliego()).toHaveValue('En la hoja nueva');
    expect(pendientes()).toEqual(['Segunda']);
  });

  // Técnica: partición de equivalencia (sin cambios, nota borrada).
  it('no cuenta un «Editar» sin cambios ni el borrador de una nota que ya no existe', async () => {
    const user = userEvent.setup();
    montar(vista);
    await user.click(tarjeta('Primera'));
    await user.click(screen.getByRole('button', { name: /editar pliego/i }));
    await user.click(tomo('02. Ideas & Taller'));
    expect(fila()).not.toBeInTheDocument();

    await user.click(tarjeta('Segunda'));
    await escribirPliego(user, 'Se borra por fuera');
    await user.click(tomo('01. Diario Íntimo'));
    expect(pendientes()).toEqual(['Segunda']);
    await user.click(screen.getByRole('button', { name: 'salir de la vista' }));
    StorageService.deleteNote(perfil.id, 'n-2');
    await user.click(screen.getByRole('button', { name: 'volver a la vista' }));

    expect(fila()).not.toBeInTheDocument();
  });
});
