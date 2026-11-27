/* Optional smoke: PLAYWRIGHT via local install, Chromium via CHROMIUM_PATH if provided. */
const {chromium}=require('playwright'), assert=require('node:assert/strict'), path=require('node:path');
const base=process.env.FRAMECHECK_URL||'http://127.0.0.1:8765';
(async()=>{
 const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});
 try{
   const page=await browser.newPage({viewport:{width:1440,height:980},acceptDownloads:true});
   const errors=[]; page.on('pageerror',e=>errors.push(String(e)));
   await page.goto(base);
   await page.waitForFunction(()=>document.querySelector('#countDiff').textContent==='2');
   await page.waitForFunction(()=>Array.from(document.querySelectorAll('video')).every(v=>v.readyState>=2));
   await page.screenshot({path:process.env.FRAMECHECK_PREVIEW||'/tmp/framecheck-desktop.png',fullPage:true});
   assert.equal(await page.locator('#countAll').textContent(),'4');
   assert.equal((await page.request.get(base+'/icons.svg')).status(),200);
   await page.locator('#helpNav').focus();
   await page.keyboard.press('Enter');
   await page.getByRole('dialog',{name:'快速上手'}).waitFor();
   await page.keyboard.press('Escape');
   await page.getByRole('dialog',{name:'快速上手'}).waitFor({state:'hidden'});
   assert.equal(await page.locator('#helpNav').evaluate(e=>e===document.activeElement),true);
   await page.locator('#mute').click();
   assert.equal(await page.locator('#mute use').getAttribute('href'),'icons.svg#volume-x');
   await page.locator('#mute').click();
   assert.equal(await page.locator('#mute use').getAttribute('href'),'icons.svg#volume-2');
   await page.locator('.stamp').first().click();
   await page.waitForFunction(()=>{const vs=[...document.querySelectorAll('video')];return vs.every(v=>Math.abs(v.currentTime-3.45)<.2);});
   await page.locator('#play').click();
   assert.equal(await page.locator('#play use').getAttribute('href'),'icons.svg#pause');
   await page.waitForFunction(()=>{const [a,b]=document.querySelectorAll('video');return !a.paused&&!b.paused&&a.currentTime>3.7&&Math.abs(a.currentTime-b.currentTime)<=.22;});
   await page.locator('#play').click();
   await page.waitForFunction(()=>Array.from(document.querySelectorAll('video')).every(v=>v.paused));
   await page.getByRole('button',{name:'确认差异',exact:true}).first().click();
   assert.equal(await page.locator('#countDone').textContent(),'1');
   const downloadPromise=page.waitForEvent('download');
   await page.locator('#exportBtn').click();
   assert.match((await downloadPromise).suggestedFilename(),/\.csv$/);
   await page.locator('#importBtn').click();
   await page.locator('#srtA').setInputFiles(path.join(__dirname,'../demo/original.srt'));
   await page.locator('#srtB').setInputFiles(path.join(__dirname,'../demo/enhanced.srt'));
   await page.locator('#importForm button[type=submit]').click();
   await page.waitForFunction(()=>document.querySelector('#pairBadge').textContent==='文本比对');
   assert.equal(await page.locator('#countDone').textContent(),'0');
   assert.equal(await page.locator('#countDiff').textContent(),'2');
   await page.locator('#importBtn').click();
   await page.locator('#videoA').setInputFiles(path.join(__dirname,'../demo/original.mp4'));
   await page.locator('#videoB').setInputFiles(path.join(__dirname,'../demo/enhanced.mp4'));
   await page.locator('#srtA').setInputFiles(path.join(__dirname,'../demo/original.srt'));
   await page.locator('#srtB').setInputFiles(path.join(__dirname,'../demo/enhanced.srt'));
   await page.locator('#importForm button[type=submit]').click();
   await page.waitForFunction(()=>Array.from(document.querySelectorAll('video')).every(v=>v.src.startsWith('blob:')&&v.readyState>=1));
   await page.locator('.stamp').last().click();
   await page.waitForFunction(()=>{const vs=[...document.querySelectorAll('video')];return vs.every(v=>Math.abs(v.currentTime-6.55)<.2);});
   if(process.env.FRAMECHECK_TEST_OCR==='1'){
      await page.locator('#importBtn').click();
      await page.waitForFunction(()=>!document.querySelector('#ocrBtn').disabled);
      await page.locator('#videoA').setInputFiles(path.join(__dirname,'../demo/original.mp4'));
      await page.locator('#videoB').setInputFiles(path.join(__dirname,'../demo/enhanced.mp4'));
      await page.locator('#ocrBtn').click();
      await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('OCR 比对完成'),null,{timeout:60000});
      assert.ok(Number(await page.locator('#countAll').textContent())>0);
      console.log('OCR sample comparisons:',await page.locator('#countAll').textContent());

      const importOcrPair=async()=>{
        await page.locator('#importBtn').click();
        await page.waitForFunction(()=>!document.querySelector('#ocrBtn').disabled);
        await page.locator('#videoA').setInputFiles(path.join(__dirname,'../demo/original.mp4'));
        await page.locator('#videoB').setInputFiles(path.join(__dirname,'../demo/enhanced.mp4'));
        await page.locator('#ocrBtn').click();
      };
      await page.route('**/api/ocr',route=>route.fulfill({status:422,json:{error:'测试用识别失败'}}));
      await importOcrPair();
      await page.waitForFunction(()=>document.querySelector('#status').textContent==='测试用识别失败');
      assert.equal(await page.locator('#importBtn').isEnabled(),true);
      await page.unroute('**/api/ocr');

      await page.route('**/api/ocr',route=>setTimeout(()=>route.fulfill({status:200,json:{text:'不要提交'}}).catch(()=>{}),800));
      await importOcrPair();
      await page.locator('#cancelOcr').click();
      await page.waitForFunction(()=>document.querySelector('#status').textContent==='已停止本地 OCR。');
      assert.equal(await page.locator('#importBtn').isEnabled(),true);
      assert.equal(await page.locator('#countAll').textContent(),'0');
      await page.unroute('**/api/ocr');
   }
   await page.locator('#demoBtn').click();
   await page.waitForFunction(()=>document.querySelector('#countDiff').textContent==='2');
   await page.waitForFunction(()=>Array.from(document.querySelectorAll('video')).every(v=>v.readyState>=2&&v.currentTime>3.2));
   await page.setViewportSize({width:390,height:844});
   await page.waitForFunction(()=>document.documentElement.scrollWidth<=window.innerWidth);
   await page.screenshot({path:'/tmp/framecheck-mobile.png',fullPage:true});
   assert.deepEqual(errors,[]);
   console.log('Demo, synced seek, review, CSV and SRT imports passed.');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
