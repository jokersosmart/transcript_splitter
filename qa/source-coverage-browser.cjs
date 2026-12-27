const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=process.env.SPLIT_PUBLIC||path.resolve('dist/public');
const width=Number(process.env.VIEWPORT_WIDTH||390);
const name=process.env.LONG_FILENAME?'synthetic-'+ 'x'.repeat(120)+'.txt':'synthetic.txt';
const raw='短標題\r\n  合成資料😀。\r\n\r\n短結尾。  \r\n';
const normalized=raw.replace(/\r\n/g,'\n');
const job={id:101,originalFilename:name,status:'completed',progress:100,segmentCount:1,completedAt:'2026-01-01T00:00:00Z'};
const seg={id:201,jobId:101,order:1,title:'合成標題',summary:'合成摘要',summaryStructured:null,contentInline:normalized,contentKey:null,contentUrl:null,startLine:1,endLine:5,charCount:normalized.length,estimatedMinutes:0.1};
const reply={'auth.me':{id:1,name:'Synthetic user',role:'user'},'jobs.get':job,'jobs.segments':[seg],'translation.languages':[{code:'en',name:'English'}]};
(async()=>{
 const options={headless:true};
 if(process.env.CHROMIUM_EXECUTABLE_PATH)options.executablePath=process.env.CHROMIUM_EXECUTABLE_PATH;
 if(process.env.CHROMIUM_EXTRA_ARGS_JSON)options.args=JSON.parse(process.env.CHROMIUM_EXTRA_ARGS_JSON);
 const browser=await chromium.launch(options);
 try{
  const page=await browser.newPage({viewport:{width,height:844},acceptDownloads:true});
  const errors=[],calls=[],blocked=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!=='https://synthetic.invalid'){blocked.push(url.origin);return route.abort();}
   if(url.pathname==='/api/upload'){
    calls.push('upload');
    assert(route.request().postDataBuffer().includes(Buffer.from(raw,'utf8')));
    return route.fulfill({json:{jobId:101}});
   }
   if(url.pathname.startsWith('/api/trpc/')){
    const methods=url.pathname.slice(10).split(',');
    for(const m of methods)assert(Object.hasOwn(reply,m),m);
    calls.push(...methods);
    const results=methods.map(m=>({result:{data:{json:reply[m]}}}));
    return route.fulfill({json:url.searchParams.has('batch')?results:results[0]});
   }
   const p=url.pathname.startsWith('/assets/')?path.join(root,url.pathname):path.join(root,'index.html');
   if(!fs.existsSync(p))return route.fulfill({status:404,body:'not found'});
   return route.fulfill({path:p});
  });
  await page.goto('https://synthetic.invalid/upload',{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'上傳逐字稿'}).waitFor({timeout:10000});
  await page.locator('input[type=file]').setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from(raw)});
  await page.getByRole('button',{name:'開始分析'}).click();
  await page.waitForURL('**/jobs/101/result',{timeout:10000});
  await page.locator('pre').waitFor();
  assert.equal(await page.locator('pre').textContent(),normalized);
  await page.getByText('第 1 — 5 行').waitFor();
  const downloadP=page.waitForEvent('download',{timeout:10000});
  await page.getByRole('button',{name:'下載此段'}).click();
  const download=await downloadP;
  assert.equal(fs.readFileSync(await download.path(),'utf8'),normalized);
  assert.equal(errors.length,0,errors.join('\n'));
  const scrollWidth=await page.evaluate(()=>document.documentElement.scrollWidth);
  assert.equal(scrollWidth,width,'horizontal overflow');
  console.log(JSON.stringify({calls,blockedExternal:blocked.length,sourceLength:normalized.length,exactText:true,exactDownload:true,viewport:width,scrollWidth,pageErrors:errors.length}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
