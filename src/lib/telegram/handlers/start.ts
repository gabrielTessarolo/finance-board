import 'server-only';
import { createServiceClient } from '@/lib/supabase/clients';

const PROD_URL = 'https://finance-board-sandy.vercel.app';
const DEV_URL = 'https://finance-board-m6b8ipg7x-finance-board.vercel.app';

function appUrl(): string {
  return process.env.VERCEL_ENV === 'production' ? PROD_URL : DEV_URL;
}

function welcome(): string {
  return [
    '👋 *Olá, e bem-vindo(a) ao FinanceBoard!*',
    '',
    'Eu sou seu atalho pra manter as finanças em dia sem abrir o navegador. Por aqui dá pra:',
    '',
    '• Registrar despesas e receitas em segundos',
    '• Ver o resumo do mês e as retrospectivas por classe',
    '• Gerenciar cartões e parcelamentos',
    '',
    '*Antes de começar, conecte sua conta:*',
    `1. Abra o FinanceBoard: ${appUrl()}`,
    '2. Vá em *Configurações > Conectar Telegram*',
    '3. Copie o código gerado e envie aqui como `/start <código>`',
  ].join('\n');
}

function connected(): string {
  return [
    '✅ *Conta conectada!*',
    '',
    'Tudo pronto. Alguns comandos pra começar:',
    '',
    '/dashboard — visão geral do mês',
    '/registrar — nova transação',
    '/gastos\\_por\\_classe — retrospectiva dos últimos 6 meses',
    '/meus\\_cartoes — ver e cadastrar cartões',
    '/parcelamentos — ver parcelamentos ativos e criar um novo',
    '',
    `No app completo: ${appUrl()}`,
  ].join('\n');
}

export async function handleStart(chatId: number, text: string): Promise<string> {
  const token = text.replace(/^\/start\s*/i, '').trim();

  if (!token) return welcome();

  const db = createServiceClient();

  // Remove tokens expirados antes de validar
  await db.from('telegram_enrollment_tokens').delete().lt('expires_at', new Date().toISOString());

  const { data: enrollment } = await db
    .from('telegram_enrollment_tokens')
    .select('user_id, refresh_token, expires_at')
    .eq('token', token)
    .maybeSingle();

  if (!enrollment) {
    return [
      '❌ Código inválido ou expirado.',
      '',
      `Gere um novo em *Configurações > Conectar Telegram*: ${appUrl()}`,
    ].join('\n');
  }

  const { error } = await db.from('telegram_sessions').insert({
    telegram_chat_id: chatId,
    user_id: enrollment.user_id,
    refresh_token: enrollment.refresh_token,
  });

  await db.from('telegram_enrollment_tokens').delete().eq('token', token);

  if (error) {
    console.error('[telegram/start] erro ao criar sessão:', error);
    return 'Erro ao conectar. Tente novamente.';
  }

  return connected();
}
