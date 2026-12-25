import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { LandingFolderCards } from '../components/landing/LandingFolderCards';
import { LandingRitmosSection } from '../components/landing/LandingRitmosSection';

// La portada no promete lo que la aplicación no hace: los datos viven en el navegador y nada se traspasa solo.
describe('textos de la portada', () => {
  it('dice que lo escrito se guarda en este navegador', () => {
    render(<LandingFolderCards />);

    expect(screen.getByText(/lo que escribes se guarda solo en este navegador\./i)).toBeInTheDocument();
    expect(screen.queryByText(/en tu disco/i)).not.toBeInTheDocument();
  });

  it('dice que los pendientes se anotan a mano', () => {
    render(<LandingRitmosSection />);

    expect(screen.getByText(/^anotar a mano los pendientes para el día siguiente,/i)).toBeInTheDocument();
  });
});
