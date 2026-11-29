const bridge='http://127.0.0.1:8767';
const $=id=>document.getElementById(id);
let plan=null,receipt=null,sending=false,recoverySelected=false;
const names={IDLE:'尚未发送计划',QUEUED:'计划已发送，等待 Ubuntu 启动',RUNNING:'Ubuntu 正在回放计划',COMPLETED:'激活任务已完成，已收到全部任务回执',FAILED:'执行已停止或失败',CANCELLED:'等待计划已撤回，可切换场景后重新发送'};
const states={pending:'未开始',travelling:'前往任务地点',waiting:'等待前序完成',working:'作业 / 配送中',completed:'已完成',skipped:'已跳过（未执行）',completed_preserved:'历史已完成保持（本轮不执行）'};
function text(value){return String(value??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));}
async function call(path,body){
  const response=await fetch(bridge+path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(12000)});
  const result=await response.json();if(!response.ok)throw Error(result.error||'连接服务拒绝请求');return result;
}
function button(){
  $('sendGazeboBtn').disabled=sending||!plan?.session_id||recoverySelected;
  $('sendGazeboBtn').textContent=recoverySelected?'已选择恢复结果，请用上方恢复发送按钮':'发送当前计划到 Gazebo';
  $('gazeboModeHint').textContent=recoverySelected?'当前展示恢复结果：请点击第四节“发送恢复计划到 Gazebo”，Ubuntu运行 bash scripts/start_recovery_execution.sh。':
    '本按钮发送从刻度0开始的初始计划。相同地点的巡检/搜索在作业阶段保持原地，不会持续移动。';
}
window.addEventListener('workbench-recovery',e=>{recoverySelected=Boolean(e.detail);button();});
window.addEventListener('workbench-plan',e=>{plan=e.detail;button();render(receipt);history();});
function render(data){
  if(!data)return;
  receipt=data;
  const same=plan?.session_id===data.session_id;
  $('gazeboStatus').textContent=(names[data.status]||data.status)+(data.error?'：'+data.error:'')+
    (data.status==='RUNNING'&&Date.now()/1000-data.updated_at>15?'；回执暂未更新，请检查 Ubuntu 终端。':'');
  $('gazeboRun').textContent=data.run_id?`运行 ${data.run_id} · 会话 ${data.session_id} · ${same?'与当前页面计划一致':'属于另一份计划，未套用到当前任务'} · 已确认位姿更新 ${data.acknowledged_poses} 次 · 预计展示至少 ${data.expected_display_seconds} 秒`:'';
  const all=[...(data.tasks||[]),...(data.skipped_tasks||[]),...(data.completed_tasks||[])].sort((a,b)=>a.task_id.localeCompare(b.task_id,undefined,{numeric:true}));
  $('gazeboTasks').innerHTML=all.length?`<div class="table-wrap"><table><thead><tr><th>任务</th><th>机器人</th><th>起点 → 终点</th><th>仿真回执状态</th></tr></thead><tbody>${all.map(t=>`<tr data-task-id="${text(t.task_id)}" data-state="${text(t.status)}"><td>${text(t.task_id)}</td><td>${text(t.robot_id||'未分配')}</td><td>${text(t.source)} → ${text(t.destination)}</td><td title="${text(t.reason||'')}">${text(states[t.status]||t.status)}</td></tr>`).join('')}</tbody></table></div>`:'';
  $('gazeboScenario').textContent=data.recovery?`第四章恢复快照回放 · 事件刻度 ${data.event_tick} · 故障机器人 ${(data.failed_robot_ids||[]).join('、')} · 历史完成保持 ${data.completed_tasks.length} 项；本轮完成 ${data.tasks.filter(t=>t.status==='completed').length}/${data.tasks.length} 项。历史完成来自原模型快照，本轮没有重新执行；此处不是在线故障续跑。改派：${(data.binding_changes||[]).map(t=>t.task_id+' '+t.original_robot_id+' → '+t.robot_id).join('；')||'无'}。`:
    data.workflow_id?`场景为用户声明：${JSON.stringify(data.scenario_observations)}。完整图 ${data.full_task_count} 项；本轮完成 ${(data.tasks||[]).filter(t=>t.status==='completed').length}/${data.tasks.length} 项；跳过 ${(data.skipped_tasks||[]).length} 项。跳过不计作完成。`:'';
  $('cancelGazeboBtn').disabled=data.status!=='QUEUED';
  $('downloadGazeboBtn').disabled=!data.run_id;
}
async function history(){
  const wid=plan?.conditional_workflow?.workflow_id;
  if(!wid){$('gazeboHistory').replaceChildren();return;}
  try{
    const d=await call('/history?workflow_id='+encodeURIComponent(wid));
    $('gazeboHistory').innerHTML=`<h3>同一条件图的场景运行记录</h3><p>每一行是独立的一次回放，不代表在线切换条件。仅 COMPLETED 表示已完成。</p><div class="table-wrap"><table><thead><tr><th>声明场景</th><th>状态</th><th>完成 / 激活</th><th>跳过</th><th>运行编号</th></tr></thead><tbody>${d.runs.map(r=>`<tr><td>${text(JSON.stringify(r.scenario_observations))}</td><td>${text(names[r.status]||r.status)}</td><td>${r.tasks.filter(t=>t.status==='completed').length}/${r.tasks.length}</td><td>${(r.skipped_tasks||[]).map(t=>text(t.task_id)).join('、')||'无'}</td><td>${text(r.run_id)}</td></tr>`).join('')}</tbody></table></div>`;
  }catch(e){$('gazeboHistory').textContent='场景记录暂不可用：'+e.message;}
}
async function refresh(){try{render(await call('/status'));await history();}catch(e){$('gazeboStatus').textContent='连接服务尚未启动或不可达；规划功能可继续使用。';}}
$('sendGazeboBtn').onclick=async()=>{
  if(!plan?.session_id||sending||recoverySelected)return;
  if($('createBtn').disabled){$('gazeboStatus').textContent='请等待当前规划操作完成。';return;}
  sending=true;button();
  try{render(await call('/publish',{session_id:plan.session_id,source_schema:plan.schema_version,expected_plan_sha256:plan.provenance.initial_plan_sha256}));}
  catch(e){$('gazeboStatus').textContent='未发送：'+e.message;}
  finally{sending=false;button();}
};
$('refreshGazeboBtn').onclick=refresh;
window.addEventListener('workbench-execution-refresh',refresh);
$('cancelGazeboBtn').onclick=async()=>{
  if(receipt?.status!=='QUEUED')return;
  try{render(await call('/cancel',{run_id:receipt.run_id}));await history();}
  catch(e){$('gazeboStatus').textContent='未撤回：'+e.message;}
};
$('downloadGazeboBtn').onclick=()=>{
  if(!receipt?.run_id)return;
  const url=URL.createObjectURL(new Blob([JSON.stringify(receipt,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download=receipt.run_id+'-receipt.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
refresh();setInterval(refresh,2000);
