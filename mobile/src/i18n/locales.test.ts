import { describe, expect, it } from 'vitest';
import { en } from '@/i18n/locales/en';
import { pt } from '@/i18n/locales/pt';

type Dictionary = Record<string, unknown>;

function flatten(dictionary: Dictionary, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(dictionary)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object') {
      Object.assign(out, flatten(value as Dictionary, path));
    } else {
      out[path] = String(value);
    }
  }
  return out;
}

const ptKeys = flatten(pt as Dictionary);
const enKeys = flatten(en as Dictionary);

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((match) => match[1]).sort();
}

describe('dicionários de idioma', () => {
  it('pt e en têm exatamente as mesmas chaves', () => {
    expect(Object.keys(enKeys).sort()).toEqual(Object.keys(ptKeys).sort());
  });

  it('nenhum texto está vazio', () => {
    const vazias = [...Object.entries(ptKeys), ...Object.entries(enKeys)].filter(([, text]) => text.trim() === '');
    expect(vazias).toEqual([]);
  });

  it('cada variável ({{nome}}) aparece nos dois idiomas', () => {
    const divergentes = Object.keys(ptKeys).filter(
      (key) => JSON.stringify(placeholders(ptKeys[key])) !== JSON.stringify(placeholders(enKeys[key] ?? '')),
    );
    expect(divergentes).toEqual([]);
  });
});
