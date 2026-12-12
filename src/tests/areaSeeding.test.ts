import { describe, it, expect, beforeEach } from 'vitest';
import { StorageService } from '../services/storage';

describe('Area Seeding', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('siembra las 3 áreas clave solicitadas (Estudios, Personal, Universidad) más General', () => {
    const areas = StorageService.getAreas('p-test');
    const names = areas.map(a => a.name);
    expect(names).toContain('Estudios');
    expect(names).toContain('Personal');
    expect(names).toContain('Universidad');
    expect(names).toContain('General');
  });

});
