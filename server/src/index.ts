import { createApp } from './app.js';

const port = Number(process.env.PORT ?? 3001);

createApp().listen(port, () => {
  console.log(`URBAN2053 sunucusu http://localhost:${port} adresinde çalışıyor`);
});
