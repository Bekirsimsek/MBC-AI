import { describe, expect, it } from 'vitest';
import fixture from '../../fixtures/street.analysis.json' with { type: 'json' };
import { AnalysisSchema } from '../schemas.js';
import { adviceFacts, ruleAdvice, type AiAdvice } from '../advice.js';
import { checkAdvice, checkPhotoAnalysis, plantKeywords, sanitizePhotoAnalysis, unknownPlantMentions } from '../grounding.js';
import type { AiPhotoAnalysis } from '../aiSchema.js';

const photo: AiPhotoAnalysis = {
  area_type: { value: 'street', certainty: 'medium', evidence: 'İki yanda bina cepheleri ve kaldırım görünüyor.' },
  observations: [{ class: 'sidewalk', description: 'Sol tarafta dar kaldırım.', certainty: 'medium' }],
  obstacles: [{ type: 'direk', description: 'Kaldırımda elektrik direği.', blocks_pedestrians: 'yes' }],
  candidate_zones: [], reference_candidates: [],
  recommended_interventions: [{ intervention_id: 'accessible_walkway', rationale: 'Direk yürümeyi daraltıyor.', conditions: [] }],
  sustainability_issues: [{ issue: 'Geçirimsiz yüzey', evidence: 'Asfalt ve beton kaplama görünüyor.' }],
  unknowns: [], width_estimates: { sidewalk_m: 1.5, road_m: 9, basis: 'Kapı genişliğine göre.' },
};

describe('plant names', () => {
  it('reads the common name from a catalog label', () => {
    expect(plantKeywords('Anıtsal gölge ağacı, geniş alan (doğu çınarı)')).toContain('çınar');
    expect(plantKeywords('Orta boy sokak ağacı (ova akçaağacı)')).toContain('akçaağaç');
    expect(plantKeywords('Biber')).toEqual(['biber']);
  });
  it('finds plants outside the recommended list, with Turkish suffixes', () => {
    const recommended = ['Anıtsal gölge ağacı, geniş alan (doğu çınarı)', 'Orta boy sokak ağacı (ova akçaağacı)'];
    expect(unknownPlantMentions('Yol boyunca çınar ve akçaağaç dikilebilir.', recommended)).toEqual([]);
    expect(unknownPlantMentions('Çınarların arasına çam ağaçları ve palmiyeler dikin.', recommended)).toEqual(['çam', 'palmiye']);
    expect(unknownPlantMentions('Servis yolu ve çamur birikintisi düzeltilmeli; narin yüzey korunmalı.', recommended)).toEqual([]);
  });
});

describe('photo evidence checks', () => {
  it('accepts a grounded answer', () => {
    expect(checkPhotoAnalysis(photo).issues_tr).toEqual([]);
  });
  it('rejects numbers in free text, missing evidence and inconsistent widths', () => {
    const bad: AiPhotoAnalysis = { ...photo,
      observations: [...photo.observations, { class: 'tree', description: '3 ağaç var.', certainty: 'high' }],
      sustainability_issues: [{ issue: 'Isı adası', evidence: ' ' }],
      area_type: { value: 'unknown', certainty: 'high', evidence: '' },
      width_estimates: { sidewalk_m: 12, road_m: 8, basis: 'tahmin' },
      recommended_interventions: [...photo.recommended_interventions, ...photo.recommended_interventions] };
    expect(checkPhotoAnalysis(bad).issues_tr).toHaveLength(6);
    const clean = sanitizePhotoAnalysis(bad);
    expect(checkPhotoAnalysis(clean).issues_tr).toEqual([]);
    expect(clean.observations).toHaveLength(1);
    expect(clean.sustainability_issues).toEqual([]);
    expect(clean.area_type.certainty).toBe('low');
    expect(clean.width_estimates).toMatchObject({ sidewalk_m: null, road_m: null });
    expect(clean.recommended_interventions).toHaveLength(1);
    expect(clean.unknowns.join(' ')).toContain('çıkarıldı');
  });
});

describe('advice evidence checks', () => {
  const facts = adviceFacts(AnalysisSchema.parse(fixture))!;
  const ok: AiAdvice = { comment: 'Kaldırım yönetmeliğe göre değerlendirildi.', recommendations: [{ text: 'Engelsiz yürüme alanını koruyun.', basis: 'regulation' }] };
  it('accepts grounded advice and the rule-based advice', () => {
    expect(checkAdvice(ok, facts)).toEqual([]);
    // Rule text may carry engine numbers in the comment; its recommendation bases must still hold.
    expect(checkAdvice({ ...ruleAdvice(facts), comment: 'Yorum.' }, facts)).toEqual([]);
  });
  it('rejects plants not recommended here and bases that have no fact behind them', () => {
    const noPhoto = { ...facts, photo: { ...facts.photo, used: false }, place_label: null, street_use_evidence: null, width_sources: { sidewalk: null, road: null } };
    const issues = checkAdvice({ comment: 'Yorum.', recommendations: [
      { text: 'Okaliptüs dikin.', basis: 'plant_catalog' },
      { text: 'Fotoğraftaki direği kaldırın.', basis: 'photo' },
      { text: 'Kaldırımı genişletin.', basis: 'map' },
      { text: 'Bölgeyi dikkate alın.', basis: 'user_input' },
    ] }, noPhoto);
    expect(issues.join(' ')).toContain('okaliptüs');
    expect(issues.join(' ')).toContain('Fotoğraf incelenmediği');
    expect(issues.join(' ')).toContain('Harita ölçüsü yokken');
    expect(issues.join(' ')).toContain('Kullanıcı bilgisi yokken');
    expect(issues.join(' ')).toContain('adıyla anmalı');
  });
});
