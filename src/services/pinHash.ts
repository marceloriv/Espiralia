import type { Profile } from '../types';
import { StorageService } from './storage';
import { toHex, fromHex } from '../utils/hex';

export const PIN_PATTERN = /^\d{4,6}$/;
/** Iteraciones para PIN nuevos (OWASP 2023, PBKDF2-HMAC-SHA256). */
export const PBKDF2_ITERATIONS = 600000;
/** Iteraciones de perfiles guardados antes de existir `pinIterations`. */
export const LEGACY_PBKDF2_ITERATIONS = 100000;

/** PBKDF2-SHA-256 con Web Crypto. Sin saltHex genera una sal aleatoria de 16 bytes. */
export const hashPin = async (
  pin: string,
  saltHex?: string,
  iterations: number = PBKDF2_ITERATIONS,
): Promise<{ pinHash: string; pinSalt: string; pinIterations: number }> => {
  const salt = saltHex ? fromHex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    key,
    256,
  );
  return { pinHash: toHex(bits), pinSalt: toHex(salt), pinIterations: iterations };
};

const constantTimeEqual = (a: string, b: string): boolean => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};

export const isPinProtected = (profile: Profile): boolean => Boolean(profile.pinHash || profile.pin);

export const verifyPin = async (profile: Profile, pin: string): Promise<boolean> => {
  if (profile.pinHash) {
    // Sin sal válida hashPin usa una aleatoria: la comparación falla cerrada en vez de aceptar cualquier PIN.
    const { pinHash } = await hashPin(
      pin,
      profile.pinSalt || undefined,
      profile.pinIterations ?? LEGACY_PBKDF2_ITERATIONS,
    );
    return constantTimeEqual(pinHash, profile.pinHash);
  }
  if (profile.pin !== undefined) return constantTimeEqual(pin, profile.pin);
  return true;
};

/**
 * Tras un PIN verificado, rehace el hash con las iteraciones actuales y lo persiste.
 * Devuelve el perfil actualizado, o el mismo si no hay nada que subir. Nunca lanza: un fallo deja el hash anterior.
 */
export const upgradePinHash = async (profile: Profile, pin: string): Promise<Profile> => {
  if (!profile.pinHash || (profile.pinIterations ?? LEGACY_PBKDF2_ITERATIONS) >= PBKDF2_ITERATIONS) return profile;
  try {
    const upgraded: Profile = { ...profile, ...(await hashPin(pin)) };
    return StorageService.saveProfile(upgraded) === false ? profile : upgraded;
  } catch {
    return profile;
  }
};

/** Reemplaza PIN en texto plano por hash. Idempotente: perfiles migrados o sin PIN se devuelven tal cual. */
export const migrateLegacyPins = (profiles: Profile[]): Promise<Profile[]> =>
  Promise.all(
    profiles.map(async profile => {
      if (profile.pin === undefined || profile.pinHash) return profile;
      const migrated: Profile = { ...profile, ...(await hashPin(profile.pin)) };
      delete migrated.pin;
      return migrated;
    }),
  );

/** Migra y persiste los PIN legados guardados. Devuelve true si hubo cambios; rechaza si Web Crypto no está disponible. */
export const migrateStoredPins = async (): Promise<boolean> => {
  const stored = StorageService.getProfiles();
  if (!stored.some(p => p.pin !== undefined && !p.pinHash)) return false;
  const migrated = await migrateLegacyPins(stored);
  migrated.forEach(p => StorageService.saveProfile(p));
  return true;
};
