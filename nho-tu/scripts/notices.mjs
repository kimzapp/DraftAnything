import {readFile,writeFile} from 'node:fs/promises';
const base=new URL('../',import.meta.url);
const sections=[];
for(const [name,file] of [['ts-fsrs 6.0.1','node_modules/ts-fsrs/LICENSE'],['@open-spaced-repetition/srs-kit 1.0.1','node_modules/@open-spaced-repetition/srs-kit/LICENSE'],['Vite runtime helpers','node_modules/vite/LICENSE.md']]){
  const license=await readFile(new URL(file,base),'utf8');
  sections.push(`${name}\n${'='.repeat(name.length)}\n${license.split('# Licenses of bundled dependencies')[0].trim()}`);
}
await writeFile(new URL('public/THIRD-PARTY-NOTICES.txt',base),sections.join('\n\n')+'\n','utf8');
