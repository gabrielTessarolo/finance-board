import { todayISO } from '@/lib/format';
import { badRequest, conflict, fromDb, notFound } from '../errors';
import { CARD_COLUMNS, toCardDto, type CardRow } from '../mappers';
import { readJson, type ApiHandler } from '../route';
import { cardCreateSchema, cardUpdateSchema } from '../schemas';

const NAME_TAKEN = 'Já existe um cartão ativo com este nome.';

export const list: ApiHandler = async (_req, { supabase, user }) => {
  const { data, error } = await supabase
    .from('cards')
    .select(CARD_COLUMNS)
    .eq('user_id', user.id)
    .order('inactivated_at', { ascending: true, nullsFirst: true })
    .order('name')
    .overrideTypes<CardRow[], { merge: false }>();
  if (error) throw fromDb(error);
  return Response.json({ data: data.map(toCardDto) });
};

export const create: ApiHandler = async (req, { supabase, user }) => {
  const input = await readJson(req, cardCreateSchema);
  const { data, error } = await supabase
    .from('cards')
    .insert({
      name: input.name,
      closing_day: input.closingDay,
      user_id: user.id,
    })
    .select(CARD_COLUMNS)
    .single<CardRow>();
  if (error) {
    if (error.code === '23505') throw conflict(NAME_TAKEN);
    throw fromDb(error);
  }
  return Response.json({ data: toCardDto(data) }, { status: 201 });
};

export const get: ApiHandler = async (_req, { supabase, user, params }) => {
  const { data, error } = await supabase
    .from('cards')
    .select(CARD_COLUMNS)
    .eq('id', params.id)
    .eq('user_id', user.id)
    .maybeSingle<CardRow>();
  if (error) throw fromDb(error);
  if (!data) throw notFound('Cartão');
  return Response.json({ data: toCardDto(data) });
};

export const update: ApiHandler = async (req, { supabase, user, params }) => {
  const input = await readJson(req, cardUpdateSchema);

  const { data: current, error: fetchError } = await supabase
    .from('cards')
    .select(CARD_COLUMNS)
    .eq('id', params.id)
    .eq('user_id', user.id)
    .maybeSingle<CardRow>();
  if (fetchError) throw fromDb(fetchError);
  if (!current) throw notFound('Cartão');

  const patch: Record<string, unknown> = {};
  if (input.name !== undefined) patch.name = input.name;
  if (input.closingDay !== undefined) patch.closing_day = input.closingDay;

  if (input.inactivated !== undefined) {
    const wantInactive = input.inactivated;
    const isInactive = current.inactivated_at !== null;
    if (wantInactive && !isInactive) {
      // Só pode inativar se não houver parcela futura ativa
      const { count, error: countError } = await supabase
        .from('installment_items')
        .select('id, installments!inner(cancelled_at, card_id)', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('installments.card_id', params.id)
        .is('installments.cancelled_at', null)
        .gt('transaction_date', todayISO());
      if (countError) throw fromDb(countError);
      if ((count ?? 0) > 0) {
        throw badRequest(
          'Não é possível inativar: este cartão tem parcelamentos ativos com parcelas futuras.',
        );
      }
      patch.inactivated_at = new Date().toISOString();
    } else if (!wantInactive && isInactive) {
      patch.inactivated_at = null;
    }
  }

  const { data, error } = await supabase
    .from('cards')
    .update(patch)
    .eq('id', params.id)
    .eq('user_id', user.id)
    .select(CARD_COLUMNS)
    .maybeSingle<CardRow>();
  if (error) {
    if (error.code === '23505') throw conflict(NAME_TAKEN);
    throw fromDb(error);
  }
  if (!data) throw notFound('Cartão');
  return Response.json({ data: toCardDto(data) });
};
