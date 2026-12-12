import { warmDemoClimate } from './warmDemoClimate.js';
const names = process.argv.slice(2);
if (!names.length) {
  console.error('Kullanım: npm run warm:demo -w server -- <demo-adi> [ikinci-demo]');
  process.exitCode = 1;
} else {
  warmDemoClimate(names).then(results => {
    for (const result of results) console.log(result.name + ': ' + result.message);
    if (results.some(result => !result.ok)) process.exitCode = 1;
  }).catch(() => { console.error('İklim önbelleği hazırlanamadı.'); process.exitCode = 1; });
}
