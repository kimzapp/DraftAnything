import {readFile,writeFile} from 'node:fs/promises';
const base=new URL('../',import.meta.url);
const sections=[];
const licenses=[['ts-fsrs 6.0.1','node_modules/ts-fsrs/LICENSE'],['@open-spaced-repetition/srs-kit 1.0.1','node_modules/@open-spaced-repetition/srs-kit/LICENSE'],['Vite runtime helpers','node_modules/vite/LICENSE.md']];
for(const name of ['@capacitor/core','@capacitor/android','@capacitor/app']){
  const dir=`node_modules/${name}`;
  const {version}=JSON.parse(await readFile(new URL(`${dir}/package.json`,base),'utf8'));
  licenses.push([`${name} ${version}`,`${dir}/LICENSE`]);
}
for(const [name,file] of licenses){
  const license=await readFile(new URL(file,base),'utf8');
  sections.push(`${name}\n${'='.repeat(name.length)}\n${license.split('# Licenses of bundled dependencies')[0].trim()}`);
}
await writeFile(new URL('public/THIRD-PARTY-NOTICES.txt',base),sections.join('\n\n')+'\n','utf8');
