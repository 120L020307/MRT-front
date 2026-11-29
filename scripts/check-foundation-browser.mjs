import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir,writeFile } from 'node:fs/promises';
import path from 'node:path';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.MISSION_PLAYWRIGHT_MODULE||'playwright');
const output=path.resolve(process.argv[2]||'run-artifacts/foundation-browser');await mkdir(output,{recursive:false});
const browser=await chromium.launch({channel:'msedge',headless:true});
const cases=[],errors=[];
try{
 const page=await browser.newPage({viewport:{width:1440,height:1100}});page.on('pageerror',e=>errors.push(e.message));
 await page.goto(process.env.FOUNDATION_UI_URL||'http://127.0.0.1:5177/foundation.html');
 await page.waitForFunction(()=>document.querySelector('#sample').options.length===60);
 assert.equal(await page.title(),'机器人任务图工作台');
 assert.equal(await page.locator('.robot-group p').count(),15);
 await page.locator('#mode').selectOption('reference');
 async function run(id,variant,status,executed,skipped){
  await page.locator('#sample').selectOption(id);if(variant)await page.locator('#variant').selectOption(variant);
  const response=page.waitForResponse(r=>r.url().endsWith('/api/foundation/pipeline')&&r.request().method()==='POST');
  await page.locator('#run').click();const r=await response;assert.equal(r.status(),200);const data=await r.json();
  assert.equal(data.status,status);assert.equal(data.allocation.executions.length,executed);assert.equal(data.allocation.skipped.length,skipped);
  assert.equal(data.knowledge_graph,'snapshot_and_candidate_gate_applied');
  await page.waitForFunction(id=>document.querySelector('#status').textContent.includes(id),data.runId);
  assert.equal(await page.locator('#rows tr').count(),data.task_graph.nodes.length);
  await page.screenshot({path:path.join(output,`${id}-${variant||'nominal'}-${data.extraction.mode}.png`),fullPage:true});
  cases.push({id,variant,status,runId:data.runId,mode:data.extraction.mode});return data;
 }
 await run('case_030','all_true','success',3,0);
 await run('case_030','first_false','success',1,2);
 await run('case_028',null,'infeasible',0,0);
 await run('case_029',null,'needs_clarification',0,0);
 await run('case_046',null,'success',5,0);
 await page.locator('#mode').selectOption('llm');
 await run('case_020','shared','success',3,0);
 const downloadEvent=page.waitForEvent('download');await page.locator('#download').click();const dl=await downloadEvent;await dl.saveAs(path.join(output,'downloaded-result.json'));
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.screenshot({path:path.join(output,'mobile.png'),fullPage:true});
 assert.deepEqual(errors,[]);await writeFile(path.join(output,'summary.json'),JSON.stringify({cases,errors,downloadVerified:true,mobileOverflow:false},null,2));
 console.log(JSON.stringify({cases:cases.length,errors,output}));
}finally{await browser.close();}
