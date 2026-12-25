import React from 'react';
import { activarVersion } from '../utils/serviceWorker';
import styles from './ErrorBoundary.module.css';

/** Si hay una versión nueva esperando, puede traer el arreglo del fallo: se activa antes de recargar. */
const recargar = () => {
  void activarVersion().finally(() => window.location.reload());
};

interface ErrorBoundaryProps {
  children: React.ReactNode;
  onReload?: () => void;
  /** Dirección actual: al cambiar, se vuelve a intentar el contenido. */
  ruta?: string;
  texto?: string;
  /** Sustituye a la pantalla de error; `null` no muestra nada. */
  alternativa?: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  ruta?: string;
}

/**
 * Un error de render en cualquier vista dejaba la pantalla en blanco (AGENTS.md §10 A10). Esto muestra un aviso
 * y deja recargar; los datos no se tocan, porque viven en localStorage. React ya registra el error en la consola.
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, ruta: this.props.ruta };

  static getDerivedStateFromError(): Partial<ErrorBoundaryState> {
    return { hasError: true };
  }

  // `React.lazy` recuerda la descarga fallida: esa vista sigue pidiendo recargar, pero las demás se abren.
  static getDerivedStateFromProps({ ruta }: ErrorBoundaryProps, estado: ErrorBoundaryState): ErrorBoundaryState | null {
    return ruta === estado.ruta ? null : { hasError: false, ruta };
  }

  render(): React.JSX.Element {
    const {
      children,
      alternativa,
      texto = 'Tus datos siguen guardados en este navegador. Recarga la página para volver a Espiralia.',
      onReload = recargar,
    } = this.props;
    if (!this.state.hasError) return <>{children}</>;
    if (alternativa !== undefined) return <>{alternativa}</>;
    return (
      <div className={styles.pantalla} role="alert">
        <h1 className={styles.titulo}>Algo salió mal</h1>
        <p className={styles.texto}>{texto}</p>
        <button type="button" className={styles.boton} onClick={onReload}>
          Recargar
        </button>
      </div>
    );
  }
}
