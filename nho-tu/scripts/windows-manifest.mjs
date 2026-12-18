import { createReadStream } from 'node:fs';
import { stat, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const root=new URL('../',import.meta.url);
const pkg=JSON.parse(await readFile(new URL('package.json',root),'utf8'));
const files=[];
for(const name of [`NhoTu-Setup-${pkg.version}-x64.exe`,`NhoTu-Portable-${pkg.version}-x64.exe`]){
  const file=new URL(`release/${name}`,root),hash=createHash('sha256');
  for await(const chunk of createReadStream(file))hash.update(chunk);
  const info=await stat(file);files.push({name,bytes:info.size,sha256:hash.digest('hex')});
}
await writeFile(new URL('release/SHA256SUMS.txt',root),files.map(f=>`${f.sha256}  ${f.name}`).join('\n')+'\n','utf8');
await writeFile(new URL('release/BUILD-INFO.json',root),JSON.stringify({product:'Nhớ Từ',version:pkg.version,platform:'win32',architecture:'x64',electron:pkg.devDependencies.electron,builder:pkg.devDependencies['electron-builder'],signed:false,createdAt:new Date().toISOString(),files},null,2)+'\n','utf8');
console.log(JSON.stringify(files,null,2));
