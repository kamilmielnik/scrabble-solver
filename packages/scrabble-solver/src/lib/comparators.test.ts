/* eslint-disable @typescript-eslint/no-unsafe-argument */
/* eslint-disable @typescript-eslint/no-unsafe-call */

import { createComparator } from './createComparator';
import { createStringComparator } from './createStringComparator';
import { numberComparator } from './numberComparator';
import { reverseComparator } from './reverseComparator';

describe('numberComparator', () => {
  it('sorts ascending', () => {
    expect([3, 1, 2].sort(numberComparator)).toEqual([1, 2, 3]);
  });
});

describe('reverseComparator', () => {
  it('inverts order and keeps ties', () => {
    const reversed = reverseComparator(numberComparator);

    expect([1, 3, 2].sort(reversed)).toEqual([3, 2, 1]);
    expect(Math.abs(reversed(1, 1))).toBe(0);
  });
});

describe('createStringComparator', () => {
  it('sorts by locale rules, not code points', () => {
    expect(['ą', 'b', 'a'].sort(createStringComparator('pl-PL'))).toEqual(['a', 'ą', 'b']);
  });
});

describe('createComparator', () => {
  const comparator = createComparator<unknown>('en-US');

  it('compares strings and numbers', () => {
    expect(comparator('a', 'b')).toBeLessThan(0);
    expect(comparator(2, 1)).toBeGreaterThan(0);
  });

  it('treats mixed or other types as equal', () => {
    expect(comparator('a', 1)).toBe(0);
    expect(comparator(null, null)).toBe(0);
  });
});
