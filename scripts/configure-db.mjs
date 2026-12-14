import { readFile, writeFile } from 'node:fs/promises';
const id = process.argv[2]?.trim();
if (!id || !/^[a-f0-9-]{30,40}$/i.test(id)) {
  console.error('Usage: npm run setup-db -- <Cloudflare D1 database ID>');
  process.exit(1);
}
const path = new URL('../wrangler.jsonc', import.meta.url);
const config = JSON.parse(await readFile(path, 'utf8'));
config.d1_databases = [{ binding: 'DB', database_name: 'tech-bil-arabi-db', database_id: id }];
await writeFile(path, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
console.log('تم ربط قاعدة البيانات باسم DB في wrangler.jsonc');
