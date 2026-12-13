import type { AiPhotoAnalysis } from '@urban2053/shared';

// Compare whole statements, not keywords. Keep the provider's actual wording as evidence.
const normalize = (s: string) => s.trim().toLocaleLowerCase('tr').replace(/\s+/g, ' ').replace(/[.!]$/, '');
const location = /^(?:(?:yolun|sokağın|görüntünün|fotoğrafın) )?(?:sağda|solda|sağında|solunda|(?:sağ|sol|her iki) tarafta|(?:sağ|sol|her iki) tarafında|iki yanda|yol kenarında|kaldırımda|fotoğrafta)(?: da)? /;
const visibleTree = /^(?:bir |mevcut |büyük |yetişkin |yüksek |uzun ){0,3}ağaç(?:lar)? (?:var|mevcut|görülüyor|görünüyor|bulunuyor|yer alıyor)$/;
// Split only a closed botanical list sharing one affirmative present-tense predicate.
const mixedTrees = /^((?:(?:sol|sağ) tarafta |yol kenarında )?(?:(?:eğimli )?yamaç üzerinde )?)((?:kuru )?otlar(?:, çalılar)?|çalılar) ve (ağaçlar) (bulunmaktadır|bulunuyor|görülüyor|var)[.!]?$/iu;
const missingAccess = /^(?:yürüme alanı|yaya yolu|kaldırım) bulunmadığından yaya geçişi (?:kısıtlanmaktadır|kısıtlanıyor)$/;
const pavementDamage = /^(?:(?:sol|sağ) taraftaki )?kaldırımda (?:eksik|kırık) taşlar(?: ve bozulmalar)? (?:yürüme yolunu|yaya geçişini) (?:kısıtlamaktadır|kısıtlıyor)$/;
const missingPath = /^(?:kaldırım|yaya yolu|yaya kaldırımı) (?:yok|yoktur|bulunmuyor|bulunmamaktadır|mevcut değil|eksik|eksikliği|yokluğu|bulunmaması)$/;
const damagedSurface = /^(?:kaldırım|yaya yolu|yol|zemin)(?: yüzeyi| kaplaması)? (?:bozuk|kırık|hasarlı|çatlak|düzensiz)$/;
const surfaceDefect = /^(?:bozuk|kırık|hasarlı|çatlak) (?:kaldırım|zemin|kaldırım yüzeyi|yol yüzeyi)$/;
const visibleDefect = /^(?:kaldırımda|yolda|kaldırım yüzeyinde|yol yüzeyinde) (?:çatlak(?:lar)?|çukur(?:lar)?|kırık taş(?:lar)?) var$/;
const sensitiveSite = /(?:^|[^\p{L}])(?:yamaç|yamac[ıa]|istinat duvar|duvarın arka|elektrik (?:hatt|hatlar|dire)|havai (?:hat|elektrik))/u;

function infrastructureIssue(text: string) {
  const statement = text.replace(location, '').replace(/^(sağ|sol) /, '');
  if (missingPath.test(statement) || missingAccess.test(statement)) return { kind: 'sidewalk', issue: 'Yaya altyapısı eksik.' } as const;
  if (pavementDamage.test(text) || damagedSurface.test(statement) || surfaceDefect.test(statement) || visibleDefect.test(text) || visibleDefect.test(statement)) {
    const kind = statement.includes('zemin') ? 'other' : /(?:^| )yol(?:da)? /.test(statement) ? 'road' : 'sidewalk';
    return { kind, issue: 'Zemin hasarı için yerinde inceleme ve onarım gerekiyor.' } as const;
  }
}

/** Only operates on a fresh, schema-checked response after shared evidence filtering. */
export function classifyPhoto(data: AiPhotoAnalysis): void {
  const trees = new Set(data.observations.filter(o => o.class === 'tree').map(o => normalize(o.description)));
  data.observations = data.observations.flatMap(o => {
    if (o.class !== 'vegetation') return [o];
    const description = normalize(o.description);
    const list = o.certainty === 'high' && mixedTrees.exec(o.description.trim());
    if (list) {
      const [, place, cover, tree, predicate] = list;
      const vegetation = { ...o, description: `${place}${cover!.replace(', ', ' ve ')} ${predicate}.` };
      const treeText = `${place}${tree} ${predicate}.`;
      if (trees.has(normalize(treeText)) || trees.has(description)) return [vegetation];
      trees.add(normalize(treeText));
      return [vegetation, { ...o, class: 'tree' as const, description: treeText }];
    }
    if (trees.has(description)) return [];
    if (o.certainty !== 'low' && visibleTree.test(description.replace(location, ''))) {
      o.class = 'tree';
      trees.add(description);
    }
    return [o];
  });

  // A missing path or a damaged surface cannot be moved out of the walking lane.
  const seen = new Set(data.observations.map(o => normalize(o.description)));
  data.obstacles = data.obstacles.filter(({ description }) => {
    const text = normalize(description);
    const problem = infrastructureIssue(text);
    if (!problem) return true;
    if (!seen.has(text)) {
      data.observations.push({ class: problem.kind, description, certainty: 'low' });
      seen.add(text);
    }
    return false;
  });
  const reported = new Set(data.sustainability_issues.map(s => normalize(s.evidence)));
  for (const observation of data.observations) {
    if (!['sidewalk', 'road', 'other'].includes(observation.class)) continue;
    const text = normalize(observation.description);
    const problem = infrastructureIssue(text);
    if (problem && !reported.has(text)) {
      data.sustainability_issues.push({ issue: problem.issue, evidence: observation.description });
      reported.add(text);
    }
  }

  // A single image cannot verify safety at these locations. Do not infer alternative sites.
  let excluded = false;
  data.candidate_zones = data.candidate_zones.filter(zone => {
    if (![zone.location_hint, zone.description].some(s => sensitiveSite.test(normalize(s)))) return true;
    const uses = zone.suggested_uses.filter(id => id !== 'planting' && id !== 'tree_planting');
    if (uses.length === zone.suggested_uses.length) return true;
    excluded = true;
    zone.suggested_uses = uses;
    return uses.length > 0;
  });
  if (excluded) data.unknowns.push('Riskli konumlarda dikim uygunluğu fotoğraftan doğrulanamadı. Yerinde inceleme gerekiyor.');
}
