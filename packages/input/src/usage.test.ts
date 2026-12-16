import { describe, expect, it } from 'vitest';

import { parseSubscriptionUserInfo } from './index.js';

describe('subscription usage metadata', () => {
  it('keeps byte counters exact and converts expiry to ISO time', () => {
    expect(
      parseSubscriptionUserInfo(
        'upload=9007199254740993; download=2; total=10000000000000000; expire=1893456000; reset-day=15',
      ),
    ).toEqual({
      uploadedBytes: 9007199254740993n,
      downloadedBytes: 2n,
      totalBytes: 10000000000000000n,
      expiresAt: '2030-01-01T00:00:00.000Z',
      resetDay: 15,
    });
  });

  it('ignores malformed and unknown values', () => {
    expect(
      parseSubscriptionUserInfo('upload=-1; total=nope; vendor=x'),
    ).toBeUndefined();
  });
});
