import { readFile } from 'node:fs/promises';
import { parseManifestLiteral } from './lib/core/manifest-parser.mjs';
import { validateManifest } from './lib/core/contracts.mjs';
try {
  if(!process.argv[2])throw Error('用法: node scripts/validate.mjs examples/tmdb.js');
  const manifest=parseManifestLiteral(await readFile(process.argv[2],'utf8'));
  const issues=validateManifest(manifest);
  console.log(JSON.stringify({id:manifest.id,issues},null,2));
  process.exitCode=issues.some(i=>i.level==='error')?1:0;
}catch(e){console.error(e.message);process.exitCode=1;}
