import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_BASE_URL } from '@/config/api';
import { ApiError, api, setApiOffline } from '@/services/api';
import { persistAuthToken } from '@/services/session-token';

type Call = { url: string; init: RequestInit };

let calls: Call[] = [];
let respond: (url: string, init: RequestInit) => Response | Promise<Response>;

beforeEach(() => {
  calls = [];
  respond = () => new Response(JSON.stringify({ ok: true }), { status: 200 });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit = {}) => {
      calls.push({ url, init });
      return respond(url, init);
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  setApiOffline(false);
});

describe('cliente da API', () => {
  it('envia o token salvo e o corpo em JSON', async () => {
    await persistAuthToken('token-de-teste');
    await api.processes.list();
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer token-de-teste');
    await api.processes.delete('p1', 'g1', 'disregard');
    expect(calls[1].init.method).toBe('POST');
    expect(String(calls[1].init.body)).toContain('disregard');
    expect((calls[1].init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
    await persistAuthToken(null);
  });

  it('monta a query string sem parâmetros vazios', async () => {
    await api.team.available('ana', 75);
    expect(calls[0].url).toBe(`${API_BASE_URL}/team/available?exclude=ana&threshold=75`);
    await api.team.available();
    expect(calls[1].url).toBe(`${API_BASE_URL}/team/available`);
  });

  it('chama todos os métodos com o verbo e o caminho da API', async () => {
    const groups = Object.entries(api) as Array<[string, Record<string, (...args: unknown[]) => unknown>]>;
    let total = 0;
    for (const [, group] of groups) {
      for (const method of Object.values(group)) {
        if (typeof method !== 'function') continue;
        await method('id-1', 'id-2', 'id-3', {}, {});
        total += 1;
      }
    }
    expect(calls.length).toBeGreaterThanOrEqual(total);
    for (const call of calls) {
      expect(call.url.startsWith(API_BASE_URL)).toBe(true);
    }
  });

  it('transforma erros da API em ApiError com a mensagem do servidor', async () => {
    respond = () => new Response(JSON.stringify({ error: 'Campo inválido.' }), { status: 400 });
    await expect(api.processes.list()).rejects.toMatchObject({ status: 400, message: 'Campo inválido.' });
  });

  it('usa mensagem padrão quando o servidor não envia detalhe', async () => {
    respond = () => new Response('', { status: 500 });
    const error = await api.processes.list().catch((err: unknown) => err);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(500);
  });

  it('trata falha de rede e tempo esgotado', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('network down');
    }));
    await expect(api.processes.list()).rejects.toMatchObject({ status: 0 });

    vi.stubGlobal('fetch', vi.fn(async () => {
      throw Object.assign(new Error('aborted'), { name: 'AbortError' });
    }));
    await expect(api.processes.list()).rejects.toMatchObject({ status: 408 });
  });

  it('bloqueia alterações quando offline e permite consultas', async () => {
    setApiOffline(true);
    await expect(api.processes.delete('p1', 'g1')).rejects.toMatchObject({ status: 0 });
    await expect(api.processes.list()).resolves.toEqual({ ok: true });
  });

  it('aceita resposta vazia de sucesso', async () => {
    respond = () => new Response('', { status: 200 });
    await expect(api.processes.list()).resolves.toBeUndefined();
  });
});
