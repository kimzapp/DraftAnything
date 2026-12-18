import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import path from 'node:path';
const require=createRequire(import.meta.url);
const {assetPath,handleAsset,allowedNavigation}=require('../desktop/assets.cjs');
const root=path.resolve('tests/fixtures/desktop');
test('desktop protocol only exposes packaged resources',async()=>{
  assert.equal(assetPath(root,'nho-tu://app/'),path.join(root,'index.html'));
  for(const url of ['https://example.com','nho-tu://evil/','nho-tu://app/package.json','nho-tu://app/desktop/main.cjs','nho-tu://app/assets/..%2F..%2Fpackage.json','nho-tu://app/assets/..%5C..%5Cpackage.json','nho-tu://app/%00','nho-tu://user@app/','nho-tu://app:80/'])assert.equal(assetPath(root,url),null,url);
  const html=await handleAsset(root,new Request('nho-tu://app/'));
  assert.equal(html.status,200);assert.match(html.headers.get('content-type'),/text\/html/);assert.match(html.headers.get('content-security-policy'),/object-src 'none'/);
  assert.equal((await handleAsset(root,new Request('nho-tu://app/',{method:'POST'}))).status,405);
  assert.equal((await handleAsset(root,new Request('nho-tu://app/%E0%A4%A'))).status,400);
});
test('desktop navigation stays on the local app page',()=>{
  for(const url of ['nho-tu://app/','nho-tu://app/index.html#settings'])assert.ok(allowedNavigation(url));
  for(const url of ['https://example.com','file:///C:/Windows/win.ini','nho-tu://app/assets/script.js','javascript:alert(1)','nho-tu://another/'])assert.equal(allowedNavigation(url),false);
});
