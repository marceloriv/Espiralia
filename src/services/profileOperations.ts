import type { Profile } from '../types';
import { StorageService } from './storage';
import { requestPersistence } from './backupRecord';
import { hashPin, verifyPin, isPinProtected } from './pinHash';

export interface CreateProfileResult {
  success: boolean;
  profile?: Profile;
  error?: string;
}

export interface UpdateProfilePinResult {
  success: boolean;
  updated?: Profile;
  error?: string;
}

export interface DeleteProfileResult {
  success: boolean;
  error?: string;
}

export async function createNewProfile(name: string, pin: string): Promise<CreateProfileResult> {
  const trimmedName = name.trim();
  const trimmedPin = pin.trim();
  if (!trimmedName) {
    return { success: false, error: 'El nombre es obligatorio' };
  }

  try {
    const pinData = trimmedPin ? await hashPin(trimmedPin) : {};
    const newProfile: Profile = {
      id: `p-${Date.now()}`,
      name: trimmedName,
      avatar: trimmedName.charAt(0).toUpperCase(),
      createdAt: new Date().toISOString(),
      ...pinData,
    };

    if (StorageService.saveProfile(newProfile) === false) {
      return { success: false, error: 'No se pudo crear el perfil: almacenamiento lleno' };
    }
    StorageService.setActiveProfileId(newProfile.id);
    requestPersistence();
    return { success: true, profile: newProfile };
  } catch {
    return {
      success: false,
      error: 'No se pudo crear el perfil',
    };
  }
}

/** Cambia el nombre del perfil; el avatar es su inicial, como al crearlo. */
export function renameProfile(profile: Profile, name: string): UpdateProfilePinResult {
  const trimmed = name.trim();
  if (!trimmed) {
    return { success: false, error: 'El nombre es obligatorio' };
  }
  const updated: Profile = { ...profile, name: trimmed, avatar: trimmed.charAt(0).toUpperCase() };
  if (StorageService.saveProfile(updated) === false) {
    return { success: false, error: 'No se pudo guardar: almacenamiento lleno' };
  }
  return { success: true, updated };
}

export async function updateProfilePin(
  profile: Profile,
  newPin: string,
  currentPin?: string
): Promise<UpdateProfilePinResult> {
  try {
    const isProtected = Boolean(profile.pinHash || profile.pin);
    if (isProtected) {
      if (!currentPin) {
        return { success: false, error: 'Ingresa tu PIN actual' };
      }
      const isValidCurrent = await verifyPin(profile, currentPin);
      if (!isValidCurrent) {
        return { success: false, error: 'El PIN actual es incorrecto' };
      }
    }

    const { pinHash, pinSalt, pinIterations } = await hashPin(newPin);
    const updated: Profile = {
      ...profile,
      pinHash,
      pinSalt,
      pinIterations,
    };
    delete updated.pin;

    if (StorageService.saveProfile(updated) === false) {
      return { success: false, error: 'No se pudo guardar: almacenamiento lleno' };
    }
    return { success: true, updated };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Error al procesar el PIN criptográfico',
    };
  }
}

export async function removeProfilePin(
  profile: Profile,
  currentPin: string
): Promise<UpdateProfilePinResult> {
  try {
    if (!currentPin) {
      return { success: false, error: 'Ingresa tu PIN actual para confirmar' };
    }
    const isValid = await verifyPin(profile, currentPin);
    if (!isValid) {
      return { success: false, error: 'El PIN actual es incorrecto' };
    }

    const updated: Profile = {
      ...profile,
      pinHash: undefined,
      pinSalt: undefined,
      pinIterations: undefined,
    };
    delete updated.pin;

    if (StorageService.saveProfile(updated) === false) {
      return { success: false, error: 'No se pudo guardar: almacenamiento lleno' };
    }
    return { success: true, updated };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Error al remover el PIN',
    };
  }
}

export async function deleteProfileData(profile: Profile, pin?: string): Promise<DeleteProfileResult> {
  try {
    if (isPinProtected(profile)) {
      if (!pin) {
        return { success: false, error: 'Ingresa tu PIN actual para confirmar' };
      }
      if (!(await verifyPin(profile, pin))) {
        return { success: false, error: 'El PIN actual es incorrecto' };
      }
    }

    if (StorageService.deleteProfile(profile.id) === false) {
      return { success: false, error: 'No se pudo eliminar el perfil: almacenamiento lleno' };
    }
    return { success: true };
  } catch {
    return { success: false, error: 'Error al eliminar el perfil' };
  }
}
