import { describe, expect, it } from 'vitest';
import { evaluateExpression, parseInput, parseValue } from './parse';

// ─── parseValue ────────────────────────────────────────────────────────────────

describe('parseValue', () => {
  describe('inteiros', () => {
    it('número inteiro simples', () => expect(parseValue('100')).toBe(100));
    it('número grande sem separador', () => expect(parseValue('1000')).toBe(1000));
  });

  describe('formato brasileiro (vírgula decimal)', () => {
    it('1 casa decimal', () => expect(parseValue('48,5')).toBe(48.5));
    it('2 casas decimais', () => expect(parseValue('48,50')).toBe(48.5));
    it('valor redondo com vírgula', () => expect(parseValue('100,00')).toBe(100));
  });

  describe('formato internacional (ponto decimal)', () => {
    it('1 casa decimal', () => expect(parseValue('48.5')).toBe(48.5));
    it('2 casas decimais', () => expect(parseValue('48.50')).toBe(48.5));
  });

  describe('formato brasileiro completo (ponto milhar + vírgula decimal)', () => {
    it('1.000,00', () => expect(parseValue('1.000,00')).toBe(1000));
    it('1.500,50', () => expect(parseValue('1.500,50')).toBe(1500.5));
    it('10.000,00', () => expect(parseValue('10.000,00')).toBe(10000));
  });

  describe('prefixo R$', () => {
    it('R$48', () => expect(parseValue('R$48')).toBe(48));
    it('R$48,50', () => expect(parseValue('R$48,50')).toBe(48.5));
    it('R$1.000,00', () => expect(parseValue('R$1.000,00')).toBe(1000));
    it('r$48 (minúsculo)', () => expect(parseValue('r$48')).toBe(48));
  });

  describe('arredondamento', () => {
    it('arredonda para 2 casas decimais', () => expect(parseValue('48,999')).toBe(49));
  });

  describe('inválidos', () => {
    it('string vazia', () => expect(parseValue('')).toBeNull());
    it('texto sem número', () => expect(parseValue('abc')).toBeNull());
    it('zero', () => expect(parseValue('0')).toBeNull());
    it('negativo', () => expect(parseValue('-10')).toBeNull());
    it('só R$', () => expect(parseValue('R$')).toBeNull());
  });
});

// ─── evaluateExpression ───────────────────────────────────────────────────────

describe('evaluateExpression', () => {
  describe('operações básicas', () => {
    it('soma', () => expect(evaluateExpression('12+5')).toBe(17));
    it('subtração', () => expect(evaluateExpression('12-5')).toBe(7));
    it('multiplicação', () => expect(evaluateExpression('12*5')).toBe(60));
    it('divisão', () => expect(evaluateExpression('12/4')).toBe(3));
  });

  describe('operador x/X como multiplicação', () => {
    it('x minúsculo', () => expect(evaluateExpression('12x5')).toBe(60));
    it('X maiúsculo', () => expect(evaluateExpression('12X5')).toBe(60));
    it('misto com outros operadores', () => expect(evaluateExpression('2x3+4')).toBe(10));
  });

  describe('precedência (×÷ antes de +−)', () => {
    it('soma com multiplicação', () => expect(evaluateExpression('2+3*4')).toBe(14));
    it('subtração com multiplicação', () => expect(evaluateExpression('10-2*3')).toBe(4));
    it('divisão com soma', () => expect(evaluateExpression('20/4+1')).toBe(6));
    it('exemplo do usuário', () => expect(evaluateExpression('12+5.3+92/2')).toBe(63.3));
  });

  describe('associatividade à esquerda', () => {
    it('divisões em cadeia', () => expect(evaluateExpression('12/3/2')).toBe(2));
    it('subtrações em cadeia', () => expect(evaluateExpression('10-3-2')).toBe(5));
  });

  describe('decimais', () => {
    it('ponto decimal', () => expect(evaluateExpression('1.5+0.5')).toBe(2));
    it('vírgula decimal', () => expect(evaluateExpression('1,5+0,5')).toBe(2));
    it('float precisa arredondar', () => expect(evaluateExpression('0.1+0.2')).toBe(0.3));
  });

  describe('inválidos', () => {
    it('expressão vazia', () => expect(evaluateExpression('')).toBeNull());
    it('operador no final', () => expect(evaluateExpression('12+')).toBeNull());
    it('operador no início', () => expect(evaluateExpression('+12')).toBeNull());
    it('operador duplicado', () => expect(evaluateExpression('12++5')).toBeNull());
    it('divisão por zero', () => expect(evaluateExpression('10/0')).toBeNull());
    it('número inválido', () => expect(evaluateExpression('12.5.3+1')).toBeNull());
  });
});

// ─── parseInput ────────────────────────────────────────────────────────────────

describe('parseInput', () => {
  describe('valor no final (padrão)', () => {
    it('descrição + valor', () => {
      expect(parseInput('Mercado 48,50')).toEqual({ value: 48.5, description: 'Mercado' });
    });
    it('descrição com espaços + valor', () => {
      expect(parseInput('Comprinha legal 48,50')).toEqual({
        value: 48.5,
        description: 'Comprinha legal',
      });
    });
  });

  describe('valor no início', () => {
    it('valor + descrição', () => {
      expect(parseInput('48,50 Mercado')).toEqual({ value: 48.5, description: 'Mercado' });
    });
    it('valor + descrição com espaços', () => {
      expect(parseInput('100 Almoço executivo')).toEqual({
        value: 100,
        description: 'Almoço executivo',
      });
    });
  });

  describe('valor no meio', () => {
    it('antes + valor + depois', () => {
      expect(parseInput('Jantar 80,00 restaurante')).toEqual({
        value: 80,
        description: 'Jantar restaurante',
      });
    });
  });

  describe('formatos de valor variados', () => {
    it('inteiro', () => {
      expect(parseInput('Uber 30')).toEqual({ value: 30, description: 'Uber' });
    });
    it('ponto decimal', () => {
      expect(parseInput('Netflix 45.90')).toEqual({ value: 45.9, description: 'Netflix' });
    });
    it('R$ junto', () => {
      expect(parseInput('Farmácia R$23,50')).toEqual({ value: 23.5, description: 'Farmácia' });
    });
    it('formato completo R$1.000,00', () => {
      expect(parseInput('Viagem R$1.000,00')).toEqual({ value: 1000, description: 'Viagem' });
    });
  });

  describe('descrição ausente', () => {
    it('só valor retorna "Sem descrição"', () => {
      expect(parseInput('48,50')).toEqual({ value: 48.5, description: 'Sem descrição' });
    });
  });

  describe('expressões aritméticas', () => {
    it('soma simples', () => {
      expect(parseInput('12+5')).toEqual({ value: 17, description: 'Sem descrição' });
    });
    it('soma com descrição antes', () => {
      expect(parseInput('Mercado 12+5')).toEqual({ value: 17, description: 'Mercado' });
    });
    it('soma com descrição depois', () => {
      expect(parseInput('12+5 Mercado')).toEqual({ value: 17, description: 'Mercado' });
    });
    it('espaços em volta dos operadores', () => {
      expect(parseInput('Mercado 12 + 5')).toEqual({ value: 17, description: 'Mercado' });
    });
    it('espaços parciais (do exemplo do usuário)', () => {
      expect(parseInput('meu gasto 12+5.3+ 92/2')).toEqual({
        value: 63.3,
        description: 'meu gasto',
      });
    });
    it('multiplicação com x', () => {
      expect(parseInput('Café 12x3')).toEqual({ value: 36, description: 'Café' });
    });
    it('multiplicação com *', () => {
      expect(parseInput('Café 12*3')).toEqual({ value: 36, description: 'Café' });
    });
    it('divisão com descrição no meio', () => {
      expect(parseInput('Pizza 50/2 rachada')).toEqual({ value: 25, description: 'Pizza rachada' });
    });
    it('precedência preservada', () => {
      expect(parseInput('Combo 2+3*4')).toEqual({ value: 14, description: 'Combo' });
    });
    it('R$ + expressão', () => {
      expect(parseInput('R$12+5')).toEqual({ value: 17, description: 'Sem descrição' });
    });
    it('R$ com espaço + expressão + descrição', () => {
      expect(parseInput('R$ 12 + 5 Mercado')).toEqual({ value: 17, description: 'Mercado' });
    });
    it('vírgula decimal na expressão', () => {
      expect(parseInput('Combo 1,5+0,5')).toEqual({ value: 2, description: 'Combo' });
    });
  });

  describe('inválidos', () => {
    it('string vazia', () => expect(parseInput('')).toBeNull());
    it('sem nenhum token numérico', () => expect(parseInput('Mercado alimentação')).toBeNull());
    it('valor zero', () => expect(parseInput('Mercado 0')).toBeNull());
    it('valor negativo (unário)', () => expect(parseInput('Mercado -10')).toBeNull());
    it('expressão resultando em zero', () => expect(parseInput('Mercado 5-5')).toBeNull());
    it('expressão resultando negativo', () => expect(parseInput('Mercado 5-10')).toBeNull());
    it('divisão por zero', () => expect(parseInput('Mercado 10/0')).toBeNull());
  });
});
