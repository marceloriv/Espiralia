import { useEffect, useRef } from 'react';

/**
 * El aviso de borradores desaparece al llegar al destino: el foco pasa al título del borrador abierto, no a BODY.
 * `pedir` se llama antes de cambiar de destino.
 */
export const useFocoEnBorrador = (draftKey: string) => {
  const tituloRef = useRef<HTMLInputElement>(null);
  const pendienteRef = useRef(false);
  useEffect(() => {
    if (!pendienteRef.current) return;
    pendienteRef.current = false;
    tituloRef.current?.focus();
  }, [draftKey]);
  const pedir = () => {
    pendienteRef.current = true;
  };
  return { tituloRef, pedir };
};
