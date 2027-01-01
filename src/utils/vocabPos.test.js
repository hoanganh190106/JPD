import { describe, it, expect } from 'vitest';
import n5Vocab from '../data/vocabulary_b1_11.json';
import n4Vocab from '../data/n4/vocabulary.json';
import n3Vocab from '../data/n3/vocabulary.json';
import { POS_SCOPES, isPosScope, getPosScopeMeta, inferWordPos } from './vocabPos';

describe('vocabPos', () => {
  it('exposes the 3 POS scopes in exact order: Danh từ, Tính từ, Động từ', () => {
    expect(POS_SCOPES.map((s) => s.key)).toEqual(['noun', 'adj', 'verb']);
    expect(POS_SCOPES.map((s) => s.label)).toEqual(['Danh từ', 'Tính từ', 'Động từ']);
    expect(isPosScope('noun')).toBe(true);
    expect(isPosScope('adj')).toBe(true);
    expect(isPosScope('verb')).toBe(true);
    expect(isPosScope('10')).toBe(false);
    expect(getPosScopeMeta('verb')?.fullLabel).toBe('Tổng hợp Động từ');
  });

  it('infers POS for custom words without pre-tagged pos field', () => {
    expect(inferWordPos({ word_jp: '食べます［食べる］' })).toBe('verb');
    expect(inferWordPos({ word_jp: '勉強する' })).toBe('verb');
    expect(inferWordPos({ word_jp: '静か（な）' })).toBe('adj');
    expect(inferWordPos({ word_jp: '新しい' })).toBe('adj');
    expect(inferWordPos({ word_jp: '図書館' })).toBe('noun');
  });

  it('verifies every entry in N5, N4, and N3 has a valid pre-tagged pos and non-empty groups', () => {
    const valid = new Set(['noun', 'adj', 'verb', 'other']);
    for (const list of [n5Vocab, n4Vocab, n3Vocab]) {
      const counts = { noun: 0, adj: 0, verb: 0, other: 0 };
      for (const w of list) {
        expect(valid.has(w.pos)).toBe(true);
        counts[w.pos]++;
      }
      expect(counts.noun).toBeGreaterThan(100);
      expect(counts.adj).toBeGreaterThan(40);
      expect(counts.verb).toBeGreaterThan(100);
    }
  });
});
