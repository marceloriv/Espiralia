import React from 'react';
import { Toaster } from 'sileo';
import 'sileo/styles.css';

/** Contenedor de avisos sileo diferido fuera de la ruta crítica inicial. */
export const ToastHost: React.FC = () => <Toaster position="top-center" />;

export default ToastHost;
