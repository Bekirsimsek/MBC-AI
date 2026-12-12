import { readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { AiInterventionIdSchema } from '@urban2053/shared';
import { createPhotoAnalyzer } from './index.js';
import { MAX_PHOTO_BYTES, validateImage } from './upload.js';

async function main() {
  const env = fileURLToPath(new URL('../../../.env', import.meta.url));
  if (existsSync(env)) process.loadEnvFile(env);
  const path = process.argv[2];
  if (!path || !['gemini', 'groq'].includes(process.env.AI_PROVIDER ?? '')) {
    console.error('Kullanım: npm run smoke:ai -w server -- <izinli, yüz/plaka içermeyen JPEG/PNG> (AI_PROVIDER=gemini veya groq)');
    process.exitCode = 1; return;
  }
  if ((await stat(path)).size > MAX_PHOTO_BYTES) throw new Error('Fotoğraf boyutu geçersiz.');
  const bytes = await readFile(path);
  const image = validateImage(bytes, bytes[0] === 137 ? 'image/png' : 'image/jpeg');
  const result = await createPhotoAnalyzer().analyze(image, [...AiInterventionIdSchema.options]);
  if (result.status === 'failed') { console.error(result.error.code, result.error.message_tr); process.exitCode = 1; return; }
  console.log('AI:', result.model, '| Şema: geçerli | Alan:', result.area_type.value, '| unknowns:', result.unknowns.length);
  if (!result.unknowns.length) { console.error('T18: unknowns boş; gerçek fotoğrafla tekrar doğrulayın.'); process.exitCode = 1; }
}
main().catch(() => { console.error('Duman testi çalıştırılamadı; dosya ve yapılandırmayı kontrol edin.'); process.exitCode = 1; });
