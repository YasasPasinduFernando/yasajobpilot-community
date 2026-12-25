import { describe, it, expect } from 'vitest';
import { convertUtcToColombo } from '../src/lib/reports';

describe('Timezone Scheduler Conversion (UTC to Asia/Colombo)', () => {
  it('correctly maps 01:30 UTC to 07:00 Asia/Colombo on the same calendar day', () => {
    // 01:30 UTC on 28 Oct 2026
    const utcDate = new Date('2026-10-28T01:30:00Z');
    const { colomboDate, colomboTime } = convertUtcToColombo(utcDate);

    expect(colomboDate).toBe('2026-10-28');
    expect(colomboTime).toBe('07:00 Asia/Colombo');
  });

  it('correctly handles day boundary transitions (23:00 UTC = 04:30 next day Colombo)', () => {
    // 23:00 UTC on 28 Oct 2026 -> 04:30 on 29 Oct 2026 Colombo
    const utcLate = new Date('2026-10-28T23:00:00Z');
    const { colomboDate, colomboTime } = convertUtcToColombo(utcLate);

    expect(colomboDate).toBe('2026-10-29');
    expect(colomboTime).toBe('04:30 Asia/Colombo');
  });
});
