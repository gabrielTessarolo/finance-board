import type { SupabaseClient } from '@supabase/supabase-js';
import { todayISO } from '@/lib/format';
import { badRequest, fromDb, notFound } from '../errors';
import {
  INSTALLMENT_ITEM_SELECT,
  INSTALLMENT_SELECT,
  toInstallmentDto,
  toInstallmentItemAsTransactionDto,
  type InstallmentItemRow,
  type InstallmentRow,
} from '../mappers';
import { readJson, type ApiHandler } from '../route';
import {
  installmentCreateSchema,
  installmentItemUpdateSchema,
  installmentListQuerySchema,
  installmentUpdateSchema,
} from '../schemas';
import { searchParamsObject } from './common';

/**
 * Datas das N parcelas, uma por mês, no mesmo dia da primeira.
 * Dia inválido no mês (ex.: 31/fev) → último dia do mês.
 */
function computeInstallmentDates(firstDate: string, count: number): string[] {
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

async function assertCardActiveAndOwn(
  supabase: SupabaseClient,
  cardId: string,
): Promise<void> {
  const { data, error } = await supabase
    .from('cards')
    .select('id, inactivated_at')
    .eq('id', cardId)
    .maybeSingle();
  if (error) throw fromDb(error);
  if (!data) throw badRequest('Cartão inválido.');
  if ((data as { inactivated_at: string | null }).inactivated_at !== null) {
    throw badRequest('Cartão inativo.');
  }
}

async function assertExpenseClass(
  supabase: SupabaseClient,
  classificationId: string,
): Promise<void> {
  const { data, error } = await supabase
    .from('items_classes')
    .select('id, is_receipt, type')
    .eq('id', classificationId)
    .maybeSingle();
  if (error) throw fromDb(error);
  if (!data) throw badRequest('Classificação inválida.');
  const c = data as { is_receipt: boolean; type: string };
  if (c.is_receipt || c.type === 'TRANSFERENCIA_INTERNA') {
    throw badRequest('Parcelamentos só aceitam classes de despesa.');
  }
}

export const list: ApiHandler = async (req, { supabase, user }) => {
  const q = installmentListQuerySchema.parse(searchParamsObject(req));
  let query = supabase
    .from('installments')
    .select(INSTALLMENT_SELECT)
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });
  if (!q.includeCancelled) query = query.is('cancelled_at', null);
  if (q.cardId) query = query.eq('card_id', q.cardId);

  const { data, error } = await query.overrideTypes<InstallmentRow[], { merge: false }>();
  if (error) throw fromDb(error);

  const ids = data.map((r) => r.id);
  const pending = new Map<string, number>();
  if (ids.length > 0) {
    const { data: pendRows, error: pendError } = await supabase
      .from('installment_items')
      .select('installment_id')
      .in('installment_id', ids)
      .gt('transaction_date', todayISO());
    if (pendError) throw fromDb(pendError);
    for (const r of (pendRows ?? []) as { installment_id: string }[]) {
      pending.set(r.installment_id, (pending.get(r.installment_id) ?? 0) + 1);
    }
  }

  return Response.json({
    data: data.map((r) => ({ ...toInstallmentDto(r), pendingCount: pending.get(r.id) ?? 0 })),
  });
};

export const create: ApiHandler = async (req, { supabase, user }) => {
  const input = await readJson(req, installmentCreateSchema);
  await assertCardActiveAndOwn(supabase, input.cardId);
  await assertExpenseClass(supabase, input.classificationId);

  const { data: created, error } = await supabase
    .from('installments')
    .insert({
      user_id: user.id,
      card_id: input.cardId,
      classification_id: input.classificationId,
      description: input.description,
      installments_count: input.installmentsCount,
      installment_value: input.installmentValue,
      first_installment_date: input.firstInstallmentDate,
    })
    .select(INSTALLMENT_SELECT)
    .single<InstallmentRow>();
  if (error) throw fromDb(error);

  const dates = computeInstallmentDates(input.firstInstallmentDate, input.installmentsCount);
  const rows = dates.map((date, i) => ({
    installment_id: created.id,
    user_id: user.id,
    sequence: i + 1,
    description: input.description,
    classification_id: input.classificationId,
    value: input.installmentValue,
    transaction_date: date,
  }));
  const { error: itemsError } = await supabase.from('installment_items').insert(rows);
  if (itemsError) {
    // Rollback manual: se falha ao criar parcelas, apaga o parcelamento.
    await supabase.from('installments').delete().eq('id', created.id);
    throw fromDb(itemsError);
  }

  return Response.json(
    { data: { ...toInstallmentDto(created), pendingCount: dates.filter((d) => d > todayISO()).length } },
    { status: 201 },
  );
};

export const get: ApiHandler = async (_req, { supabase, user, params }) => {
  const { data, error } = await supabase
    .from('installments')
    .select(INSTALLMENT_SELECT)
    .eq('id', params.id)
    .eq('user_id', user.id)
    .maybeSingle<InstallmentRow>();
  if (error) throw fromDb(error);
  if (!data) throw notFound('Parcelamento');

  const { count, error: countError } = await supabase
    .from('installment_items')
    .select('id', { count: 'exact', head: true })
    .eq('installment_id', data.id)
    .gt('transaction_date', todayISO());
  if (countError) throw fromDb(countError);

  return Response.json({ data: { ...toInstallmentDto(data), pendingCount: count ?? 0 } });
};

/**
 * Edição do parcelamento: reflete nas parcelas futuras (transaction_date > hoje).
 * As parcelas passadas mantêm seus valores/descrição individuais.
 * O "edit do parcelamento sempre vence" para parcelas futuras: deleta e recria.
 */
export const update: ApiHandler = async (req, { supabase, user, params }) => {
  const input = await readJson(req, installmentUpdateSchema);

  const { data: current, error: fetchError } = await supabase
    .from('installments')
    .select(INSTALLMENT_SELECT)
    .eq('id', params.id)
    .eq('user_id', user.id)
    .maybeSingle<InstallmentRow>();
  if (fetchError) throw fromDb(fetchError);
  if (!current) throw notFound('Parcelamento');
  if (current.cancelled_at !== null) throw badRequest('Parcelamento cancelado não pode ser editado.');

  if (input.cardId !== undefined) await assertCardActiveAndOwn(supabase, input.cardId);
  if (input.classificationId !== undefined) await assertExpenseClass(supabase, input.classificationId);

  const patch: Record<string, unknown> = {};
  if (input.description !== undefined) patch.description = input.description;
  if (input.cardId !== undefined) patch.card_id = input.cardId;
  if (input.classificationId !== undefined) patch.classification_id = input.classificationId;
  if (input.installmentsCount !== undefined) patch.installments_count = input.installmentsCount;
  if (input.installmentValue !== undefined) patch.installment_value = input.installmentValue;
  if (input.firstInstallmentDate !== undefined) patch.first_installment_date = input.firstInstallmentDate;

  const { data: updated, error: updateError } = await supabase
    .from('installments')
    .update(patch)
    .eq('id', params.id)
    .eq('user_id', user.id)
    .select(INSTALLMENT_SELECT)
    .single<InstallmentRow>();
  if (updateError) throw fromDb(updateError);

  const today = todayISO();

  // Apaga parcelas futuras existentes
  const { error: delError } = await supabase
    .from('installment_items')
    .delete()
    .eq('installment_id', updated.id)
    .gt('transaction_date', today);
  if (delError) throw fromDb(delError);

  // Sequências já existentes (passadas) — não recriar
  const { data: pastRows, error: pastError } = await supabase
    .from('installment_items')
    .select('sequence')
    .eq('installment_id', updated.id);
  if (pastError) throw fromDb(pastError);
  const taken = new Set(((pastRows ?? []) as { sequence: number }[]).map((r) => r.sequence));

  // Recria as parcelas futuras com base no novo spec
  const dates = computeInstallmentDates(updated.first_installment_date, updated.installments_count);
  const inserts = dates
    .map((date, i) => ({ seq: i + 1, date }))
    .filter(({ seq, date }) => date > today && !taken.has(seq))
    .map(({ seq, date }) => ({
      installment_id: updated.id,
      user_id: user.id,
      sequence: seq,
      description: updated.description,
      classification_id: updated.classification_id,
      value: updated.installment_value,
      transaction_date: date,
    }));
  if (inserts.length > 0) {
    const { error: insertError } = await supabase.from('installment_items').insert(inserts);
    if (insertError) throw fromDb(insertError);
  }

  const { count: pending } = await supabase
    .from('installment_items')
    .select('id', { count: 'exact', head: true })
    .eq('installment_id', updated.id)
    .gt('transaction_date', today);

  return Response.json({ data: { ...toInstallmentDto(updated), pendingCount: pending ?? 0 } });
};

/** Cancelamento: marca cancelled_at e apaga parcelas futuras. Parcelas passadas permanecem. */
export const remove: ApiHandler = async (_req, { supabase, user, params }) => {
  const { data, error } = await supabase
    .from('installments')
    .update({ cancelled_at: new Date().toISOString() })
    .eq('id', params.id)
    .eq('user_id', user.id)
    .is('cancelled_at', null)
    .select('id')
    .maybeSingle();
  if (error) throw fromDb(error);
  if (!data) throw notFound('Parcelamento');

  const { error: delError } = await supabase
    .from('installment_items')
    .delete()
    .eq('installment_id', params.id)
    .gt('transaction_date', todayISO());
  if (delError) throw fromDb(delError);

  return new Response(null, { status: 204 });
};

// -------- Parcelas individuais (como "transações" editáveis) --------

export const getItem: ApiHandler = async (_req, { supabase, user, params }) => {
  const { data, error } = await supabase
    .from('installment_items')
    .select(INSTALLMENT_ITEM_SELECT)
    .eq('id', params.id)
    .eq('user_id', user.id)
    .maybeSingle<InstallmentItemRow>();
  if (error) throw fromDb(error);
  if (!data) throw notFound('Parcela');
  return Response.json({ data: toInstallmentItemAsTransactionDto(data) });
};

export const updateItem: ApiHandler = async (req, { supabase, user, params }) => {
  const input = await readJson(req, installmentItemUpdateSchema);
  if (input.classificationId !== undefined) {
    const { data, error } = await supabase
      .from('items_classes')
      .select('id')
      .eq('id', input.classificationId)
      .maybeSingle();
    if (error) throw fromDb(error);
    if (!data) throw badRequest('Classificação inválida.');
  }

  const patch: Record<string, unknown> = {};
  if (input.description !== undefined) patch.description = input.description;
  if (input.classificationId !== undefined) patch.classification_id = input.classificationId;
  if (input.value !== undefined) patch.value = input.value;
  if (input.transactionDate !== undefined) patch.transaction_date = input.transactionDate;
  if (input.customData !== undefined) patch.custom_data = input.customData;

  const { data, error } = await supabase
    .from('installment_items')
    .update(patch)
    .eq('id', params.id)
    .eq('user_id', user.id)
    .select(INSTALLMENT_ITEM_SELECT)
    .maybeSingle<InstallmentItemRow>();
  if (error) throw fromDb(error);
  if (!data) throw notFound('Parcela');
  return Response.json({ data: toInstallmentItemAsTransactionDto(data) });
};

export const removeItem: ApiHandler = async (_req, { supabase, user, params }) => {
  const { data, error } = await supabase
    .from('installment_items')
    .delete()
    .eq('id', params.id)
    .eq('user_id', user.id)
    .select('id');
  if (error) throw fromDb(error);
  if (!data || data.length === 0) throw notFound('Parcela');
  return new Response(null, { status: 204 });
};
