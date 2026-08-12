export const DATE_FORMAT_LABEL = 'DD-MM-AAAA';
export const DATE_PLACEHOLDER = '15-08-2026';

/** Formato único do projeto: DD-MM-AAAA (aceita também DD/MM/AAAA na digitação). */
export function parseDate(value: string): Date | undefined {
  const trimmed = value.trim();
  const match = /^(\d{2})[-/](\d{2})[-/](\d{4})$/.exec(trimmed);
  if (!match) return undefined;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(year, month - 1, day, 12, 0, 0);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return undefined;
  }

  return date;
}

export function formatDate(date: Date): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}-${month}-${year}`;
}

export function isValidDate(value: string): boolean {
  return Boolean(parseDate(value));
}

export function formatDeadline(value: string | undefined): string {
  if (!value?.trim()) return 'Sem prazo';
  return value.trim();
}
