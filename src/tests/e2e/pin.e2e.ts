/// <reference types="node" />
import { pbkdf2Sync } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, sembrar, test } from './base';

const PIN = '4821';
const SAL = '00112233445566778899aabbccddeeff';
const ITERACIONES = 600000;
// Calculado con Node y no con pinHash.ts: si la app cambia el algoritmo, los PIN ya guardados dejarían de abrir.
const HASH = pbkdf2Sync(PIN, Buffer.from(SAL, 'hex'), ITERACIONES, 32, 'sha256').toString('hex');

const perfilActivo = (page: Page) => page.evaluate(() => localStorage.getItem('espiralia_active_profile_id'));
const probarPin = async (page: Page, pin: string, boton: string) => {
  await page.getByLabel('PIN de acceso').fill(pin);
  await page.getByRole('dialog').getByRole('button', { name: boton }).click();
};

test.beforeEach(async ({ page }) => {
  await sembrar(page, {
    espiralia_profiles: [
      { id: 'p1', name: 'Ana', avatar: 'A', createdAt: '2026-12-20T12:00:00.000Z', pinHash: HASH, pinSalt: SAL, pinIterations: ITERACIONES },
    ],
  });
});

test('sin sesión, una vista protegida lleva al acceso', async ({ page }) => {
  await page.goto('/#/notes');

  await expect(page).toHaveURL(/#\/login$/);
  await expect(page.locator('#main-content')).toHaveCount(0);
});

test('un PIN incorrecto no abre el perfil y el correcto sí', async ({ page }) => {
  await page.goto('/#/login');

  await probarPin(page, '0000', 'Desbloquear');
  await expect(page.getByText('PIN incorrecto. Inténtalo de nuevo.')).toBeVisible();
  await expect(page).toHaveURL(/#\/login$/);
  expect(await perfilActivo(page)).toBeNull();

  await probarPin(page, PIN, 'Desbloquear');
  await expect(page).toHaveURL(/#\/dashboard$/);
  expect(await perfilActivo(page)).toBe('p1');
});

test('exportar pide el PIN y no abre sesión', async ({ page }) => {
  let descargas = 0;
  page.on('download', () => { descargas += 1; });
  await page.goto('/#/login');
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
  await page.getByRole('button', { name: 'Exportar respaldo (.json)' }).click();
  await expect(page.getByRole('dialog', { name: 'PIN para exportar' })).toBeVisible();

  await probarPin(page, '0000', 'Exportar respaldo');
  await expect(page.getByText('PIN incorrecto. Inténtalo de nuevo.')).toBeVisible();
  expect(descargas).toBe(0);

  const descarga = page.waitForEvent('download');
  await probarPin(page, PIN, 'Exportar respaldo');
  const respaldo = JSON.parse(await readFile(await (await descarga).path(), 'utf8'));
  expect(respaldo.profile.name).toBe('Ana');
  await expect(page).toHaveURL(/#\/login$/);
  expect(await perfilActivo(page)).toBeNull();
});
