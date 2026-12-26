import {test,expect} from '@playwright/test';
import {readFile,mkdir} from 'node:fs/promises';
import type {Page} from '@playwright/test';

async function sample(page:Page,id='ielts-education'){
  await page.locator(`[data-action="starter"][data-id="${id}"]`).click();
  await page.getByRole('button',{name:'Thêm bộ vào sổ'}).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
}
async function exportData(page:Page){
  await page.locator('[data-view="settings"]').click();
  const event=page.waitForEvent('download');await page.getByRole('button',{name:'Sao lưu JSON đầy đủ'}).click();
  const download=await event;return JSON.parse(await readFile((await download.path())!,'utf8'));
}
test('complete study, refresh, undo, wrong answer, export and restore; local runtime',async({page,context})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  const outside:string[]=[];page.on('request',r=>{if(!new URL(r.url()).hostname.match(/^(127\.0\.0\.1|localhost)$/))outside.push(r.url());});
  await page.goto('/');await expect(page.getByRole('heading',{name:'Từng chút mỗi ngày. Nhớ lâu, dùng được.'})).toBeVisible();
  await mkdir('artifacts',{recursive:true});await page.screenshot({path:'artifacts/home-desktop.png',fullPage:true});
  await sample(page);await page.getByRole('button',{name:'Bắt đầu buổi học',exact:true}).click();
  await expect(page.getByRole('heading',{name:'access to education',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Đã xem, thử nhớ từ này'}).click();
  await page.getByLabel('Câu trả lời của bạn').fill('access to education');await page.getByRole('button',{name:'Kiểm tra đáp án'}).click();
  await expect(page.locator('.answer-result')).toContainText('Bạn đã nhớ đúng!');
  await page.screenshot({path:'artifacts/study-desktop.png',fullPage:true});
  await page.locator('[data-rating="3"]').click();
  await page.reload();await expect(page.getByRole('heading',{name:'lifelong learning',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Hoàn tác',exact:true}).click();await expect(page.getByRole('heading',{name:'access to education',exact:true})).toBeVisible();
  await page.locator('[data-rating="3"]').click();await page.getByRole('button',{name:'Đã xem, thử nhớ từ này'}).click();
  await page.getByLabel('Câu trả lời của bạn').fill('wrong spelling');await page.getByRole('button',{name:'Kiểm tra đáp án'}).click();
  await expect(page.locator('[data-rating="3"]')).toBeDisabled();await page.locator('[data-rating="1"]').click();
  const data=await exportData(page);expect(data.vocabulary).toHaveLength(10);expect(data.reviews).toHaveLength(2);expect(data.reviews[1].rating).toBe(1);
  const chooserPromise=page.waitForEvent('filechooser');await page.getByRole('button',{name:'Khôi phục từ JSON'}).click();
  const chooser=await chooserPromise;await chooser.setFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
  await expect(page.getByRole('heading',{name:'Thay sổ bằng bản sao lưu?'})).toBeVisible();await page.getByRole('button',{name:'Khôi phục & thay thế'}).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await context.setOffline(true);await page.getByRole('button',{name:'Thư viện từ',exact:true}).click();await expect(page.locator('.word-row')).toHaveCount(10);await context.setOffline(false);
  expect(errors).toEqual([]);expect(outside).toEqual([]);
});

test('mobile custom deck and cloze card, filters, edits and keyboard layout',async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('/#library');
  await page.getByRole('button',{name:'Thêm từ',exact:true}).first().click();
  await page.getByLabel('Tên bộ *').fill('My IELTS');await page.getByRole('button',{name:'Lưu bộ từ',exact:true}).click();
  await page.getByLabel('Từ / cụm từ *').fill('solar power');await page.getByLabel('Nghĩa cụ thể *').fill('điện mặt trời');
  const example=page.getByLabel('Câu ví dụ');await example.fill('We use solar power at home.');await example.evaluate((node:HTMLTextAreaElement)=>{node.focus();node.setSelectionRange(7,18);});
  await page.getByRole('button',{name:'Ẩn đoạn đang chọn'}).click();await expect(page.locator('#cloze-preview')).toContainText('We use ______ at home.');
  await page.getByRole('button',{name:'Lưu từ',exact:true}).click();await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(page.locator('.word-row')).toHaveCount(1);await page.getByLabel('Tìm từ hoặc nghĩa').fill('điện');await expect(page.locator('.word-row')).toHaveCount(1);
  await page.screenshot({path:'artifacts/library-mobile.png',fullPage:true});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
  await page.locator('[data-view="study"]').click();await page.getByRole('button',{name:'Bắt đầu học',exact:true}).click();
  await page.getByRole('button',{name:'Đã xem, thử nhớ từ này'}).click();await expect(page.getByRole('heading',{name:'We use ______ at home.'})).toBeVisible();
  await page.screenshot({path:'artifacts/study-mobile.png',fullPage:true});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
});

test('CSV mapping previews errors and duplicates; backup validation leaves state intact',async({page})=>{
  await page.goto('/');await sample(page);await page.getByRole('button',{name:'Thư viện từ',exact:true}).click();
  await page.getByRole('button',{name:'Nhập CSV / TSV'}).click();
  const chooserPromise=page.waitForEvent('filechooser');await page.getByRole('button',{name:'Chọn file',exact:true}).click();
  await (await chooserPromise).setFiles({name:'words.csv',mimeType:'text/csv',buffer:Buffer.from('\uFEFFword,definition,example\r\nhello,xin chào,Hello there.\r\n,thiếu từ,x\r\nhello,xin chào,Hello again.')});
  await expect(page.getByText('1 dòng sẽ nhập · 1 dòng trùng · 1 dòng lỗi.',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Nhập các dòng hợp lệ'}).click();await expect(page.locator('.word-row')).toHaveCount(11);
  await page.locator('[data-view="settings"]').click();const chooser2=page.waitForEvent('filechooser');await page.getByRole('button',{name:'Khôi phục từ JSON'}).click();
  await (await chooser2).setFiles({name:'broken.json',mimeType:'application/json',buffer:Buffer.from('{"schemaVersion":999}')});
  await expect(page.locator('#toast')).toContainText('chưa được hỗ trợ');await page.reload();await expect(page.getByText('11 mục từ · 11 thẻ · 0 lượt đã lưu.',{exact:true})).toBeVisible();
});

test('vocabulary details import, edit, persist, appear in answers and export with IPA',async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('/#library');
  await page.getByRole('button',{name:'Nhập CSV / TSV'}).click();
  await page.getByLabel('Tên bộ *').fill('Vocabulary details');await page.getByRole('button',{name:'Lưu bộ từ',exact:true}).click();
  const templateEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Tải CSV mẫu'}).click();
  const template=await readFile((await (await templateEvent).path())!,'utf8');
  expect(template).toContain('collocation,english_definition,pronunciation');expect(template).toContain('/əˈtʃiːv/');
  const chooser=page.waitForEvent('filechooser');await page.getByRole('button',{name:'Chọn file',exact:true}).click();
  await (await chooser).setFiles({name:'details.csv',mimeType:'text/csv',buffer:Buffer.from('term,meaning,collocation,english definition,pronunciation\r\nachieve,đạt được,achieve a goal,to succeed in doing something,/əˈtʃiːv/')});
  await expect(page.getByLabel('Định nghĩa tiếng Anh')).toHaveValue('3');
  await expect(page.getByLabel('Collocation')).toHaveValue('2');
  await expect(page.getByLabel('Phiên âm IPA')).toHaveValue('4');
  await page.getByRole('button',{name:'Nhập các dòng hợp lệ'}).click();
  await page.getByRole('button',{name:'Sửa achieve',exact:true}).click();
  await expect(page.getByLabel('Định nghĩa tiếng Anh')).toHaveValue('to succeed in doing something');
  await expect(page.getByLabel('Phiên âm IPA (nếu có)',{exact:true})).toHaveValue('/əˈtʃiːv/');
  await page.getByLabel('Định nghĩa tiếng Anh').fill('to succeed, especially after effort');
  await page.getByLabel('Collocation (cụm từ kết hợp)').fill('achieve a goal\nachieve success');
  await page.getByLabel('Phiên âm IPA (nếu có)',{exact:true}).fill('/əˈtʃiːv/');
  await mkdir('artifacts',{recursive:true});await page.screenshot({path:'artifacts/vocabulary-details-form-mobile.png',fullPage:true});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
  await page.getByRole('button',{name:'Lưu từ',exact:true}).click();await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.reload();await page.getByLabel('Tìm từ hoặc nghĩa').fill('especially after effort');await expect(page.locator('.word-row')).toHaveCount(1);
  await page.getByRole('button',{name:'achieve',exact:true}).click();
  await expect(page.locator('.word-definition')).toContainText('to succeed, especially after effort');
  await expect(page.locator('.word-collocation')).toContainText('achieve success');await expect(page.locator('.word-details')).toContainText('/əˈtʃiːv/');
  await page.getByRole('button',{name:'Đóng hộp thoại'}).click();
  await page.locator('[data-view="study"]').click();await page.getByRole('button',{name:'Bắt đầu học',exact:true}).click();
  await expect(page.locator('.word-collocation')).toContainText('achieve success');
  await page.getByRole('button',{name:'Đã xem, thử nhớ từ này'}).click();
  await expect(page.locator('.word-definition')).toHaveCount(0);await expect(page.locator('.word-collocation')).toHaveCount(0);
  await page.getByLabel('Câu trả lời của bạn').fill('achieve');await page.getByRole('button',{name:'Kiểm tra đáp án'}).click();
  await expect(page.locator('.word-definition')).toContainText('to succeed, especially after effort');
  await expect(page.locator('.word-collocation')).toContainText('achieve success');
  await page.screenshot({path:'artifacts/vocabulary-details-answer-mobile.png',fullPage:true});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
  const data=await exportData(page);
  expect(data.vocabulary[0]).toMatchObject({englishDefinition:'to succeed, especially after effort',collocation:'achieve a goal\nachieve success',ipa:'/əˈtʃiːv/'});
  const csvEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Xuất từ vựng CSV'}).click();
  const csv=await readFile((await (await csvEvent).path())!,'utf8');
  expect(csv).toContain('"english_definition","pronunciation"');expect(csv).toContain('"to succeed, especially after effort"');
  expect(csv).toContain('"achieve a goal\nachieve success"');expect(csv).toContain('"/əˈtʃiːv/"');
});

test('a second tab is read-only and receives committed changes',async({page,context})=>{
  await page.goto('/');await expect(page.getByRole('heading',{name:'Từng chút mỗi ngày. Nhớ lâu, dùng được.'})).toBeVisible();
  const second=await context.newPage();await second.goto('/');await expect(second.getByText(/Sổ đang mở ở một tab khác/)).toBeVisible();
  await sample(page);await expect(second.getByText('10 từ trong sổ',{exact:true})).toBeVisible();
  await second.locator('[data-action="starter"][data-id="toeic-travel"]').click();await second.getByRole('button',{name:'Thêm bộ vào sổ'}).click();
  await expect(second.locator('#toast')).toContainText('chỉ xem');await page.close();await second.reload();await expect(second.getByText(/Sổ đang mở ở một tab khác/)).toHaveCount(0);
});

test('server serves assets with correct MIME and refuses private files and mutation methods',async({request})=>{
  const html=await request.get('/');expect(html.status()).toBe(200);expect(html.headers()['content-type']).toContain('text/html');
  const text=await html.text(),script=text.match(/src="([^\"]+\.js)"/)![1];const js=await request.get(script);expect(js.headers()['content-type']).toContain('javascript');
  for(const file of ['/package.json','/PLAN.md','/server.mjs','/src/app.ts','/assets/..%5C..%5Cpackage.json','/%E0%A4%A'])expect((await request.get(file)).status()).toBeGreaterThanOrEqual(400);
  expect((await request.post('/')).status()).toBe(405);
});
test('settings, editing a flip card, keyboard ratings, practice and unavailable speech',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>[],addEventListener:()=>{}}}));
  await page.goto('/');await sample(page);await page.getByRole('button',{name:'Thư viện từ',exact:true}).click();
  await page.getByRole('button',{name:'Sửa access to education',exact:true}).click();
  await page.getByLabel('Kiểu hỏi chính').selectOption('flip');await page.getByRole('button',{name:'Lưu từ',exact:true}).click();
  await page.getByRole('button',{name:'Cài đặt',exact:true}).click();
  await page.getByLabel('Mục từ mới tối đa / ngày').fill('0');await page.getByRole('button',{name:'Lưu cài đặt'}).click();
  await expect(page.getByText('Thiết bị chưa cung cấp giọng tiếng Anh. Bạn vẫn có thể học bằng chữ.',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Học & ôn',exact:true}).click();await page.getByRole('button',{name:'Luyện thêm · không đổi lịch ôn'}).click();
  await expect(page.getByRole('heading',{name:'Access to education should not depend on family income.'})).toHaveCount(0);
  await page.locator('main').click({position:{x:2,y:2}});await page.keyboard.press('Space');
  await expect(page.getByRole('heading',{name:'access to education',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Nghe từ access to education',exact:true}).click();await expect(page.locator('#toast')).toContainText('Chưa có giọng tiếng Anh');
  await page.keyboard.press('3');
  const data=await exportData(page);expect(data.reviews).toHaveLength(1);expect(data.reviews[0].mode).toBe('practice');expect(data.cards.every((c:{schedule:{state:number}})=>c.schedule.state===0)).toBeTruthy();
  await page.getByRole('button',{name:'Tiến độ',exact:true}).click();await expect(page.getByRole('heading',{name:'Tiến bộ có nhịp riêng.'})).toBeVisible();await page.screenshot({path:'artifacts/progress-desktop.png',fullPage:true});
});

// Georgia lacks most Vietnamese letters: Chrome mixed fonts inside words and detached accents ("tiê´p").
test('Vietnamese text in serif areas renders in a single font, including on the flashcard front',async({page})=>{
  const cdp=await page.context().newCDPSession(page);await cdp.send('DOM.enable');await cdp.send('CSS.enable');
  async function expectSingleFont(selector:string){
    await expect(page.locator(selector)).toBeVisible();
    const {root}=await cdp.send('DOM.getDocument',{depth:0});
    const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector});
    const {fonts}=await cdp.send('CSS.getPlatformFontsForNode',{nodeId});
    expect.soft(fonts.map(f=>f.familyName),`Fonts used by ${selector}`).toHaveLength(1);
  }
  const letters=[...'aăâeêioôơuưy'].flatMap(c=>['','\u0300','\u0301','\u0303','\u0309','\u0323'].map(tone=>(c+tone).normalize('NFC'))).join('')+'đ';
  const meaning=`nỗ lực để tiếp cận ${letters} ${letters.toUpperCase()}`;
  await page.goto('/');await expectSingleFont('.tip-quote');
  await page.getByRole('button',{name:'Thư viện từ',exact:true}).click();await page.getByRole('button',{name:'Nhập CSV / TSV'}).click();
  await page.getByLabel('Tên bộ *').fill('Tiếng Việt');await page.getByRole('button',{name:'Lưu bộ từ',exact:true}).click();
  const chooser=page.waitForEvent('filechooser');await page.getByRole('button',{name:'Chọn file',exact:true}).click();
  await (await chooser).setFiles({name:'vi.csv',mimeType:'text/csv',buffer:Buffer.from(`term,meaning,example\r\naccess,"${meaning}","Access (${meaning}) matters."`)});
  await page.getByRole('button',{name:'Nhập các dòng hợp lệ'}).click();await expect(page.locator('.word-row')).toHaveCount(1);
  await page.locator('[data-view="study"]').click();await page.getByRole('button',{name:'Bắt đầu học',exact:true}).click();
  await expectSingleFont('.answer-content blockquote');
  await page.getByRole('button',{name:'Đã xem, thử nhớ từ này'}).click();
  await expect(page.locator('.question-area h2')).toHaveText(meaning);await expectSingleFont('.question-area h2');
});
