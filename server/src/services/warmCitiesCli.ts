import { CITY_LIST, warmCities } from './warmCities.js';
const ids = process.argv.slice(2);
if (!ids.length) {
  console.error('Kullanım: npm run warm:cities -w server -- <sehir|all> ... [--missing-climate]  Şehirler: ' + CITY_LIST.map((c) => c.id).join(', '));
  process.exitCode = 1;
} else {
  warmCities(ids).then((results) => {
    for (const r of results) console.log(r.id + ': ' + r.message);
    if (results.some((r) => !r.ok)) process.exitCode = 1;
  }).catch(() => { console.error('Şehir kimliği geçersiz veya şehir verileri güncellenemedi.'); process.exitCode = 1; });
}
