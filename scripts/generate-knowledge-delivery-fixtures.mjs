/** Explicit developer fixture command; never imported by the product. */
import {buildKnowledgeDeliveryFixtures} from '../tests/fixtures/knowledge-delivery-packages-builder.ts';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const mode=process.argv.slice(2);if(mode.length!==1||!['--write','--check'].includes(mode[0]))throw Error('Use --write or --check explicitly');
const base=new URL('../tests/fixtures/knowledge-delivery-packages/',import.meta.url),files=buildKnowledgeDeliveryFixtures();
for(const [path,bytes]of files){const file=fileURLToPath(new URL(path,base));if(mode[0]==='--write'){mkdirSync(dirname(file),{recursive:true});writeFileSync(file,bytes);}else if(!readFileSync(file).equals(bytes))throw Error('Fixture differs: '+path);}
console.log(`Verified ${files.size} synthetic fixture files (${mode[0]}), no product/knowledge operation executed.`);
