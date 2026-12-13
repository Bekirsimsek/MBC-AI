import { describe, expect, it } from 'vitest';
import fixture from '../../fixtures/street.analysis.json' with { type: 'json' };
import lot from '../../fixtures/lot.analysis.json' with { type: 'json' };
import { AiAdviceSchema, AnalysisSchema, adviceFactLines, adviceFacts, aiAdviceJsonSchema, hasDigits, ruleAdvice } from '../index.js';

const street = AnalysisSchema.parse(fixture);

describe('street advice facts', () => {
  it('combines place, street use, the regulation check and the photo findings', () => {
    const facts = adviceFacts(street, { place_label: 'Kale Sokak, Merkez', street_use_evidence: 'Tıkladığınız yerde konut var.' })!;
    expect(facts.street_use_label).toBe('Konut bölgesi');
    expect(facts.street_use_verified).toBe(true);
    expect(facts.photo.obstacles).toEqual([{ description: 'Örnek veri: aydınlatma direği.', blocks: false }]);
    const lines = adviceFactLines(facts);
    expect(lines[0]).toBe('Yer: Kale Sokak, Merkez.');
    expect(lines.join(' ')).toContain('en az 2,25 m');
  });

  it('leaves out obstacles the user removed and returns null for a vacant lot', () => {
    const photo = street.photo!;
    if (photo.status !== 'ok') throw new Error('fixture photo');
    const corrected = { ...street, photo: { ...photo, user_corrections: { ...photo.user_corrections, obstacles_removed: ['Örnek veri: aydınlatma direği.'] } } };
    expect(adviceFacts(corrected)!.photo.obstacles).toEqual([]);
    expect(adviceFacts(AnalysisSchema.parse(lot))).toBeNull();
  });
});

describe('rule-based advice', () => {
  it('gives a plain comment and recommendations that fit the AI schema', () => {
    const advice = ruleAdvice(adviceFacts(street, { place_label: 'Kale Sokak' })!);
    expect(AiAdviceSchema.safeParse(advice).success).toBe(true);
    expect(advice.comment).toMatch(/^Kale Sokak için bölge "Konut bölgesi" olarak alındı\./);
    expect(advice.recommendations.length).toBeGreaterThan(1);
  });

  it('never recommends plants for a sidewalk that cannot be planted', () => {
    const narrow = { ...street, measurements: street.measurements.map((m) => m.key === 'sidewalk_width_min' ? { ...m, value: 1.2 } : m) };
    const advice = ruleAdvice(adviceFacts(narrow)!);
    expect(advice.recommendations.map((r) => r.text).join(' ')).toContain('bitki dikilmemeli');
    expect(advice.recommendations.map((r) => r.text).join(' ')).not.toContain('türler');
  });
});

describe('AI advice schema', () => {
  it('has text fields only and digits are detected', () => {
    expect(JSON.stringify(aiAdviceJsonSchema())).not.toMatch(/"(number|integer)"/);
    expect(hasDigits('Kaldırım 2 m olmalı')).toBe(true);
    expect(hasDigits('Kaldırım yönetmeliğin istediği genişlikte olmalı')).toBe(false);
  });
});

describe('width sources in the advice', () => {
  it('names where each width came from, and flags a disagreement', () => {
    const withSources = { ...street, measurements: street.measurements.map((m) => m.key === 'sidewalk_width_min'
      ? { ...m, method: 'ai_observation' as const, conflict_with: [] } : m), };
    const facts = adviceFacts(withSources)!;
    expect(facts.width_sources.sidewalk).toBe('fotoğraftan yapay zekâ tahmini, düşük güven');
    expect(ruleAdvice(facts).comment).toContain('Genişliklerin kaynağı: kaldırım için fotoğraftan yapay zekâ tahmini, düşük güven.');
    const typed = { ...street, measurements: street.measurements.map((m) => m.key === 'sidewalk_width_min' ? { ...m, method: 'field' as const, conflict_with: ['map' as const] } : m) };
    expect(adviceFacts(typed)!.width_sources.sidewalk).toBe('kullanıcının yazdığı değer; diğer kaynak farklı bir değer gösteriyor');
    expect(adviceFactLines(adviceFacts(typed)!).join(' ')).toContain('Yol genişliğinin kaynağı: bilinmiyor.');
  });
});
