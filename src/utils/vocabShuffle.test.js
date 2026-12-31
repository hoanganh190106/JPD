import { describe, it, expect } from 'vitest';
import { buildBoundaryShuffleOrder } from './vocabShuffle';

function makeDeck(count) {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    word_jp: `word_${i + 1}`,
  }));
}

describe('buildBoundaryShuffleOrder', () => {
  it('keeps marked cards locked in front and shuffles only unmarked cards when mid-deck (50/70)', () => {
    const deck = makeDeck(70);
    const status = {};
    // Cards 1..49 already marked (mastered / review / unsure), card 50..70 unmarked
    for (let id = 1; id <= 49; id++) {
      status[id] = id % 3 === 0 ? 'review' : id % 5 === 0 ? 'unsure' : 'mastered';
    }

    const res = buildBoundaryShuffleOrder(deck, status, 49);

    expect(res.scope).toBe('unmarked');
    expect(res.lockedCount).toBe(49);
    expect(res.shuffledCount).toBe(21);
    expect(res.nextIndex).toBe(49);
    expect(res.changed).toBe(true);
    expect(res.orderIds).toHaveLength(70);

    // Marked cards 1..49 stay untouched in exact order at indices 0..48
    const prefix = res.orderIds.slice(0, 49);
    expect(prefix).toEqual(Array.from({ length: 49 }, (_, i) => i + 1));

    // Unmarked cards 50..70 stay strictly inside indices 49..69 (never cross boundary)
    const suffix = res.orderIds.slice(49);
    expect([...suffix].sort((a, b) => a - b)).toEqual(
      Array.from({ length: 21 }, (_, i) => i + 50)
    );
    expect(suffix).not.toEqual(Array.from({ length: 21 }, (_, i) => i + 50));
  });

  it('re-shuffling after marking more cards only shuffles the remaining unmarked subset', () => {
    const deck = makeDeck(70);
    const status = {};
    for (let id = 1; id <= 49; id++) status[id] = 'mastered';

    const first = buildBoundaryShuffleOrder(deck, status, 49);
    const byId = new Map(deck.map((w) => [w.id, w]));
    const afterFirstDeck = first.orderIds.map((id) => byId.get(id));

    // User studies 5 more cards from the shuffled unmarked region (indices 49..53)
    for (let i = 49; i < 54; i++) {
      status[afterFirstDeck[i].id] = 'mastered';
    }

    const second = buildBoundaryShuffleOrder(afterFirstDeck, status, 54);
    expect(second.scope).toBe('unmarked');
    expect(second.lockedCount).toBe(54);
    expect(second.shuffledCount).toBe(16);
    expect(second.nextIndex).toBe(54);

    // First 54 cards stay in their exact prior order
    expect(second.orderIds.slice(0, 54)).toEqual(first.orderIds.slice(0, 54));

    // Remaining 16 unmarked cards stay strictly in 54..69
    const prevRemaining = first.orderIds.slice(54);
    const nextRemaining = second.orderIds.slice(54);
    expect([...nextRemaining].sort((a, b) => a - b)).toEqual(
      [...prevRemaining].sort((a, b) => a - b)
    );
    expect(nextRemaining).not.toEqual(prevRemaining);
  });

  it('handles non-contiguous marks so unmarked cards never cross into the marked boundary', () => {
    const deck = makeDeck(10);
    const status = { 1: 'mastered', 2: 'review', 5: 'unsure', 8: 'mastered' };

    const res = buildBoundaryShuffleOrder(deck, status, 3);

    expect(res.scope).toBe('unmarked');
    expect(res.lockedCount).toBe(4);
    expect(res.shuffledCount).toBe(6);
    expect(res.nextIndex).toBe(4);
    expect(res.orderIds.slice(0, 4)).toEqual([1, 2, 5, 8]);
    expect([...res.orderIds.slice(4)].sort((a, b) => a - b)).toEqual([3, 4, 6, 7, 9, 10]);
  });

  it('handles single remaining unmarked card gracefully without changing order', () => {
    const deck = makeDeck(5);
    const status = { 1: 'mastered', 2: 'mastered', 3: 'mastered', 4: 'review' };

    const res = buildBoundaryShuffleOrder(deck, status, 4);
    expect(res.scope).toBe('unmarked');
    expect(res.lockedCount).toBe(4);
    expect(res.shuffledCount).toBe(1);
    expect(res.nextIndex).toBe(4);
    expect(res.changed).toBe(false);
    expect(res.orderIds).toEqual([1, 2, 3, 4, 5]);
  });

  it('shuffles the entire deck when no cards have been marked yet', () => {
    const deck = makeDeck(20);
    const res = buildBoundaryShuffleOrder(deck, {}, 0);

    expect(res.scope).toBe('all');
    expect(res.lockedCount).toBe(0);
    expect(res.shuffledCount).toBe(20);
    expect(res.nextIndex).toBe(0);
    expect(res.changed).toBe(true);
    expect([...res.orderIds].sort((a, b) => a - b)).toEqual(deck.map((w) => w.id));
    expect(res.orderIds).not.toEqual(deck.map((w) => w.id));
  });

  it('when all cards are already marked (review tab) and mid-deck, only shuffles remaining cards from currentIndex', () => {
    const deck = makeDeck(20);
    const status = {};
    for (let id = 1; id <= 20; id++) status[id] = 'review';

    const res = buildBoundaryShuffleOrder(deck, status, 12);

    expect(res.scope).toBe('remaining');
    expect(res.lockedCount).toBe(12);
    expect(res.shuffledCount).toBe(8);
    expect(res.nextIndex).toBe(12);
    expect(res.orderIds.slice(0, 12)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    expect([...res.orderIds.slice(12)].sort((a, b) => a - b)).toEqual(
      Array.from({ length: 8 }, (_, i) => i + 13)
    );
  });
});
