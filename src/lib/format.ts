import type { ClassType } from './types';

export const APP_TIMEZONE = 'America/Sao_Paulo';

export const CLASS_TYPE_LABELS: Record<ClassType, string> = {
  RECEITA: 'Receita',
  DESPESA_ESSENCIAL: 'Despesa essencial',
  DESPESA_NAO_ESSENCIAL: 'Despesa não essencial',
  OUTRAS_DESPESAS: 'Outras despesas',
  TRANSFERENCIA_INTERNA: 'Transferência interna',
};

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatBRL(value: number): string {
  return brl.format(value);
}

/** Data de hoje (YYYY-MM-DD) no fuso do app. */
export function todayISO(): string {
  return new Date().toLocaleDateString('sv-SE', { timeZone: APP_TIMEZONE });
}

/** Mês atual (YYYY-MM) no fuso do app. */
export function currentMonth(): string {
  return todayISO().slice(0, 7);
}

/** Primeiro e último dia de um mês YYYY-MM. */
export function monthRange(month: string): { from: string; to: string } {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` };
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Lista inclusiva de meses YYYY-MM entre `from` e `to`. */
export function monthsInRange(from: string, to: string): string[] {
  if (from > to) return [];
  const months: string[] = [];
  let cur = from;
  while (cur <= to) {
    months.push(cur);
    cur = shiftMonth(cur, 1);
  }
  return months;
}

/** Quantidade de meses (inclusivo) entre `from` e `to`. */
export function monthSpan(from: string, to: string): number {
  const [fy, fm] = from.split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  return (ty - fy) * 12 + (tm - fm) + 1;
}

export function formatMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const label = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Formato curto "mmm/YY" em pt-BR (ex.: "jul/26"). */
export function formatMonthShort(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const label = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('pt-BR', {
    month: 'short',
    timeZone: 'UTC',
  });
  return label.replace('.', '') + '/' + String(y).slice(2);
}

export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}
