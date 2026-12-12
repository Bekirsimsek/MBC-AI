import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';

const envPath = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envPath)) process.loadEnvFile(envPath);
const port = Number(process.env.PORT ?? 3001);
createApp().listen(port, () => {
  console.log('URBAN2053 sunucusu http://localhost:' + port + ' adresinde çalışıyor');
});
