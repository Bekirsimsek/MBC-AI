import { plainReasons } from './plain';
import { GOAL_TR, landUsePlants, recommendedScenario, type Analysis, type Measurement, type Scenario } from '@urban2053/shared';
import { displayValue, interventionLabel } from './format';
import { HOW_FOUND_TR } from '../measurementFormat';

export type Fact = { label: string; value: string; note: string };

/** Text only: every number comes from the server's analysis; null is written as "Bilinmiyor". */
function measurement(analysis: Analysis, key: Measurement['key']): Measurement | undefined {
  return analysis.measurements.find((item) => item.key === key);
}

function fact(analysis: Analysis, key: Measurement['key'], label: string): Fact | null {
  const item = measurement(analysis, key);
  if (!item) return null;
  return { label, value: displayValue(item.value, item.unit === 'm2' ? 'm²' : 'm'), note: item.value === null ? 'ölçülmedi' : HOW_FOUND_TR[item.method] };
}

export function firstValid(analysis: Analysis): Scenario | null {
  return analysis.scenarios.find((scenario) => scenario.valid) ?? null;
}

/** At most three headline numbers for the summary card. */
export function keyFacts(analysis: Analysis): Fact[] {
  const keys: [Measurement['key'], string][] = analysis.mode === 'polygon'
    ? [['site_area', 'Çizilen alan'], ['protected_area', 'Dokunulmayacak alan'], ['candidate_area', 'Kullanılabilir alan']]
    : [['corridor_length', 'Sokak uzunluğu'], ['sidewalk_width_min', 'En dar kaldırım'], ['candidate_strip_width', 'Yeşile ayrılabilecek şerit (en fazla)']];
  return keys
    .map(([key, label]) => fact(analysis, key, label))
    .filter((item): item is Fact => item !== null)
    .filter((item) => !(item.label === 'Dokunulmayacak alan' && item.value === '0 m²'))
    // With nothing protected the usable area equals the drawn area: show the number once.
    .filter((item, _, all) => !(item.label === 'Kullanılabilir alan' && all.some((other) => other.label === 'Çizilen alan' && other.value === item.value)));
}

/** Plain Turkish explanation of what the result means, in two or three short sentences. */
export function explainResult(analysis: Analysis): string[] {
  const scenario = firstValid(analysis);
  const landUse = analysis.mode === 'polygon' ? analysis.params.land_use : null;
  if (landUse) {
    if (!scenario) return ['Seçtiğiniz kullanım için bu alanda uygulanabilir bir plan çıkmadı. Nedenler aşağıda yazıyor; çizimi veya seçimi değiştirip yeniden deneyebilirsiniz.'];
    const area = displayValue(scenario.allocations[0]?.area_m2 ?? null, 'm²');
    const chosen = landUsePlants(landUse, analysis.params.tree_kind, analysis.plant_candidates, analysis.params.farming).filter((p) => p.fit !== 'excluded');
    const check = analysis.climate ? 'Liste bu yerin soğuğuna ve yağışına göre süzüldü.' : '';
    if (landUse === 'agriculture') {
      return [
        analysis.params.farming === 'greenhouse'
          ? `Çizdiğiniz alanın ${area} kadarına sera kurulabilir.`
          : `Çizdiğiniz alanın ${area} kadarı açık tarıma (bostan, sebze bahçesi) ayrılabilir.`,
        chosen.length > 0
          ? `${analysis.params.farming === 'greenhouse' ? 'Serada yetiştirilebilecek' : 'Ekilebilecek'} ürünler ve her birinin güneş, su ve bakım ihtiyacı aşağıda. ${check}`.trim()
          : 'Uygulamanın kataloğunda bu alana uygun ürün kaydı yok; hangi ürünün ekileceğine bir ziraat mühendisiyle karar verin.',
      ];
    }
    if (analysis.params.tree_kind === 'fruit') {
      return [
        `Çizdiğiniz alanın ${area} kadarı meyveli ağaç dikimine ayrılabilir.`,
        chosen.length > 0
          ? `Dikilebilecek meyve ağaçları ve ihtiyaçları aşağıda. ${check}`.trim()
          : 'Uygulamanın kataloğunda bu alana uygun meyve ağacı kaydı yok; tür ve dikim aralığını bir ziraat mühendisi veya fidanlıkla belirleyin.',
      ];
    }
    return [
      `Çizdiğiniz alanın ${area} kadarı ağaçlandırmaya ayrılabilir.`,
      chosen.length > 0 ? `Dikilebilecek gölge ve süs ağaçları ve ihtiyaçları aşağıda. ${check}`.trim() : 'Bu koşullarda katalogdaki gölge ve süs ağaçlarının hiçbiri uygun çıkmadı.',
    ];
  }
  const corridorPick = analysis.mode === 'corridor' ? recommendedScenario(analysis) : null;
  if (corridorPick?.valid) {
    const what = [...new Set(corridorPick.allocations.filter((a) => (a.area_m2 ?? 0) > 0 || (a.count ?? 0) > 0 || a.area_m2 === null).map((a) => interventionLabel(a.intervention_id).toLocaleLowerCase('tr-TR')))];
    const several = analysis.scenarios.filter((s) => s.valid).length > 1;
    const trees = corridorPick.allocations.find((a) => a.intervention_id === 'tree_planting')?.count;
    const lines = [`${several ? 'Önerilen (en dengeli) seçenek' : 'Uygulanabilen seçenek'}: ${GOAL_TR[corridorPick.goal]}. Bu seçenekte ${what.length > 0 ? what.join(', ') : 'müdahale'} yer alıyor.`];
    if (typeof trees === 'number' && trees > 0) lines.push(`Engeller dışında kalan bölümlere yaklaşık ${trees} ağaç sığıyor.`);
    lines.push('Engelsiz yürüme alanı ve bina önü payı yönetmeliğe göre korunarak hesaplandı. Seçeneklerin farkı aşağıdaki karşılaştırmada.');
    return lines;
  }
  if (!scenario) {
    const reasons = plainReasons(analysis.scenarios.flatMap((s) => s.invalid_reasons)).slice(0, 2);
    return ['Üç seçenekten hiçbiri bu ölçülere sığmadı.', ...(reasons.length > 0 ? [`Başlıca neden: ${reasons.join(' ')}`] : [])];
  }
  const what = [...new Set(scenario.allocations.filter((a) => (a.area_m2 ?? 0) > 0 || (a.count ?? 0) > 0 || a.area_m2 === null).map((a) => interventionLabel(a.intervention_id).toLocaleLowerCase('tr-TR')))];
  const trees = scenario.allocations.find((a) => a.intervention_id === 'tree_planting')?.count;
  const lines = [`${analysis.is_demo ? 'Kayıttaki' : scenario.id === analysis.scenarios[0]?.id ? 'Seçtiğiniz' : 'Uygulanabilen'} seçenek: ${GOAL_TR[scenario.goal]}. Bu seçenekte ${what.length > 0 ? what.join(', ') : 'müdahale'} yer alıyor.`];
  if (typeof trees === 'number' && trees > 0) lines.push(`Engeller dışında kalan bölümlere yaklaşık ${trees} ağaç sığıyor.`);
  if (analysis.mode === 'corridor') lines.push('Engelsiz yürüme alanı ve bina önü payı yönetmeliğe göre korunarak hesaplandı. Üç seçeneğin farkı aşağıda.');
  return lines;
}
