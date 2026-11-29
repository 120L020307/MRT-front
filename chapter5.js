const $ = id => document.getElementById(id);
const labels = {completed:'已完成',running:'运行中',committed:'已派发未开工',pending:'未派发',
  completed_preserved:'完成结果保持',running_preserved:'运行作业保持',commitment_retained:'派发保持',
  commitment_cancelled:'派发取消',previously_undispatched:'原未派发'};
const outcomes = {FEASIBLE:'已生成可行计划',PROVEN_INFEASIBLE:'当前期限下已证明不可行',UNKNOWN:'预算内尚未确定',UNSUPPORTED:'执行中断超出支持范围'};
const policies = {GRADE_IMPACT:'分级与下游保护',GRADE_ONLY:'分级承诺保护',OLD:'最少撤销'};
let current = null, lastResult = null, busy = false, previewSerial = 0, languageInfo = null, draftId = null, eventDirty = false;
let workflowRecord=null,activationRecord=null,conditionalInfo=null;
const conditionalMode=()=>$('workflowMode').value==='conditional';
const observationNames={anomaly_detected:'发现异常',person_detected:'发现人员',road_passable:'通道可通行'};
const comparisons = new Map();

async function json(url, options) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) throw Error(data.error || data.message || `HTTP ${response.status}`);
  return data;
}
function esc(value) { return String(value ?? '').replace(/[&<>"']/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x])); }
function status(text, kind='') { $('status').textContent = text; $('status').className = `status ${kind}`; }
function kv(rows) { return `<div class="kv">${rows.map(([k,v])=>`<b>${esc(k)}</b><span>${esc(v)}</span>`).join('')}</div>`; }
function location(value) { return typeof value === 'string' ? value : value?.zone || '—'; }
function setBusy(value) {
  busy = value;
  for (const id of ['caseSelect','policy','tolerance','delay','scenario','previewBtn','taskInput','confirmedText','fillExample','prepareBtn','createBtn','eventBtn','eventTick','failedRobot','completionCap','workflowMode','activateBtn','downloadWorkflow','sendRecoveryBtn','exportRecoveryBtn']) { const field=$(id); if(field) field.disabled = value; }
  for(const field of document.querySelectorAll('.condition-result'))field.disabled=value;
  $('recoverBtn').disabled = value || !current || eventDirty;
  $('sendRecoveryBtn').disabled=value||!safeRecovery(lastResult);$('exportRecoveryBtn').disabled=value||!safeRecovery(lastResult);
  $('exportSimulationBtn').disabled = value || !current || !current.session_id;
}
function clearResult() {
  lastResult = null; $('downloadBtn').disabled = true; $('exportSimulationBtn').disabled = true; $('sendRecoveryBtn').disabled=true; $('exportRecoveryBtn').disabled=true;
  window.dispatchEvent(new CustomEvent('workbench-recovery',{detail:null}));
  for (const id of ['recoveryRows','recoverySummary','recoveryTimeline','policyComparison']) $(id).replaceChildren();
  $('json').textContent = '';
  $('resultScope').textContent = '当前快照尚未计算恢复。100刻度对应1模型时间单位。';
}
function timeline(tasks, element) {
  const end = Math.max(1,...tasks.map(t=>t.end_tick));
  const rows = new Map();
  for (const task of tasks) { if (!rows.has(task.robot_id)) rows.set(task.robot_id,[]); rows.get(task.robot_id).push(task); }
  element.innerHTML = `<div class="gantt">${[...rows.entries()].map(([robot,route])=>
    `<div class="gantt-row"><b>${esc(robot)}</b><div class="gantt-track">${route.map(t=>
      `<span class="gantt-task" style="left:${100*t.start_tick/end}%;width:${Math.max(.5,100*(t.end_tick-t.start_tick)/end)}%" title="${esc(t.task_id)} ${t.start_tick}—${t.end_tick}">${esc(t.task_id)}</span>`).join('')}</div></div>`).join('')}</div>`;
}
function renderPreview(data) {
  const isNew=Boolean(data.session_id);
  current = data; eventDirty=false; clearResult(); comparisons.clear(); $('policyComparison').replaceChildren();
  window.dispatchEvent(new CustomEvent('workbench-plan',{detail:data}));
  $('exportSimulationBtn').disabled = !data.session_id;
  $('eventPanel').hidden=!isNew;$('scenarioLabel').hidden=isNew;
  if(data.conditional_workflow){workflowRecord=data.conditional_workflow;renderWorkflow(workflowRecord,data.activation);}
  else resetWorkflow();
  $('source').innerHTML = kv([['案例',data.title],['输入来源',data.provenance.source_type],
    ['初始安排',isNew?'本次实时运行第三章算法生成':'保存的第三章调度结果'],['图谱来源','声明的能力与环境，未在线查询图谱'],['当前验证','计划展示与计算，不驱动机器人']]);
  $('graph').innerHTML = data.tasks.map(t=>`<div class="node ${esc(t.snapshot_status)}"><b>${esc(t.id)}</b><br>${esc(t.kind_label)}<br>${esc(location(t.source))} → ${esc(location(t.destination))}<br><small>${esc(labels[t.snapshot_status])} · 候选 ${t.eligible_robot_ids.length} 台</small></div>`).join('');
  $('edges').innerHTML = `<p><b>业务前序：</b>${data.precedence.map(([a,b])=>`<span class="tag">${esc(a)} → ${esc(b)}</span>`).join('') || '无'}</p>`;
  const language = data.language_input;
  $('languageDetails').hidden = !language;
  if (language) {
    $('description').textContent = language.original_text&&language.original_text!==language.description?`最初输入：\n${language.original_text}\n\n经你确认的任务要求：\n${language.description}`:language.description;
    $('evidence').innerHTML = kv([['原文与任务图核对',language.validation.valid?'通过':'未通过'],['证据完整',language.evidence.complete?'是':'否'],['图生成来源',isNew?'本次真实模型输出，经过第二章检查':'保存的模型实际输出，本次未调用模型']]) + `<details><summary>查看逐字段原文证据</summary><pre>${esc(JSON.stringify(language.evidence.facts,null,2))}</pre></details>`;
  }
  $('snapshot').innerHTML = kv([['故障时刻 / 刻度',data.snapshot.event_tick],['已完成',data.snapshot.completed.length],
    ['运行中',data.snapshot.fixed_locked.length],['已派发未开工',data.snapshot.committed_pending.length],
    ['未派发',data.snapshot.pending.length],['故障机器人',data.defaults.failed_robot_ids.join('、')],['恢复期限',data.defaults.cap_tick]]);
  $('robots').innerHTML = environmentMap(data) + data.robots.map(r=>`<span class="tag" title="${esc(Object.keys(r.skill_rates).join('、'))}">${esc(r.id)} · ${esc(r.kind)}</span>`).join('') +
    `<details><summary>查看环境与机器人能力</summary><p>道路节点：${Object.keys(data.environment.zones).map(esc).join('、')}；道路边：${data.environment.roads.length}。</p>${data.robots.map(r=>`<p><b>${esc(r.id)}</b> · 载荷 ${r.payload} · ${esc(Object.keys(r.skill_rates).join('、'))}</p>`).join('')}</details>`;
  $('initialSummary').innerHTML = kv([['任务与资源',`${data.tasks.length}项任务，${data.robots.length}台机器人`],['初始计划结束',data.initial_plan.makespan_tick],['时间基准','100刻度 = 1模型时间单位，未作物理标定']]);
  $('initialRows').innerHTML = data.tasks.map(t=>`<tr><td>${esc(t.id)} · ${esc(t.kind_label)}</td><td>${esc(t.original_robot_id)}</td><td>${esc(labels[t.snapshot_status])}</td><td>${t.initial.start_tick}</td><td>${t.initial.end_tick}</td></tr>`).join('');
  timeline(data.tasks.map(t=>({task_id:t.id,robot_id:t.original_robot_id,...t.initial})),$('timeline'));
  if(isNew){
    $('eventTick').value=data.snapshot.event_tick;$('eventTick').max=data.initial_plan.makespan_tick;
    $('completionCap').value=data.defaults.cap_tick;
    $('failedRobot').innerHTML=data.robots.map(r=>`<option value="${esc(r.id)}">${esc(r.id)}</option>`).join('');
    $('failedRobot').value=data.defaults.failed_robot_ids[0];$('eventNote').textContent=data.event_defaults.note;
  }
  status(`已载入${data.title}。任务图与原计划已核对，可以计算恢复。`,'good');
}
function environmentMap(data) {
  const points = Object.entries(data.environment.zones), xs=points.map(p=>p[1][0]), ys=points.map(p=>p[1][1]);
  const minx=Math.min(...xs),miny=Math.min(...ys),dx=Math.max(1,Math.max(...xs)-minx),dy=Math.max(1,Math.max(...ys)-miny);
  const p=xy=>[35+(xy[0]-minx)*370/dx,245-(xy[1]-miny)*205/dy];
  const lines=data.environment.roads.map(([a,b,w])=>{const u=p(data.environment.zones[a]),v=p(data.environment.zones[b]);return `<line x1="${u[0]}" y1="${u[1]}" x2="${v[0]}" y2="${v[1]}" stroke="#b6cbd6" stroke-width="3"/><text x="${(u[0]+v[0])/2}" y="${(u[1]+v[1])/2-5}" font-size="10" fill="#617887">${w}</text>`}).join('');
  const nodes=points.map(([name,xy])=>{const q=p(xy);return `<circle cx="${q[0]}" cy="${q[1]}" r="7" fill="#1b777e"/><text x="${q[0]+10}" y="${q[1]+3}" font-size="12">${esc(name)}</text>`}).join('');
  const actual=data.snapshot.resources.filter(r=>r.failed).map(r=>{const q=p(r.actual_position.xy);return `<circle cx="${q[0]}" cy="${q[1]}" r="12" fill="none" stroke="#c45335" stroke-width="3"/><text x="${q[0]-24}" y="${q[1]+26}" font-size="10" fill="#a13b24">${esc(data.robots[r.robot_index].id)}</text>`}).join('');
  return `<figure class="map"><svg viewBox="0 0 460 290" role="img" aria-label="道路节点及故障机器人位置">${lines}${nodes}${actual}</svg><figcaption>道路节点与故障位置 · 边标注为模型路程权重，坐标示意不代表物理地图。</figcaption></figure>`;
}
function renderComparison(data) {
  if (!data.display_plan || (!current.session_id&&$('scenario').value !== 'normal')) return;
  const key = JSON.stringify([data.system_case.problem_sha256,data.system_case.initial_plan_sha256,data.input.event_tick,
    data.input.cap_tick,data.input.tolerance_percent,data.input.delay_tick,data.input.failed_robot_ids]);
  if (comparisons.key !== key) { comparisons.clear(); comparisons.key = key; }
  comparisons.set(data.input.policy,data);
  $('policyComparison').innerHTML = `<h3>同一快照与参数下的已运行策略</h3><table><thead><tr><th>策略</th><th>时间违约</th><th>下游延迟</th><th>完成时刻</th><th>全部剩余任务改绑定</th></tr></thead><tbody>${[...comparisons.values()].map(r=>`<tr><td>${esc(policies[r.input.policy])}</td><td>${r.solver.commitment_metrics.time_violations}</td><td>${r.solver.commitment_metrics.downstream_delay_tick}</td><td>${r.solver.makespan_tick}</td><td>${r.solver.binding_changes}</td></tr>`).join('')}</tbody></table><p class="muted">仅比较实际返回的计划；并列点击属于同一快照的独立恢复分支。</p>`;
}
function renderRecovery(data) {
  lastResult = data; $('downloadBtn').disabled = false;
  const safe = safeRecovery(data);
  $('sendRecoveryBtn').disabled=!safe; $('exportRecoveryBtn').disabled=!safe;
  window.dispatchEvent(new CustomEvent('workbench-recovery',{detail:safe?{preview:current,recovery:data}:null}));
  $('recoveryGazeboStatus').textContent=safe?'快照边界通过：已完成任务保持，未开始任务按第四章真实恢复结果回放。':'尚无可行结果，或快照中存在在途、等待、作业中的任务；首版恢复回放暂不接入这些情形。';
  $('json').textContent = JSON.stringify({preview:current,recovery:data},null,2);
  const plan = data.display_plan, metrics = data.solver.commitment_metrics;
  $('resultScope').textContent = `${outcomes[data.status] || data.status}。当前故障：${data.input.failed_robot_ids.join('、')}；期限：${data.input.cap_tick}。运行编号：${data.run_id}。未执行机器人控制。`;
  if (!plan) {
    $('recoveryRows').replaceChildren(); $('recoveryTimeline').replaceChildren(); $('policyComparison').replaceChildren();
    $('recoverySummary').innerHTML = `<div class="metric"><b>${esc(outcomes[data.status]||data.status)}</b>本请求无恢复计划</div>`;
    return;
  }
  const summary = [['时间违约',metrics.time_violations],['L3 改派',metrics.repair_counts.L3],['L2 同机改序',metrics.repair_counts.L2],
    ['下游延迟 / 刻度',metrics.downstream_delay_tick],['完成时刻',data.solver.makespan_tick],['完整目标已证最优',data.solver.objective_optimal?'是':'否']];
  $('recoverySummary').innerHTML = summary.map(([k,v])=>`<div class="metric"><b>${esc(v)}</b>${esc(k)}</div>`).join('');
  timeline(plan.tasks,$('recoveryTimeline'));
  $('recoveryRows').innerHTML = plan.tasks.map(t=>{
    const c = t.commitment, change = t.start_tick-t.original_start_tick;
    return `<tr><td>${esc(t.task_id)}</td><td>${esc(t.original_robot_id)}</td><td>${esc(t.robot_id)}</td><td>${esc(labels[t.decision]||t.decision)}${c?` · ${esc(c.level)}`:''}</td><td class="${c&&!c.time_preserved?'warn':''}">${c?(c.time_preserved?'保持':`超诺 ${c.late_beyond_promise_tick}`):'不适用'}</td><td>${change>0?'+':''}${change}</td><td>${t.downstream_start_delay_tick??'不属后继集'}</td></tr>`;
  }).join('');
  renderComparison(data);
}
async function preview() {
  if (busy) return;
  const serial = ++previewSerial; current = null; clearResult(); setBusy(true);
  status('正在核对任务图和初始计划……');
  try { const d=await json(`/api/research/chapter5/preview?case_id=${encodeURIComponent($('caseSelect').value)}`); if(serial===previewSerial) renderPreview(d); }
  catch(e) { status(`案例载入失败：${e.message}`,'warn'); }
  finally { setBusy(false); }
}
async function recover() {
  if (!current || busy || eventDirty) return;
  const delay=Number($('delay').value);
  clearResult();
  if (!Number.isInteger(delay)||delay<0||delay>2000) { status('确认延迟须为0—2000的整数刻度。','warn');return; }
  setBusy(true); status('正在计算并核验恢复计划……');
  try {
    const isNew=Boolean(current.session_id);
    const body={...(isNew?eventRequest():{case_id:current.case_id}),policy:$('policy').value,tolerance_percent:Number($('tolerance').value),delay_tick:delay};
    if (!isNew&&$('scenario').value==='impossible') body.cap_tick=current.snapshot.event_tick;
    if (!isNew&&$('scenario').value==='unsupported') {
      const active=current.snapshot.resources.find(r=>r.locked_task!==null&&!r.failed);
      if(!active) throw Error('当前案例没有可用于此情形的执行中机器人。');
      body.failed_robot_ids=[current.robots[active.robot_index].id];
    }
    const d=await post(isNew?(current.conditional_workflow?'conditional/recover':'language/recover'):'recover',body);
    if(d.system_case.problem_sha256!==current.provenance.problem_sha256||d.system_case.initial_plan_sha256!==current.provenance.initial_plan_sha256) throw Error('返回案例与当前预览不一致。');
    renderRecovery(d); status(`${outcomes[d.status]||d.status}。记录已保存，运行编号：${d.run_id}`,d.status==='FEASIBLE'?'good':'warn');
  } catch(e) { clearResult();status(`本次恢复未完成：${e.message}`,'warn'); }
  finally { setBusy(false); }
}
function post(path,body){return json('/api/research/chapter5/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});}
function resetWorkflow(){workflowRecord=null;activationRecord=null;$('conditionalPanel').hidden=true;}
function clearPlanOnly(){
  current=null;clearResult();comparisons.clear();eventDirty=false;
  window.dispatchEvent(new CustomEvent('workbench-plan',{detail:null}));
  for(const id of ['source','graph','edges','snapshot','robots','initialSummary','initialRows','timeline'])$(id).replaceChildren();
  $('languageDetails').hidden=true;$('eventPanel').hidden=true;$('recoverBtn').disabled=true;
}
function clearPreview(){
  clearPlanOnly();resetWorkflow();
}
function renderWorkflow(workflow,activation){
  workflowRecord=workflow;activationRecord=activation;$('conditionalPanel').hidden=false;
  const states=activation?.task_states||{},names={active:'场景激活',skipped:'已跳过',waiting:'等待结果'};
  $('workflowGraph').innerHTML=`<div class="graph">${workflow.graph.tasks.map(t=>`<div class="node ${states[t.id]==='skipped'?'branch-skipped':states[t.id]==='waiting'?'branch-waiting':''}"><b>${esc(t.id)}</b><br>${esc(languageInfo?.kinds[t.kind]||t.kind)}<br>${esc(t.source)} → ${esc(t.destination)}<br>${esc(names[states[t.id]]||'待判断')}</div>`).join('')}</div><p><b>业务依赖：</b>${workflow.graph.precedence.map(e=>`<span class="tag">${esc(e.before)} → ${esc(e.after)}</span>`).join('')||'无'}</p><p><b>条件边：</b>${workflow.conditions.map(c=>`<span class="tag condition-edge">${esc(c.producer)} ─ ${esc(observationNames[c.field]||c.field)} = ${c.equals?'真':'假'} → ${esc(c.consumer)}</span>`).join('')}</p>`;
  const unique=[...new Map(workflow.conditions.map(c=>[c.producer+'.'+c.field,c])).values()];
  $('conditionInputs').innerHTML=unique.map((c,i)=>`<label>${esc(c.producer)} · ${esc(observationNames[c.field]||c.field)}<select class="condition-result" data-producer="${esc(c.producer)}" data-field="${esc(c.field)}"><option value="unknown">未知，等待结果</option><option value="true">真</option><option value="false">假</option></select></label>`).join('');
  for(const select of document.querySelectorAll('.condition-result')){
    const v=activation?.observations?.[select.dataset.producer]?.[select.dataset.field];select.value=v===true?'true':v===false?'false':'unknown';
    select.onchange=()=>{const values=[...document.querySelectorAll('.condition-result')].map(s=>s.value);clearPlanOnly();renderWorkflow(workflowRecord,null);[...document.querySelectorAll('.condition-result')].forEach((s,i)=>{s.value=values[i];});$('activationStatus').textContent='场景已修改，旧计划和判定已清除；请重新判断并调度。';};
  }
  $('activationStatus').textContent=activation?`激活 ${activation.active_task_ids.length} 项；跳过 ${activation.skipped_task_ids.length} 项；等待 ${activation.waiting_task_ids.length} 项。${activation.waiting_task_ids.length?'结果未确定，不生成完整计划。':'只对激活集合生成独立场景计划。'}`:'请选择场景结果。';
  $('activationTable').innerHTML=activation?`<table><thead><tr><th>任务</th><th>状态</th><th>理由</th></tr></thead><tbody>${workflow.graph.tasks.map(t=>`<tr><td>${esc(t.id)}</td><td>${esc(names[states[t.id]])}</td><td>${esc(activation.reasons[t.id])}</td></tr>`).join('')}</tbody></table>`:'';
}
async function activateWorkflow(){
  if(busy||!workflowRecord)return;
  const observations={};for(const field of document.querySelectorAll('.condition-result'))if(field.value!=='unknown'){
    observations[field.dataset.producer]??={};observations[field.dataset.producer][field.dataset.field]=field.value==='true';
  }
  clearPlanOnly();activationRecord=null;$('activationTable').replaceChildren();setBusy(true);status('正在判断条件并调度激活任务……');
  try{const d=await post('conditional/activate',{workflow_id:workflowRecord.workflow_id,observations});
    renderWorkflow(d.workflow,d.activation);
    if(d.status==='READY')renderPreview(d.preview);
    status(d.message,d.status==='READY'?'good':'warn');
  }catch(e){status(`场景处理失败：${e.message}`,'warn');}finally{setBusy(false);}
}
function feedback(data){
  const issues=[...(data.questions||[]),...(data.evidence?.problems||[]).map(p=>p.message||({ambiguous_work:'缺少或重复工作量',ambiguous_delivery:'配送起终点或载荷不明确',unsupported_inspection:'巡检地点或无货物说明不明确',source_constraints_cyclic:'先后关系形成循环',open_dependency_inventory:'请明确除此以外没有其他先后关系',no_supported_task_clauses:'需要先整理任务要求',unsupported_or_ambiguous_kind:'任务类型不明确'}[p.code]||p.code)),...(data.validation?.issues||[]).map(p=>`${p.path}：${p.message}`)];
  $('languageFeedback').innerHTML=`<p>${esc(data.message||({READY:'任务图通过核对，第三章新计划已生成。',DRAFT:'请核对整理稿后确认。',NEEDS_CLARIFICATION:'要求还不完整，请补充后重试。',MODEL_FAILED:'模型生成失败，没有使用固定图替代。'}[data.status]||data.status))}</p>${issues.length?`<ul>${issues.map(s=>`<li>${esc(s)}</li>`).join('')}</ul>`:''}`;
}
async function prepareLanguage(){
  if(busy)return;clearPreview();draftId=null;$('draftPanel').hidden=true;setBusy(true);status('正在整理新任务要求……');
  try{const d=await post(conditionalMode()?'conditional/prepare':'language/prepare',{text:$('taskInput').value});feedback(d);
    if(d.status==='DRAFT'){draftId=d.draft_id;$('confirmedText').value=d.normalized_text;$('draftPanel').hidden=false;status('请对照原文核对整理稿，再确认生成新计划。');}
    else status('新任务尚未进入调度，请查看补充提示。','warn');
  }catch(e){status(`任务整理失败：${e.message}`,'warn');}finally{setBusy(false);}
}
async function createLanguage(){
  if(busy)return;clearPreview();setBusy(true);status(conditionalMode()?'正在生成并核对完整条件任务图，暂不调度未确定分支……':'正在真实生成任务图、核对原文并运行第三章调度……');
  try{const d=await post(conditionalMode()?'conditional/create':'language/create',{text:$('confirmedText').value,confirmed:true,...(draftId?{draft_id:draftId}:{})});feedback(d);
    if(d.status==='READY'){renderPreview(d.preview);$('languageDetails').open=true;}
    else if(d.status==='WORKFLOW_READY'){renderWorkflow(d.workflow,d.activation);status(d.message,'good');}
    else status('任务图或要求未通过核对，未生成初始计划。','warn');
  }catch(e){status(`新任务生成失败：${e.message}`,'warn');}finally{setBusy(false);}
}
function eventRequest(){
  const event_tick=Number($('eventTick').value),cap_tick=Number($('completionCap').value);
  if(!Number.isInteger(event_tick)||event_tick<0||event_tick>current.initial_plan.makespan_tick)throw Error('故障刻度须为原计划范围内的非负整数。');
  if(!Number.isInteger(cap_tick)||cap_tick<event_tick)throw Error('完成上限须为不早于故障时刻的整数。');
  return {session_id:current.session_id,event_tick,cap_tick,failed_robot_ids:[$('failedRobot').value]};
}
async function updateEvent(){
  if(busy||!current?.session_id)return;
  let body;try{body=eventRequest();}catch(e){status(e.message,'warn');return;}
  clearResult();setBusy(true);status('正在根据本次新计划更新故障快照……');
  try{const d=await post(current.conditional_workflow?'conditional/preview':'language/preview',body);renderPreview(d);status(d.snapshot.status==='SUPPORTED'?'快照已更新，可以计算恢复。':'快照已更新：故障涉及执行中断，恢复将明确返回不支持。',d.snapshot.status==='SUPPORTED'?'good':'warn');}
  catch(e){eventDirty=true;status(`快照更新失败：${e.message}`,'warn');}finally{setBusy(false);}
}
function download() {
  if(!lastResult)return;
  const url=URL.createObjectURL(new Blob([JSON.stringify({preview:current,recovery:lastResult},null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download=`${lastResult.run_id}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function safeRecovery(data) {
  const snap=data?.preview?.snapshot;
  return Boolean(current?.session_id && data?.status==='FEASIBLE' && data.session_id===current.session_id &&
    data.display_plan && snap?.status==='SUPPORTED' && snap.pending.length>0 &&
    snap.fixed_locked.length===0 && snap.committed_pending.length===0 &&
    data.display_plan.tasks.every(t=>['completed_preserved','previously_undispatched'].includes(t.decision)));
}
function recoveryRequest() {
  if(!safeRecovery(lastResult)) throw Error('恢复快照尚有在途/等待/作业中的任务，或没有可行恢复结果');
  return {session_id:current.session_id,recovery_run_id:lastResult.run_id,source_schema:current.schema_version,
    expected_plan_sha256:current.provenance.initial_plan_sha256,expected_input:lastResult.input};
}
async function sendRecoveryPlan() {
  $('sendRecoveryBtn').disabled=true;
  try {
    const response=await fetch('http://127.0.0.1:8767/publish-recovery',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(recoveryRequest())});
    const value=await response.json();if(!response.ok)throw Error(value.error||'发送失败');
    $('recoveryGazeboStatus').textContent=`已核验并排队：${value.completed_tasks.length}项历史完成保持，${value.tasks.length}项剩余任务。Ubuntu使用原启动命令。`;
    window.dispatchEvent(new CustomEvent('workbench-execution-refresh'));
  } catch(e) { $('recoveryGazeboStatus').textContent='恢复计划未发送：'+e.message; }
  finally { $('sendRecoveryBtn').disabled=busy||!safeRecovery(lastResult); }
}
async function exportRecoveryPlan() {
  try {
    const response=await fetch('http://127.0.0.1:8767/export-recovery',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(recoveryRequest())});
    const raw=await response.text();if(!response.ok)throw Error(JSON.parse(raw).error||'导出失败');
    const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download=`gazebo-recovery-${lastResult.run_id}.json`;a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    $('recoveryGazeboStatus').textContent='后端原始恢复计划已导出，保留原计划、故障快照、真实耗时及恢复结果摘要。';
  } catch(e) { $('recoveryGazeboStatus').textContent='未导出：'+e.message; }
}

async function exportSimulation() {
  if (!current?.session_id || !current.initial_plan?.ledger) return;
  try {
    const response=await fetch('http://127.0.0.1:8767/export',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({session_id:current.session_id,source_schema:current.schema_version,
        expected_plan_sha256:current.provenance.initial_plan_sha256})
    });
    const raw=await response.text();
    if(!response.ok) throw Error(JSON.parse(raw).error||'导出失败');
    // Preserve the server JSON bytes: re-stringifying in JavaScript changes
    // floating-point spellings and would invalidate the research plan hash.
    const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;
    link.download=`gazebo-plan-${current.session_id}.json`;link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    status('已导出当前初始计划原始文件，计划摘要保持一致。','good');
  } catch(e) { status('计划未导出：'+e.message,'warn'); }
}

async function init() {
  setBusy(true);
  $('previewBtn').onclick=preview;$('recoverBtn').onclick=recover;$('downloadBtn').onclick=download;$('exportSimulationBtn').onclick=exportSimulation;$('sendRecoveryBtn').onclick=sendRecoveryPlan;$('exportRecoveryBtn').onclick=exportRecoveryPlan;
  $('caseSelect').onchange=preview;
  $('prepareBtn').onclick=prepareLanguage;$('createBtn').onclick=createLanguage;$('eventBtn').onclick=updateEvent;
  $('activateBtn').onclick=activateWorkflow;
  $('downloadWorkflow').onclick=()=>{if(!workflowRecord)return;const url=URL.createObjectURL(new Blob([JSON.stringify({workflow:workflowRecord,activation:activationRecord,preview:current,recovery:lastResult},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`conditional-${workflowRecord.workflow_id}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  $('workflowMode').onchange=()=>{clearPreview();draftId=null;$('draftPanel').hidden=true;$('createBtn').textContent=conditionalMode()?'2 确认要求，生成完整条件任务图':'2 确认要求，生成任务图与初始计划';$('languageFeedback').textContent='流程已切换，请核对输入并重新整理。';};
  $('fillExample').onclick=()=>{$('taskInput').value=conditionalMode()?(conditionalInfo?.example||''):(languageInfo?.free_example||'');draftId=null;$('draftPanel').hidden=true;clearPreview();$('languageFeedback').textContent='可直接改动这段文字后整理；不会读取已保存案例。';};
  $('taskInput').oninput=()=>{draftId=null;$('draftPanel').hidden=true;clearPreview();};
  $('confirmedText').oninput=clearPreview;
  for(const id of ['eventTick','failedRobot','completionCap'])$(id).oninput=()=>{if(current?.session_id){eventDirty=true;clearResult();$('recoverBtn').disabled=true;status('故障设置已修改，请先更新故障快照。');}};
  try{languageInfo=await json('/api/research/chapter5/language/info');$('languageHealth').textContent=languageInfo.model_configured?'模型已配置：可以输入新任务，实时生成任务图与初始调度。':'模型尚未配置，新任务不能生成；保存案例仍可使用。';}
  catch(e){$('languageHealth').textContent=`新任务服务未就绪：${e.message}`;}
  try{conditionalInfo=await json('/api/research/chapter5/conditional/info');}catch(e){$('languageFeedback').textContent=`条件服务暂不可用：${e.message}`;}
  try {
    const d=await json('/api/research/chapter5/cases');$('caseSelect').innerHTML=d.cases.map(c=>`<option value="${esc(c.case_id)}">${esc(c.title)} · ${c.task_count}任务</option>`).join('');
    const params=new URLSearchParams(window.location.search),session=params.get('session_id');
    if(session){
      const conditional=params.get('workflow')==='conditional';$('workflowMode').value=conditional?'conditional':'static';
      const event={session_id:session};
      if(params.has('event_tick'))event.event_tick=Number(params.get('event_tick'));
      if(params.has('failed_robot'))event.failed_robot_ids=[params.get('failed_robot')];
      const saved=await post(conditional?'conditional/preview':'language/preview',event);
      renderPreview(saved);$('taskInput').value=saved.language_input.original_text||saved.language_input.description;
      if(params.has('recovery_run_id')){
        const response=await fetch('http://127.0.0.1:8767/recovery-record',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({session_id:session,recovery_run_id:params.get('recovery_run_id'),source_schema:saved.schema_version})});
        const recovery=await response.json();if(!response.ok)throw Error(recovery.error||'恢复记录不可用');
        if(recovery.preview.provenance.initial_plan_sha256!==saved.provenance.initial_plan_sha256)throw Error('恢复记录与页面原计划不同');
        renderPreview(recovery.preview);renderRecovery(recovery);
        $('policy').value=recovery.input.policy;$('tolerance').value=String(recovery.input.tolerance_percent);$('delay').value=String(recovery.input.delay_tick);
      }
    } else {setBusy(false);await preview();}
  }
  catch(e) { status(`案例目录读取失败：${e.message}`,'warn'); }
  finally {setBusy(false);}
}
window.addEventListener('DOMContentLoaded',init);
