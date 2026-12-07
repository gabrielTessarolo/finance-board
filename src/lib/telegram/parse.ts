/** Converte string de valor monetário para número (suporta formatos BR e EN). */
export function parseValue(raw: string): number | null {
  let s = raw.replace(/^R?\$?/i, '').trim();
  if (s.includes('.') && s.includes(',')) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else {
    s = s.replace(',', '.');
  }
  const v = parseFloat(s);
  return isNaN(v) || v <= 0 ? null : Math.round(v * 100) / 100;
}

/** Converte um número dentro de uma expressão (aceita zero; sem arredondamento intermediário). */
function parseExprNumber(raw: string): number | null {
  let s = raw.trim();
  if (s.includes('.') && s.includes(',')) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else {
    s = s.replace(',', '.');
  }
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const v = parseFloat(s);
  return isNaN(v) || !isFinite(v) ? null : v;
}

const OPS = new Set(['+', '-', '*', '/']);

/**
 * Avalia expressão aritmética simples. Suporta `+`, `-`, `*`, `/` e `x`/`X` (= `*`),
 * com precedência padrão (×÷ antes de +−) e associatividade à esquerda. Retorna
 * `null` se a expressão for inválida ou envolver divisão por zero.
 */
export function evaluateExpression(expr: string): number | null {
  const tokens: (number | string)[] = [];
  let buf = '';
  for (const ch of expr) {
    const op = ch === 'x' || ch === 'X' ? '*' : ch;
    if (OPS.has(op)) {
      if (!buf) return null; // operador sem operando à esquerda
      const n = parseExprNumber(buf);
      if (n === null) return null;
      tokens.push(n, op);
      buf = '';
    } else {
      buf += ch;
    }
  }
  if (!buf) return null; // expressão terminando em operador
  const last = parseExprNumber(buf);
  if (last === null) return null;
  tokens.push(last);

  // Passo 1: × e ÷ (left-to-right)
  const stage: (number | string)[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === '*' || t === '/') {
      const a = stage.pop();
      const b = tokens[i + 1];
      if (typeof a !== 'number' || typeof b !== 'number') return null;
      if (t === '/' && b === 0) return null;
      stage.push(t === '*' ? a * b : a / b);
      i += 1;
    } else {
      stage.push(t);
    }
  }

  // Passo 2: + e − (left-to-right)
  if (stage.length === 0 || typeof stage[0] !== 'number') return null;
  let acc = stage[0];
  for (let j = 1; j < stage.length; j += 2) {
    const op = stage[j];
    const n = stage[j + 1];
    if (typeof n !== 'number') return null;
    if (op === '+') acc += n;
    else if (op === '-') acc -= n;
    else return null;
  }

  return Math.round(acc * 100) / 100;
}

/**
 * Encontra o valor numa string livre (aceitando expressões aritméticas) e separa
 * a descrição. Operadores: `+`, `-`, `*`, `x`/`X`, `/`. Espaços em volta dos
 * operadores são tolerados. Rejeita valores finais ≤ 0 e "-" unário prefixo.
 */
export function parseInput(text: string): { value: number; description: string } | null {
  if (!text.trim()) return null;

  const normalized = text
    // Remove "R$"/"r$" quando prefixo numérico (opcionalmente seguido de espaço)
    .replace(/[Rr]\$\s*(?=\d)/g, '')
    // Aperta espaços em volta de operadores só quando cercados por dígitos/operadores
    .replace(/(?<=\d|[+\-*/xX])\s+(?=[+\-*/xX\d])/g, '');

  // Rejeita "-" unário (ex.: "Mercado -10")
  if (/(^|[^\d.,])-\d/.test(normalized)) return null;

  // Prefere expressão com operador; cai pra número solo.
  const EXPR_WITH_OP = /\d[\d.,]*(?:[+\-*/xX]\d[\d.,]*)+/;
  const NUM_ONLY = /\d[\d.,]*/;
  const match = EXPR_WITH_OP.exec(normalized) ?? NUM_ONLY.exec(normalized);
  if (!match) return null;

  const expr = match[0];
  const hasOp = /[+\-*/xX]/.test(expr);
  const value = hasOp ? evaluateExpression(expr) : parseValue(expr);
  if (value === null || value <= 0) return null;

  const before = normalized.slice(0, match.index);
  const after = normalized.slice(match.index + expr.length);
  const description = `${before} ${after}`.replace(/\s+/g, ' ').trim() || 'Sem descrição';

  return { value, description };
}
