import { describe, it, expect } from 'vitest';
import { toHex, fromHex } from '../utils/hex';

describe('hex utils', () => {
  // Técnica: partición de equivalencia sobre todo el rango de bytes (0x00..0xff) y entradas borde.
  it('convierte ida y vuelta todos los valores de byte 0..255', () => {
    const original = new Uint8Array(256);
    for (let i = 0; i < 256; i++) original[i] = i;

    const encoded = toHex(original);
    expect(encoded).toHaveLength(512);
    expect(encoded.startsWith('000102')).toBe(true);
    expect(encoded.endsWith('fdfeff')).toBe(true);
    expect(fromHex(encoded)).toEqual(original);
  });

  it('acepta ArrayBuffer, hex en mayúsculas, longitud impar e inválidos', () => {
    const buf = new Uint8Array([0x0a, 0xff]).buffer;
    expect(toHex(buf)).toBe('0aff');
    expect(fromHex('0AFF')).toEqual(new Uint8Array([0x0a, 0xff]));
    expect(fromHex('')).toEqual(new Uint8Array(0));
    expect(fromHex('abc')).toEqual(new Uint8Array([0xab]));
    expect(fromHex('za01')).toEqual(new Uint8Array([0x00, 0x01]));
  });
});
