// Envia as fotos de demonstração para o bucket product-images (pasta demo/).
// Uso:  npm run seed:images            (envia)
//       npm run seed:images -- --remove (apaga a pasta demo/)
// Precisa de SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no ambiente ou em .env.
// A chave service role ignora o RLS: use só no seu computador, nunca no front-end.
import { createClient } from '@supabase/supabase-js';
import { readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

if (existsSync('.env')) process.loadEnvFile('.env');
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (veja .env.example).');
  process.exit(1);
}

const BUCKET = 'product-images';
// Mesmas fotos usadas pelo site (src/assets/products).
const DIR = path.join(import.meta.dirname, '..', 'src', 'assets', 'products');
const storage = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
}).storage.from(BUCKET);

const files = (await readdir(DIR)).filter((f) => f.endsWith('.jpg'));

if (process.argv.includes('--remove')) {
  const { error } = await storage.remove(files.map((f) => `demo/${f}`));
  if (error) throw error;
  console.log(`Removidas ${files.length} fotos de demonstração.`);
} else {
  for (const f of files) {
    const { error } = await storage.upload(`demo/${f}`, await readFile(path.join(DIR, f)), {
      contentType: 'image/jpeg',
      cacheControl: '31536000',
      upsert: true,
    });
    if (error) throw new Error(`${f}: ${error.message}`);
    console.log(`enviada demo/${f}`);
  }
  console.log(`${files.length} fotos enviadas para ${BUCKET}/demo/.`);
}
