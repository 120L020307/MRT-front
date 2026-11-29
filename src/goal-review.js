const $=id=>document.getElementById(id);
const names={ground_inspect:'地面巡检',thermal_ground:'地面热成像',thermal_air:'空中热成像',light_delivery:'轻载配送',heavy_delivery:'重载配送'};
let current=null, confirmation=null, serial=0;
function node(tag,text,cls){const el=document.createElement(tag);el.textContent=text;if(cls)el.className=cls;return el;}
const loc=x=>typeof x==='string'?x:x?.zone;
function taskText(t){return `${names[t.kind]||t.kind} · ${loc(t.source)} → ${loc(t.destination)} · 工作量 ${t.work} · 载荷 ${t.payload} kg`;}
export function validateRecord(data){
  if(data?.schema!=='goal-review-record-v1'||!data.request||!data.result)throw Error('请选择业务方案核对记录。');
  const r=data.request;
  if(r.status!=='READY'||r.unknowns?.length)throw Error('这份需求仍有待补信息，不能确认计划。');
  if(!Array.isArray(r.goals)||!r.goals.length||r.goals.length>8)throw Error('目标列表不完整或超出本页范围。');
  const expected=new Map();
  for(const t of r.mandatory.tasks)expected.set(t.id,t);
  for(const g of r.goals){
    const selected=g.options.filter(o=>o.id===data.result.selected_choice[g.id]);
    if(selected.length!==1)throw Error('保存的选择未覆盖全部目标。');
    for(const t of selected[0].tasks){if(expected.has(t.id))throw Error('作业编号重复。');expected.set(t.id,t);}
  }
  const rows=data.result.timeline;
  if(!Array.isArray(rows)||rows.length!==expected.size||new Set(rows.map(x=>x.task_id)).size!==expected.size)throw Error('保存的安排与必做工作不一致。');
  for(const row of rows){
    if(!expected.has(row.task_id)||![row.start_tick,row.end_tick].every(Number.isFinite)||row.end_tick<row.start_tick)throw Error('保存的时间线不完整。');
  }
  return data;
}
function reset(){current=null;confirmation=null;$('goalContent').hidden=true;$('goalSavedPlan').hidden=true;$('goalAccept').checked=false;$('goalConfirm').disabled=true;$('goalDownload').disabled=true;}
function render(data){
  reset();current=validateRecord(data);const r=data.request;$('goalContent').hidden=false;
  $('goalSource').textContent=r.source_text;
  $('goalScope').textContent=`业务规程：${r.acceptance_spec.sop_id||r.acceptance_spec.id}。本例采用研究者声明的规程和模拟工作量，方式替代仅在该验收规范内成立。`;
  const required=$('goalRequirements');required.replaceChildren(node('h3','共同必做工作'));
  for(const t of r.mandatory.tasks)required.append(node('p',taskText(t)));
  if(!r.mandatory.tasks.length)required.append(node('p','没有另列的公共作业；以下目标均须完成。'));
  const goalLabels=Object.fromEntries(r.goals.map(g=>[g.id,`${g.zone}区目标`]));
  for(const [a,b]of r.dependencies)required.append(node('p',`${goalLabels[a]||a}完成后，才开始${goalLabels[b]||'配送作业'}。`));
  const cards=$('goalAlternatives');cards.replaceChildren();
  for(const g of r.goals){const card=node('article','', 'panel');card.append(node('h3',`${g.zone}区目标：获得温度复核记录`),node('p','以下方式允许任选一种；所选方式内的每一步都必须完成。'));
    for(const o of g.options){card.append(node('h4',o.tasks.map(t=>names[t.kind]||t.kind).join(' → ')));for(const t of o.tasks)card.append(node('p',taskText(t)));}
    cards.append(card);
  }
  $('goalStatus').textContent='已载入保存记录。请先核对业务要求，再查看该记录对应的计划。';
}
$('goalLoadExample').onclick=async()=>{const id=++serial;reset();$('goalStatus').textContent='正在读取保存的研究记录…';try{const res=await fetch('/goal-review-example.json');if(!res.ok)throw Error('案例文件暂不可用');const data=await res.json();if(id===serial)render(data);}catch(e){if(id===serial){reset();$('goalStatus').textContent=e.message;}}};
$('goalImport').onchange=async e=>{const id=++serial;reset();try{const f=e.target.files[0];if(!f)return;if(f.size>3e6)throw Error('记录超过3 MB，请导入精简核对记录。');const data=JSON.parse(await f.text());if(id===serial)render(data);}catch(err){if(id===serial){reset();$('goalStatus').textContent='无法载入：'+err.message;}}};
$('goalAccept').onchange=()=>{confirmation=null;$('goalSavedPlan').hidden=true;$('goalDownload').disabled=true;$('goalConfirm').disabled=!current||!$('goalAccept').checked;};
$('goalConfirm').onclick=()=>{if(!current||!$('goalAccept').checked)return;confirmation={confirmed_at:new Date().toISOString(),source_sha256:current.source_sha256,scope:'review_of_saved_plan_not_new_solve_or_execution'};
  const result=current.result,box=$('goalSavedPlan');box.replaceChildren(node('h3','该记录已计算的安排'),node('p',`总工期 ${(result.makespan_tick/100).toFixed(2)} 声明模拟秒。此处展示保存结果，未发起新的求解或执行。`));
  for(const g of current.request.goals){const o=g.options.find(o=>o.id===result.selected_choice[g.id]);box.append(node('p',`${g.zone}区采用：${o.tasks.map(t=>names[t.kind]||t.kind).join(' → ')}`));}
  const table=document.createElement('table');const head=document.createElement('tr');for(const h of ['作业','机器人','开始 / 秒','完成 / 秒'])head.append(node('th',h));table.append(head);
  for(const t of result.timeline){const tr=document.createElement('tr');for(const v of [t.task_id,t.robot_id,(t.start_tick/100).toFixed(2),(t.end_tick/100).toFixed(2)])tr.append(node('td',v));table.append(tr);}box.append(table);box.hidden=false;$('goalDownload').disabled=false;$('goalStatus').textContent='已确认该记录中的业务要求。下方为对应的保存计划。';};
$('goalDownload').onclick=()=>{if(!confirmation)return;const blob=new Blob([JSON.stringify({...current,confirmation},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='业务目标与计划核对.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
