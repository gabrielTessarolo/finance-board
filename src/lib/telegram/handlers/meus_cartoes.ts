import 'server-only';
import { createBearerClient } from '@/lib/supabase/clients';
import {
  answerCallbackQuery,
  sendMessage,
  sendMessageWithForceReply,
  sendMessageWithKeyboard,
} from '../send';

const MARKER = 'card:new';

/** /meus-cartoes — lista cartões do usuário + botão para adicionar. */
export async function showCards(chatId: number, accessToken: string): Promise<void> {
  const supabase = createBearerClient(accessToken);
  const { data, error } = await supabase
    .from('cards')
    .select('id, name, closing_day, inactivated_at')
    .order('inactivated_at', { ascending: true, nullsFirst: true })
    .order('name');

  if (error) {
    await sendMessage(chatId, 'Não foi possível carregar os cartões. Tente novamente.');
    return;
  }

  const rows = (data ?? []) as {
    id: string;
    name: string;
    closing_day: number;
    inactivated_at: string | null;
  }[];

  const active = rows.filter((c) => !c.inactivated_at);
  const inactive = rows.filter((c) => c.inactivated_at);

  const lines: string[] = ['💳 *Meus Cartões*', ''];
  if (active.length === 0) {
    lines.push('_Nenhum cartão ativo._');
  } else {
    lines.push('*Ativos:*');
    for (const c of active) lines.push(`• ${c.name} — fechamento dia ${c.closing_day}`);
  }
  if (inactive.length > 0) {
    lines.push('', '*Inativos:*');
    for (const c of inactive) lines.push(`• ~${c.name}~ — fechamento dia ${c.closing_day}`);
  }

  await sendMessageWithKeyboard(chatId, lines.join('\n'), [
    [{ text: '➕ Adicionar cartão', callback_data: MARKER }],
  ]);
}

/** Callback do botão "Adicionar cartão" — envia force_reply pedindo nome e dia. */
export async function handleAddCardCallback(
  chatId: number,
  callbackQueryId: string,
): Promise<void> {
  await answerCallbackQuery(callbackQueryId);
  await sendMessageWithForceReply(
    chatId,
    [
      'Envie no formato: `Nome | Dia de fechamento`',
      'Exemplo: `Nubank | 10`',
      '',
      MARKER,
    ].join('\n'),
  );
}

/** Reply ao force_reply de adicionar cartão. */
export async function handleAddCardReply(
  replyText: string,
  accessToken: string,
  userId: string,
): Promise<string> {
  const parts = replyText.split('|').map((p) => p.trim());
  if (parts.length !== 2) {
    return 'Formato inválido. Envie: `Nome | Dia`. Exemplo: `Nubank | 10`';
  }
  const [name, dayRaw] = parts;
  const day = Number(dayRaw);
  if (!name || !Number.isInteger(day) || day < 1 || day > 31) {
    return 'Nome ou dia inválido. Dia deve ser entre 1 e 31.';
  }

  const supabase = createBearerClient(accessToken);
  const { error } = await supabase
    .from('cards')
    .insert({ user_id: userId, name, closing_day: day });
  if (error) {
    if (error.code === '23505') return `Já existe um cartão ativo chamado "${name}".`;
    console.error('[telegram/meus_cartoes] erro:', error);
    return 'Erro ao cadastrar o cartão. Tente novamente.';
  }
  return `✅ Cartão *${name}* cadastrado (fechamento dia ${day}).`;
}

export const MEUS_CARTOES_MARKER = MARKER;
