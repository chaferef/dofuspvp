import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { syncAllClassesFromDofusDb } from '../src/utils/dofusdbSync';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.resolve(__dirname, '../src/data/dofusdbCatalog.json');

async function main() {
  console.log('Sincronizando razas, hechizos y variantes desde api.dofusdb.fr...');
  const catalog = await syncAllClassesFromDofusDb();
  const classIds = Object.keys(catalog.breeds);
  let totalPairs = 0;
  for (const cid of classIds) {
    totalPairs += catalog.breeds[cid].length;
  }
  fs.writeFileSync(outPath, JSON.stringify(catalog, null, 2), 'utf8');
  console.log(`Catálogo guardado en ${outPath} (${classIds.length} razas, ${totalPairs} pares Base/Variante = ${totalPairs * 2} hechizos).`);
}

main().catch((err) => {
  console.error('Error sincronizando DofusDB:', err);
  process.exit(1);
});
