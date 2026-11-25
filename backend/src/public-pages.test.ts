/** Páginas públicas (fora da API): política de privacidade e abertura de convite. */
import { afterAll, describe, expect, it } from 'vitest';
import { call, closeApp } from './test/harness';

afterAll(async () => {
  await closeApp();
});

describe('páginas públicas', () => {
  it('serve a política de privacidade em HTML', async () => {
    const response = await call('GET', '/privacy');
    expect(response.status).toBe(200);
    expect(response.text).toContain('<html');
    expect(response.text.toLowerCase()).toContain('privacidade');
  });

  it('abre o convite com o app e oferece o link de download quando configurado', async () => {
    const response = await call('GET', '/invite?invite=abc&token=def');
    expect(response.status).toBe(200);
    expect(response.text).toContain('ascendra://register');
  });

  it('recusa abrir convite sem parâmetros', async () => {
    const response = await call('GET', '/invite');
    expect(response.status).toBe(400);
  });
});
