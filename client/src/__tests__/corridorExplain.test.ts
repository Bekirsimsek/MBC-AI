import { describe, expect, it } from 'vitest';
import type { Measurement } from '@urban2053/shared';
import { stripZeroExplanation } from '../corridorExplain';

const m = (key: Measurement['key'], value: number | null): Measurement => ({ key, value, unit: 'm', method: 'field', source: 't', uncertainty: null, conflict_with: [] });
const params = { pedestrian_clear_m: 1.8, buffer_m: 0.2 };

describe('why no green strip fits', () => {
  it('explains a 0,2 m sidewalk against the 1,8 m walkway and 0,2 m margin, and what to do', () => {
    const lines = stripZeroExplanation([m('sidewalk_width_min', 0.2), m('candidate_strip_width', 0)], params)!;
    expect(lines[0]).toContain('0,2 m');
    expect(lines[0]).toContain('toplam 2 m');
    expect(lines[1]).toContain('1,8 m dar');
    expect(lines[2]).toContain('Tercihler');
  });
  it('says nothing when a strip fits or the width is unknown', () => {
    expect(stripZeroExplanation([m('sidewalk_width_min', 3), m('candidate_strip_width', 1)], params)).toBeNull();
    expect(stripZeroExplanation([m('candidate_strip_width', 0)], params)).toBeNull();
  });
});
