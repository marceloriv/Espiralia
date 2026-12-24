import { describe, it, expect } from 'vitest';
import {
  LEGACY_PBKDF2_ITERATIONS,
  PBKDF2_ITERATIONS,
  PIN_PATTERN,
  hashPin,
  isPinProtected,
  migrateLegacyPins,
  migrateStoredPins,
  upgradePinHash,
  verifyPin,
} from '../services/pinHash';
import { StorageService } from '../services/storage';
import type { Profile } from '../types';

const base: Profile = { id: 'p-1', name: 'Ana', avatar: 'A', createdAt: '2026-10-10' };

describe('PIN_PATTERN', () => {
  // Técnica: valores límite sobre longitud (3, 4, 6, 7) y partición sobre caracteres.
  it.each([
    ['123', false],
    ['1234', true],
    ['123456', true],
    ['1234567', false],
    ['12a4', false],
    ['', false],
  ])('%s → %s', (pin, ok) => {
    expect(PIN_PATTERN.test(pin)).toBe(ok);
  });
});

describe('hashPin', () => {
  it('devuelve hash y sal en hex sin contener el PIN', async () => {
    const { pinHash, pinSalt } = await hashPin('2468');
    expect(pinHash).toMatch(/^[0-9a-f]{64}$/);
    expect(pinSalt).toMatch(/^[0-9a-f]{32}$/);
    // Con sal aleatoria un SHA-256 de 64 hex puede incluir '2468' por azar (~0.09%); se valida con sal fija determinista.
    const determinista = await hashPin('2468', '00112233445566778899aabbccddeeff');
    expect(determinista.pinHash).not.toContain('2468');
  });

  it('es determinista con la misma sal', async () => {
    const first = await hashPin('2468');
    const second = await hashPin('2468', first.pinSalt);
    expect(second).toEqual(first);
  });

  it('genera sales distintas en cada llamada sin sal', async () => {
    const a = await hashPin('2468');
    const b = await hashPin('2468');
    expect(a.pinSalt).not.toBe(b.pinSalt);
    expect(a.pinHash).not.toBe(b.pinHash);
  });
});

describe('verifyPin', () => {
  // Técnica: tabla de decisión (hash/legado/sin PIN × correcto/incorrecto).
  it('acepta el PIN correcto y rechaza el incorrecto con hash', async () => {
    const profile: Profile = { ...base, ...(await hashPin('2468')) };
    expect(await verifyPin(profile, '2468')).toBe(true);
    expect(await verifyPin(profile, '2469')).toBe(false);
  });

  it('acepta el PIN correcto y rechaza el incorrecto en perfiles legados', async () => {
    const profile: Profile = { ...base, pin: '4321' };
    expect(await verifyPin(profile, '4321')).toBe(true);
    expect(await verifyPin(profile, '0000')).toBe(false);
  });

  // Revisión final, Important 1: un hash sin sal debe fallar cerrado, nunca aceptar cualquier PIN.
  it.each([undefined, ''])('rechaza cualquier PIN si hay hash pero la sal es %j', async pinSalt => {
    const profile: Profile = { ...base, pinHash: 'a'.repeat(64), pinSalt };
    expect(await verifyPin(profile, '1234')).toBe(false);
  });

  it('acepta cualquier entrada en un perfil sin PIN', async () => {
    expect(await verifyPin(base, '')).toBe(true);
  });
});

describe('isPinProtected', () => {
  it('detecta PIN con hash, legado o ausencia', async () => {
    expect(isPinProtected({ ...base, ...(await hashPin('2468')) })).toBe(true);
    expect(isPinProtected({ ...base, pin: '4321' })).toBe(true);
    expect(isPinProtected(base)).toBe(false);
  });
});

describe('migrateLegacyPins', () => {
  it('reemplaza el PIN en texto plano por hash y conserva el resto', async () => {
    const [migrated] = await migrateLegacyPins([{ ...base, pin: '4321' }]);
    expect(migrated).not.toHaveProperty('pin');
    expect(migrated).toMatchObject({ id: 'p-1', name: 'Ana', avatar: 'A', createdAt: '2026-10-10' });
    expect(await verifyPin(migrated, '4321')).toBe(true);
  });

  // Review Focus 2: idempotencia ante una migración interrumpida y reejecutada.
  it('no toca perfiles ya migrados ni sin PIN', async () => {
    const hashed: Profile = { ...base, id: 'p-2', ...(await hashPin('2468')) };
    const free: Profile = { ...base, id: 'p-3' };
    expect(await migrateLegacyPins([hashed, free])).toEqual([hashed, free]);
  });
});

describe('upgradePinHash', () => {
  // Tecnica: tabla de decision (legado / actual / sin hash).
  it('rehace un hash de 100000 iteraciones, lo persiste y el PIN sigue valido', async () => {
    localStorage.clear();
    const legacy: Profile = { ...base, ...(await hashPin('2468', undefined, LEGACY_PBKDF2_ITERATIONS)) };
    delete legacy.pinIterations;
    StorageService.saveProfile(legacy);

    const upgraded = await upgradePinHash(legacy, '2468');

    expect(upgraded.pinIterations).toBe(PBKDF2_ITERATIONS);
    expect(upgraded.pinSalt).not.toBe(legacy.pinSalt);
    expect(await verifyPin(upgraded, '2468')).toBe(true);
    expect(StorageService.getProfiles()[0].pinIterations).toBe(PBKDF2_ITERATIONS);
  });

  it('verifica un perfil sin pinIterations con 100000 iteraciones', async () => {
    const legacy: Profile = { ...base, ...(await hashPin('1357', undefined, LEGACY_PBKDF2_ITERATIONS)) };
    delete legacy.pinIterations;
    expect(await verifyPin(legacy, '1357')).toBe(true);
    expect(await verifyPin(legacy, '1358')).toBe(false);
  });

  it('devuelve el mismo perfil si ya esta actualizado o no tiene hash', async () => {
    const current: Profile = { ...base, ...(await hashPin('2468')) };
    expect(await upgradePinHash(current, '2468')).toBe(current);
    expect(await upgradePinHash(base, '')).toBe(base);
  });
});

// El hash tarda cientos de ms: lo que pase entretanto (borrar, renombrar, cambiar el PIN) manda.
describe('cambios durante el cálculo del hash', () => {
  const legado: Profile = { ...base, pin: '4321' };
  const sembrar = (profile: Profile) => {
    localStorage.clear();
    StorageService.saveProfile(profile);
  };

  it('migrar no resucita un perfil borrado', async () => {
    sembrar(legado);
    const migracion = migrateStoredPins();
    StorageService.deleteProfile(legado.id);
    await migracion;
    expect(StorageService.getProfiles()).toEqual([]);
  });

  it('migrar conserva el nombre nuevo y cambia solo el PIN por su hash', async () => {
    sembrar(legado);
    const migracion = migrateStoredPins();
    StorageService.saveProfile({ ...legado, name: 'Ana María' });
    expect(await migracion).toBe(true);

    const [guardado] = StorageService.getProfiles();
    expect(guardado.name).toBe('Ana María');
    expect(guardado).not.toHaveProperty('pin');
    expect(await verifyPin(guardado, '4321')).toBe(true);
  });

  it('migrar no pisa un PIN que cambió', async () => {
    sembrar(legado);
    const migracion = migrateStoredPins();
    StorageService.saveProfile({ ...legado, pin: '9999' });
    await migracion;
    expect(StorageService.getProfiles()[0].pin).toBe('9999');
  });

  it('subir las iteraciones no resucita un perfil borrado', async () => {
    const antiguo: Profile = { ...base, ...(await hashPin('2468', undefined, LEGACY_PBKDF2_ITERATIONS)) };
    sembrar(antiguo);
    const subida = upgradePinHash(antiguo, '2468');
    StorageService.deleteProfile(antiguo.id);
    expect(await subida).toBe(antiguo);
    expect(StorageService.getProfiles()).toEqual([]);
  });
});
