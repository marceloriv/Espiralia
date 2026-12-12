import { describe, it, expect } from 'vitest';

describe('Smoke test', () => {
  it('confirms test runner works', () => {
    expect(document.body).toBeInstanceOf(HTMLElement);
  });
});
