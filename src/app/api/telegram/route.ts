import { answerCallbackQuery, sendMessage } from '@/lib/telegram/send';
import { resolveSession } from '@/lib/telegram/session';
import { handleStart } from '@/lib/telegram/handlers/start';
import { handleDashboard } from '@/lib/telegram/handlers/dashboard';
import {
  handleCategoryCallback,
  handleRegistrarReply,
  showCategories,
} from '@/lib/telegram/handlers/registrar';
import {
  handleGastosPorClasseCallback,
  showGastosPorClasseCategories,
} from '@/lib/telegram/handlers/gastos_por_classe';
import {
  handleAddCardCallback,
  handleAddCardReply,
  MEUS_CARTOES_MARKER,
  showCards,
} from '@/lib/telegram/handlers/meus_cartoes';
import {
  handleInstallmentCardCallback,
  handleInstallmentClassCallback,
  handleInstallmentReply,
  handleNewInstallmentCallback,
  PAR_CARD_PREFIX,
  PAR_CLASS_PREFIX,
  PAR_NEW_BUTTON,
  showInstallments,
} from '@/lib/telegram/handlers/parcelamentos';

interface TelegramMessage {
  chat: { id: number };
  text?: string;
  reply_to_message?: { text?: string };
}

interface TelegramUpdate {
  message?: TelegramMessage;
  callback_query?: {
    id: string;
    from: { id: number };
    message?: TelegramMessage;
    data?: string;
  };
}

const HELP = [
  'Comandos disponíveis:',
  '/dashboard — resumo do mês atual',
  '/registrar — nova transação',
  '/gastos_por_classe — histograma dos últimos 6 meses por categoria',
  '/meus_cartoes — ver e cadastrar cartões',
  '/parcelamentos — ver parcelamentos ativos e criar um novo',
].join('\n');

const SESSION_EXPIRED =
  'Sessão não encontrada ou expirada.\nAcesse o FinanceBoard em *Configurações > Conectar Telegram* para reconectar.';

export async function POST(req: Request): Promise<Response> {
  const secret = req.headers.get('x-telegram-bot-api-secret-token');
  if (secret !== process.env.TELEGRAM_WEBHOOK_SECRET) {
    return new Response(null, { status: 401 });
  }

  let update: TelegramUpdate;
  try {
    update = await req.json();
  } catch {
    return new Response(null, { status: 200 });
  }

  try {
    // ── Clique em botão inline ──────────────────────────────────────────────
    if (update.callback_query) {
      const { id: callbackId, from, message, data } = update.callback_query;
      const chatId = message?.chat?.id ?? from.id;

      const session = await resolveSession(chatId);
      if (!session) {
        await answerCallbackQuery(callbackId);
        await sendMessage(chatId, SESSION_EXPIRED);
        return new Response(null, { status: 200 });
      }

      const callbackData = data ?? '';
      const previousText = message?.text ?? '';

      if (callbackData === 'noop') {
        await answerCallbackQuery(callbackId);
      } else if (callbackData.startsWith('exp:')) {
        await handleGastosPorClasseCallback(chatId, callbackId, callbackData, session.accessToken);
      } else if (callbackData === MEUS_CARTOES_MARKER) {
        await handleAddCardCallback(chatId, callbackId);
      } else if (callbackData === PAR_NEW_BUTTON) {
        await handleNewInstallmentCallback(chatId, callbackId, session.accessToken);
      } else if (callbackData.startsWith(PAR_CLASS_PREFIX)) {
        await handleInstallmentClassCallback(chatId, callbackId, callbackData, session.accessToken);
      } else if (callbackData.startsWith(PAR_CARD_PREFIX)) {
        await handleInstallmentCardCallback(chatId, callbackId, callbackData, previousText);
      } else {
        await handleCategoryCallback(chatId, callbackId, callbackData, session.accessToken);
      }
      return new Response(null, { status: 200 });
    }

    // ── Mensagem de texto ───────────────────────────────────────────────────
    const { message } = update;
    if (!message?.text || !message?.chat?.id) return new Response(null, { status: 200 });

    const chatId = message.chat.id;
    const text = message.text.trim();

    if (text.startsWith('/start')) {
      await sendMessage(chatId, await handleStart(chatId, text));
      return new Response(null, { status: 200 });
    }

    const session = await resolveSession(chatId);
    if (!session) {
      await sendMessage(chatId, SESSION_EXPIRED);
      return new Response(null, { status: 200 });
    }

    const replyTo = message.reply_to_message?.text ?? '';

    // Força-respostas: parcelamento → cartão → registrar (nessa ordem para evitar overlap)
    if (/\bpar:[a-f0-9-]{36}:[a-f0-9-]{36}\b/.test(replyTo)) {
      const reply = await handleInstallmentReply(text, replyTo, session.accessToken, session.userId);
      await sendMessage(chatId, reply);
      return new Response(null, { status: 200 });
    }
    if (replyTo.includes(MEUS_CARTOES_MARKER)) {
      const reply = await handleAddCardReply(text, session.accessToken, session.userId);
      await sendMessage(chatId, reply);
      return new Response(null, { status: 200 });
    }
    if (/\bref:[a-f0-9-]{36}\b/.test(replyTo)) {
      const reply = await handleRegistrarReply(text, replyTo, session.accessToken, session.userId);
      await sendMessage(chatId, reply);
      return new Response(null, { status: 200 });
    }

    let reply: string;
    if (text.startsWith('/dashboard')) {
      reply = await handleDashboard(session.accessToken);
    } else if (text.startsWith('/registrar')) {
      await showCategories(chatId, session.accessToken);
      return new Response(null, { status: 200 });
    } else if (text.startsWith('/gastos_por_classe')) {
      await showGastosPorClasseCategories(chatId, session.accessToken);
      return new Response(null, { status: 200 });
    } else if (text.startsWith('/meus_cartoes') || text.startsWith('/meus-cartoes')) {
      await showCards(chatId, session.accessToken);
      return new Response(null, { status: 200 });
    } else if (text.startsWith('/parcelamentos')) {
      await showInstallments(chatId, session.accessToken);
      return new Response(null, { status: 200 });
    } else {
      reply = HELP;
    }

    await sendMessage(chatId, reply);
  } catch (e) {
    console.error('[telegram/webhook] erro:', e);
    const chatId = update.message?.chat?.id ?? update.callback_query?.message?.chat?.id;
    if (chatId) {
      await sendMessage(chatId, 'Ocorreu um erro inesperado. Tente novamente.').catch(() => undefined);
    }
  }

  return new Response(null, { status: 200 });
}
