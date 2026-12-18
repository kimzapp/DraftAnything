import { chromium, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../',import.meta.url));
const executable=path.join(root,'release/NhoTu-Portable-1.0.0-x64.exe');
const profile=path.join(root,'.desktop-test',`portable-${crypto.randomUUID()}`);
await mkdir(profile,{recursive:true});
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
async function launch(){
  const server=createServer();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const port=server.address().port;await new Promise(resolve=>server.close(resolve));
  const child=spawn(executable,[`--user-data-dir=${profile}`,'--nho-tu-test',`--remote-debugging-port=${port}`],{cwd:root,env,windowsHide:true,stdio:'ignore'});
  let launchError;child.on('error',error=>{launchError=error;});
  const until=Date.now()+60000;let ready=false;
  while(Date.now()<until){
    if(launchError)throw launchError;
    try{const response=await fetch(`http://127.0.0.1:${port}/json/version`);if(response.ok){ready=true;break;}}catch{}
    await new Promise(resolve=>setTimeout(resolve,300));
  }
  if(!ready){child.kill();throw new Error('Portable app did not expose the isolated test debugging endpoint within 60 seconds.');}
  const browser=await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const context=browser.contexts()[0];let page=context.pages().find(p=>p.url().startsWith('nho-tu:'));
  if(!page)page=context.pages()[0]??await context.waitForEvent('page');
  await expect(page.getByRole('heading',{name:'Từng chút mỗi ngày. Nhớ lâu, dùng được.'})).toBeVisible();
  return{child,browser,page};
}
async function close(instance){
  await instance.page.close();await instance.browser.close().catch(()=>{});
  if(instance.child.exitCode===null)await Promise.race([new Promise(resolve=>instance.child.once('exit',resolve)),new Promise(resolve=>setTimeout(resolve,15000))]);
}
let active;
try{
  active=await launch();assert.equal(active.page.url(),'nho-tu://app/');
  await active.page.locator('[data-action="starter"][data-id="ielts-health"]').click();await active.page.getByRole('button',{name:'Thêm bộ vào sổ'}).click();
  await expect(active.page.getByRole('dialog')).not.toBeVisible();await close(active);active=null;
  active=await launch();await active.page.getByRole('button',{name:'Cài đặt',exact:true}).click();
  await expect(active.page.getByText('10 mục từ · 10 thẻ · 0 lượt đã lưu.',{exact:true})).toBeVisible();
  const report={executable,profile,passed:true,checks:['Actual portable EXE extracts and opens the app without the development server.','Vocabulary persists after closing and relaunching the portable EXE.']};
  await writeFile(path.join(root,'artifacts/windows/portable-test-report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{if(active)await close(active);}
