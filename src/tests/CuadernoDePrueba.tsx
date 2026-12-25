import React, { useState } from 'react';
import { useSessionNavigation } from '../utils/sessionNavigation';
import type { PendingJump } from '../types';

export type Salto = Omit<PendingJump, 'nonce'>;

/** Sale y vuelve a la vista dentro del mismo proveedor, y permite saltar como lo hace Ctrl+K. */
export const CuadernoDePrueba: React.FC<{ vista: React.ReactNode; salto?: Salto }> = ({ vista, salto }) => {
  const [dentro, setDentro] = useState(true);
  const nav = useSessionNavigation();
  return (
    <>
      <button type="button" onClick={() => setDentro(false)}>salir de la vista</button>
      <button type="button" onClick={() => setDentro(true)}>volver a la vista</button>
      {salto && <button type="button" onClick={() => nav?.setPendingJump(salto)}>saltar</button>}
      {dentro && vista}
    </>
  );
};
