import { describe, expect, it } from 'vitest';
import { compararLineas, lineasNuevas } from '../src/compare';

describe('comparar líneas', () => {
  it('textos iguales: todo igual', () => {
    expect(compararLineas('a\nb', 'a\nb').every((p) => p.tipo === 'igual')).toBe(true);
  });
  it('una línea cambiada sale y entra en su sitio', () => {
    expect(compararLineas('frase\n📍 Salamanca\n#salamanca', 'frase\n📍 Ávila\n#salamanca')).toEqual([
      { tipo: 'igual', linea: 'frase' },
      { tipo: 'sale', linea: '📍 Salamanca' },
      { tipo: 'entra', linea: '📍 Ávila' },
      { tipo: 'igual', linea: '#salamanca' },
    ]);
  });
  it('líneas añadidas al final', () => {
    expect(compararLineas('a', 'a\nb').map((p) => p.tipo)).toEqual(['igual', 'entra']);
  });
  it('texto vacío', () => {
    expect(compararLineas('', 'a').map((p) => p.tipo)).toEqual(['sale', 'entra']);
  });
});

describe('líneas nuevas', () => {
  it('da los índices del texto nuevo', () => {
    expect([...lineasNuevas('frase\n\n📍 Salamanca\n\n#a', 'frase\n\n📍 Ávila\n\n#b')]).toEqual([2, 4]);
  });
  it('nada nuevo si no cambia', () => {
    expect(lineasNuevas('a\nb', 'a\nb').size).toBe(0);
  });
});
