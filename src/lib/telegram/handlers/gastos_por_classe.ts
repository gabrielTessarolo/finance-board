import 'server-only';
import { createBearerClient } from '@/lib/supabase/clients';
import {
  currentMonth,
  formatBRL,
  formatMonthShort,
  monthRange,
  monthsInRange,
  shiftMonth,
} from '@/lib/format';
import type { ClassType } from '@/lib/types';
import { answerCallbackQuery, sendMessage, sendMessageWithKeyboard } from '../send';

const SECTION_ORDER: ClassType[] = [
  'RECEITA',
  'DESPESA_ESSENCIAL',
  'DESPESA_NAO_ESSENCIAL',
  'OUTRAS_DESPESAS',
  'TRANSFERENCIA_INTERNA',
];

const SECTION_LABELS: Record<ClassType, string> = {
  RECEITA: '💰 Receitas',
  DESPESA_ESSENCIAL: '🏠 Despesas essenciais',
  DESPESA_NAO_ESSENCIAL: '🎮 Despesas não essenciais',
  OUTRAS_DESPESAS: '📦 Outras despesas',
  TRANSFERENCIA_INTERNA: '🔄 Transferências internas',
};

const BAR_CHAR = '█';
const BAR_WIDTH = 14;
const MONTH_WIDTH = 6; // "jul/26"
const COL_SEP = '  ';

/** /gastos-por-classe — mostra teclado de categorias organizado por seção. */
export async function showGastosPorClasseCategories(
  chatId: number,
  accessToken: string,
): Promise<void> {
  const supabase = createBearerClient(accessToken);
  const { data: classes, error } = await supabase
    .from('items_classes')
    .select('id, name, type')
    .order('name');

  if (error || !classes?.length) {
    await sendMessage(chatId, 'Não foi possível carregar as categorias. Tente novamente.');
    return;
  }

  const keyboard: { text: string; callback_data: string }[][] = [];

  for (const type of SECTION_ORDER) {
    const group = (classes as { id: string; name: string; type: ClassType }[]).filter(
      (c) => c.type === type,
    );
    if (!group.length) continue;

    keyboard.push([{ text: SECTION_LABELS[type], callback_data: 'noop' }]);

    for (let i = 0; i < group.length; i += 2) {
      const row = [{ text: group[i].name, callback_data: `exp:${group[i].id}` }];
      if (group[i + 1]) {
        row.push({ text: group[i + 1].name, callback_data: `exp:${group[i + 1].id}` });
      }
      keyboard.push(row);
    }
  }

  await sendMessageWithKeyboard(
    chatId,
    'Selecione a categoria para ver os últimos 6 meses:',
    keyboard,
  );
}

/** Callback `exp:<classId>` — monta o histograma dos últimos 6 meses da classe. */
export async function handleGastosPorClasseCallback(
  chatId: number,
  callbackQueryId: string,
  callbackData: string,
  accessToken: string,
): Promise<void> {
  await answerCallbackQuery(callbackQueryId);
  if (!callbackData.startsWith('exp:')) return;

  const classId = callbackData.slice(4);
  const supabase = createBearerClient(accessToken);

  const { data: cls } = await supabase
    .from('items_classes')
    .select('name')
    .eq('id', classId)
    .maybeSingle();
  if (!cls) {
    await sendMessage(chatId, 'Categoria não encontrada.');
    return;
  }

  const endMonth = currentMonth();
  const startMonth = shiftMonth(endMonth, -5);
  const { from } = monthRange(startMonth);
  const { to } = monthRange(endMonth);

  const { data: rows, error } = await supabase
    .from('transaction_items')
    .select('transaction_date, value')
    .eq('classification_id', classId)
    .gte('transaction_date', from)
    .lte('transaction_date', to);

  if (error) {
    console.error('[telegram/gastos-por-classe] erro:', error);
    await sendMessage(chatId, 'Erro ao buscar as transações.');
    return;
  }

  const months = monthsInRange(startMonth, endMonth);
  const totals = new Map<string, number>(months.map((m) => [m, 0]));
  for (const r of (rows ?? []) as { transaction_date: string; value: number }[]) {
    const key = r.transaction_date.slice(0, 7);
    totals.set(key, (totals.get(key) ?? 0) + Math.abs(Number(r.value)));
  }

  const values = months.map((m) => totals.get(m) ?? 0);
  const max = Math.max(...values);
  const total = values.reduce((a, b) => a + b, 0);
  const avg = total / months.length;

  // Amount column: right-aligned, width = maior string BRL do conjunto
  const amountWidth = Math.max(
    ...values.map((v) => formatBRL(v).length),
    formatBRL(total).length,
    formatBRL(avg).length,
  );

  const lines: string[] = [];
  for (let i = 0; i < months.length; i++) {
    const value = values[i];
    const barLen = max === 0 ? 0 : Math.round((value / max) * BAR_WIDTH);
    const bar = BAR_CHAR.repeat(barLen).padEnd(BAR_WIDTH);
    const amount = formatBRL(value).padStart(amountWidth);
    lines.push(`${formatMonthShort(months[i]).padEnd(MONTH_WIDTH)}${COL_SEP}${bar}${COL_SEP}${amount}`);
  }

  const rowWidth = MONTH_WIDTH + COL_SEP.length + BAR_WIDTH + COL_SEP.length + amountWidth;
  const padAfterLabel = (label: string) => ' '.repeat(Math.max(rowWidth - label.length - amountWidth, 1));
  lines.push('─'.repeat(rowWidth));
  lines.push(`Total${padAfterLabel('Total')}${formatBRL(total).padStart(amountWidth)}`);
  lines.push(`Média${padAfterLabel('Média')}${formatBRL(avg).padStart(amountWidth)}`);

  const name = (cls as { name: string }).name;
  const body = '```\n' + lines.join('\n') + '\n```';
  await sendMessage(chatId, `📊 *${name}*\nÚltimos 6 meses\n\n${body}`);
}
