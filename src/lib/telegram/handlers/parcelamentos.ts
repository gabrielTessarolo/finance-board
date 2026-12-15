import 'server-only';
import { createBearerClient } from '@/lib/supabase/clients';
import { formatBRL, formatDate, todayISO } from '@/lib/format';
import type { ClassType } from '@/lib/types';
import {
  answerCallbackQuery,
  sendMessage,
  sendMessageWithForceReply,
  sendMessageWithKeyboard,
} from '../send';

const SECTION_ORDER: ClassType[] = ['DESPESA_ESSENCIAL', 'DESPESA_NAO_ESSENCIAL', 'OUTRAS_DESPESAS'];
const SECTION_LABELS: Record<ClassType, string> = {
  RECEITA: '💰 Receitas',
  DESPESA_ESSENCIAL: '🏠 Despesas essenciais',
  DESPESA_NAO_ESSENCIAL: '🎮 Despesas não essenciais',
  OUTRAS_DESPESAS: '📦 Outras despesas',
  TRANSFERENCIA_INTERNA: '🔄 Transferências internas',
};

export const PAR_CLASS_PREFIX = 'par-c:';
export const PAR_CARD_PREFIX = 'par-k:';
export const PAR_NEW_BUTTON = 'par:new';

function computeDates(firstDate: string, count: number): string[] {
  const [y0, m0, d0] = firstDate.split('-').map(Number);
  const dates: string[] = [];
  for (let i = 0; i < count; i++) {
    const year = y0 + Math.floor((m0 - 1 + i) / 12);
    const month = ((m0 - 1 + i) % 12) + 1;
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const day = Math.min(d0, lastDay);
    dates.push(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
  }
  return dates;
}

/** /parcelamentos — lista os ativos + botão novo. */
export async function showInstallments(chatId: number, accessToken: string): Promise<void> {
  const supabase = createBearerClient(accessToken);
  const today = todayISO();

  const { data, error } = await supabase
    .from('installments')
    .select(
      'id, description, installments_count, installment_value, first_installment_date, card:cards(name)',
    )
    .is('cancelled_at', null)
    .order('created_at', { ascending: false });

  if (error) {
    await sendMessage(chatId, 'Não foi possível carregar os parcelamentos. Tente novamente.');
    return;
  }

  const rows = ((data ?? []) as unknown) as {
    id: string;
    description: string;
    installments_count: number;
    installment_value: number;
    first_installment_date: string;
    card: { name: string } | null;
  }[];

  // Conta parcelas futuras
  const pending = new Map<string, number>();
  if (rows.length > 0) {
    const { data: pendRows } = await supabase
      .from('installment_items')
      .select('installment_id')
      .in(
        'installment_id',
        rows.map((r) => r.id),
      )
      .gt('transaction_date', today);
    for (const r of (pendRows ?? []) as { installment_id: string }[]) {
      pending.set(r.installment_id, (pending.get(r.installment_id) ?? 0) + 1);
    }
  }

  const active = rows.filter((r) => (pending.get(r.id) ?? 0) > 0);

  const lines: string[] = ['📅 *Parcelamentos ativos*', ''];
  if (active.length === 0) {
    lines.push('_Nenhum parcelamento ativo._');
  } else {
    for (const r of active) {
      const pend = pending.get(r.id) ?? 0;
      lines.push(
        `• *${r.description}* — ${r.card?.name ?? '?'}`,
        `  ${pend}/${r.installments_count} futuras · ${formatBRL(Number(r.installment_value))}/parcela · 1ª: ${formatDate(r.first_installment_date)}`,
      );
    }
  }

  await sendMessageWithKeyboard(chatId, lines.join('\n'), [
    [{ text: '➕ Novo parcelamento', callback_data: PAR_NEW_BUTTON }],
  ]);
}

/** Callback "Novo parcelamento" — mostra teclado com classes de despesa. */
export async function handleNewInstallmentCallback(
  chatId: number,
  callbackQueryId: string,
  accessToken: string,
): Promise<void> {
  await answerCallbackQuery(callbackQueryId);
  const supabase = createBearerClient(accessToken);

  const { data: classes, error } = await supabase
    .from('items_classes')
    .select('id, name, type, is_receipt')
    .eq('is_receipt', false)
    .neq('type', 'TRANSFERENCIA_INTERNA')
    .order('name');

  if (error || !classes?.length) {
    await sendMessage(chatId, 'Não foi possível carregar as classes de despesa.');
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
      const row = [{ text: group[i].name, callback_data: `${PAR_CLASS_PREFIX}${group[i].id}` }];
      if (group[i + 1]) {
        row.push({ text: group[i + 1].name, callback_data: `${PAR_CLASS_PREFIX}${group[i + 1].id}` });
      }
      keyboard.push(row);
    }
  }

  await sendMessageWithKeyboard(chatId, 'Selecione a classe:', keyboard);
}

/** Callback com classe selecionada — mostra teclado de cartões ativos (classId no texto). */
export async function handleInstallmentClassCallback(
  chatId: number,
  callbackQueryId: string,
  callbackData: string,
  accessToken: string,
): Promise<void> {
  await answerCallbackQuery(callbackQueryId);
  const classId = callbackData.slice(PAR_CLASS_PREFIX.length);

  const supabase = createBearerClient(accessToken);

  const [{ data: cls }, { data: cards }] = await Promise.all([
    supabase.from('items_classes').select('name').eq('id', classId).maybeSingle(),
    supabase
      .from('cards')
      .select('id, name')
      .is('inactivated_at', null)
      .order('name'),
  ]);

  const list = (cards ?? []) as { id: string; name: string }[];
  if (!list.length) {
    await sendMessage(
      chatId,
      'Você não tem cartões ativos. Use /meus-cartoes para cadastrar um antes.',
    );
    return;
  }

  const className = (cls as { name: string } | null)?.name ?? '?';
  const keyboard: { text: string; callback_data: string }[][] = [];
  for (let i = 0; i < list.length; i += 2) {
    const row = [{ text: list[i].name, callback_data: `${PAR_CARD_PREFIX}${list[i].id}` }];
    if (list[i + 1]) row.push({ text: list[i + 1].name, callback_data: `${PAR_CARD_PREFIX}${list[i + 1].id}` });
    keyboard.push(row);
  }

  // Classe fica no texto para ser recuperada quando o cartão for escolhido
  await sendMessageWithKeyboard(
    chatId,
    [`Classe: *${className}*`, '', 'Selecione o cartão:', '', `class:${classId}`].join('\n'),
    keyboard,
  );
}

/** Callback com cartão selecionado — pega classId do texto anterior e pede dados por force_reply. */
export async function handleInstallmentCardCallback(
  chatId: number,
  callbackQueryId: string,
  callbackData: string,
  previousText: string,
): Promise<void> {
  await answerCallbackQuery(callbackQueryId);
  const cardId = callbackData.slice(PAR_CARD_PREFIX.length);
  const match = /\bclass:([a-f0-9-]{36})\b/.exec(previousText);
  if (!match) {
    await sendMessage(chatId, 'Sessão perdida. Use /parcelamentos para recomeçar.');
    return;
  }
  const classId = match[1];

  await sendMessageWithForceReply(
    chatId,
    [
      'Envie no formato:',
      '`Descrição | Qtd parcelas | Valor da parcela`',
      '',
      'Exemplo: `Notebook | 10 | 450,00`',
      '',
      `par:${classId}:${cardId}`,
    ].join('\n'),
  );
}

/** Reply ao force_reply — cria o parcelamento com data da primeira parcela = hoje. */
export async function handleInstallmentReply(
  replyText: string,
  replyToText: string,
  accessToken: string,
  userId: string,
): Promise<string> {
  const match = /\bpar:([a-f0-9-]{36}):([a-f0-9-]{36})\b/.exec(replyToText);
  if (!match) return 'Sessão perdida. Use /parcelamentos para recomeçar.';
  const [, classId, cardId] = match;

  const parts = replyText.split('|').map((p) => p.trim());
  if (parts.length !== 3) {
    return 'Formato inválido. Envie: `Descrição | Qtd | Valor`. Ex: `Notebook | 10 | 450,00`';
  }
  const [description, countRaw, valueRaw] = parts;
  const count = Number(countRaw);
  const value = Number(valueRaw.replace(/^R?\$?/i, '').replace(/\./g, '').replace(',', '.'));
  if (!description) return 'Descrição é obrigatória.';
  if (!Number.isInteger(count) || count < 1 || count > 360) return 'Quantidade de parcelas inválida.';
  if (!Number.isFinite(value) || value <= 0) return 'Valor inválido.';

  const supabase = createBearerClient(accessToken);
  const firstDate = todayISO();

  const { data: created, error } = await supabase
    .from('installments')
    .insert({
      user_id: userId,
      card_id: cardId,
      classification_id: classId,
      description,
      installments_count: count,
      installment_value: value,
      first_installment_date: firstDate,
    })
    .select('id')
    .single();
  if (error || !created) {
    console.error('[telegram/parcelamentos] erro:', error);
    return 'Erro ao criar o parcelamento. Verifique se o cartão ainda está ativo.';
  }

  const dates = computeDates(firstDate, count);
  const rows = dates.map((date, i) => ({
    installment_id: (created as { id: string }).id,
    user_id: userId,
    sequence: i + 1,
    description,
    classification_id: classId,
    value,
    transaction_date: date,
  }));
  const { error: itemsError } = await supabase.from('installment_items').insert(rows);
  if (itemsError) {
    await supabase.from('installments').delete().eq('id', (created as { id: string }).id);
    console.error('[telegram/parcelamentos] erro ao criar parcelas:', itemsError);
    return 'Erro ao gerar as parcelas. Tente novamente.';
  }

  return [
    `✅ *Parcelamento criado!*`,
    '',
    `${description}`,
    `${count}x de ${formatBRL(value)} = ${formatBRL(count * value)}`,
    `1ª parcela: ${formatDate(firstDate)}`,
  ].join('\n');
}
