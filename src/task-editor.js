import { EditorState, checkGraph, readDocument, clone } from './task-editor-state.js';
import { examples } from './task-editor-examples.js';
import { mountExecution } from './task-editor-execution.js';
import { mountGazebo } from './task-editor-gazebo.js';
const $ = id => document.getElementById(id), state = new EditorState();
const DRAFT = 'mrt-task-editor-draft-v1';
let catalog = null, selection = null, connectFrom = null, zoom = 1, drag = null, pendingParameters = false;
let execution = null;
let gazebo = null;
state.metadata = {id:`draft-${crypto.randomUUID()}`,origin:'manual'};
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const label = kind => catalog?.kinds.find(k => k.id === kind)?.label ?? kind;
const say = (message, bad = false) => { $('notice').textContent = message; $('notice').classList.toggle('error', bad); };
const position = id => state.layout[id] ?? { x: 70, y: 70 };
function draft() { try { localStorage.setItem(DRAFT, JSON.stringify(state.document())); $('draft-status').textContent = '已自动保存本地草稿'; } catch { $('draft-status').textContent = '本地保存不可用，请保存 JSON'; } }
function edit(mutator) {
  const doc = state.snapshot(); mutator(doc); state.apply(doc);
  draft(); render();
}
function nextId(prefix, items) { let i = 1; while (items.some(n => n.id === `${prefix}${i}`)) i++; return `${prefix}${i}`; }
function addNode(kind, at) {
  if (!catalog) return say('任务库尚未连接，请稍后重试。', true);
  if (state.graph.nodes.length >= catalog.limits.max_nodes) return say('已达到当前作业数量上限。', true);
  const id = nextId('T', state.graph.nodes), place = catalog.locations.find(l => l.id === 'A')?.id ?? catalog.locations[0].id, delivery = catalog.kinds.find(k=>k.id===kind)?.delivery;
  edit(doc => { doc.graph.nodes.push({ id, kind, source: place, destination: delivery ? catalog.locations.find(l=>l.id!==place)?.id ?? place : place, work: 1, payload: delivery ? 1 : 0 }); doc.layout[id] = at ?? { x: 65 + (doc.graph.nodes.length - 1) % 3 * 245, y: 60 + Math.floor((doc.graph.nodes.length - 1) / 3) * 145 }; });
  selection = { type: 'node', id }; render(); say(`已添加${label(kind)}，可在右侧调整参数。`);
}
function addEdge(source, target) {
  const doc = state.snapshot(); doc.graph.edges.push({ id: nextId('E', doc.graph.edges), source, target });
  const errors = checkGraph(doc.graph, catalog); if (errors.length) return say(errors.join(' '), true);
  state.apply(doc); connectFrom = null; draft(); render(); say('已添加先后关系。');
}
function removeSelection() {
  if (!selection) return;
  const selected = selection;
  edit(doc => { if (selected.type === 'node') { doc.graph.nodes = doc.graph.nodes.filter(n => n.id !== selected.id); doc.graph.edges = doc.graph.edges.filter(e => e.source !== selected.id && e.target !== selected.id); delete doc.layout[selected.id]; } else doc.graph.edges = doc.graph.edges.filter(e => e.id !== selected.id); });
  selection = null; connectFrom = null; render(); say('已删除，相关连线已同步清理。');
}
function render() {
  pendingParameters = false;
  $('save').disabled = false;
  $('undo').disabled = !state.past.length; $('redo').disabled = !state.future.length;
  $('graph-count').textContent = `${state.graph.nodes.length} 个作业 · ${state.graph.edges.length} 条关系`;
  $('empty').hidden = state.graph.nodes.length > 0;
  $('nodes').innerHTML = state.graph.nodes.map(n => { const p = position(n.id), selected = selection?.type === 'node' && selection.id === n.id; return `<g class="task-node ${selected ? 'selected' : ''} ${connectFrom === n.id ? 'linking' : ''}" data-node="${esc(n.id)}" transform="translate(${p.x},${p.y})" tabindex="0" role="button" aria-label="${esc(n.id)} ${esc(label(n.kind))}"><rect class="node-card" width="200" height="94" rx="12"/><rect class="node-accent" width="5" height="70" y="12" rx="2"/><text class="node-id" x="18" y="24">${esc(n.id)}</text><text class="node-title" x="18" y="48">${esc(label(n.kind))}</text><text class="node-detail" x="18" y="73">${esc(n.source)} → ${esc(n.destination)} · 工作量 ${esc(n.work)}</text><circle class="port input" data-port="input" cx="0" cy="47" r="7"/><circle class="port output" data-port="output" cx="200" cy="47" r="7"/></g>`; }).join('');
  $('edges').innerHTML = state.graph.edges.map(e => { const a = position(e.source), b = position(e.target); const path = `M ${a.x + 200} ${a.y + 47} C ${a.x + 260} ${a.y + 47}, ${b.x - 60} ${b.y + 47}, ${b.x} ${b.y + 47}`; return `<g data-edge="${esc(e.id)}" class="task-edge ${selection?.type === 'edge' && selection.id === e.id ? 'selected' : ''}" tabindex="0" role="button" aria-label="${esc(e.source)} 先于 ${esc(e.target)}"><path class="edge-hit" d="${path}"/><path class="edge-line" d="${path}" marker-end="url(#arrow)"/></g>`; }).join('');
  renderInspector();
  for (const id of ['edge-source', 'edge-target']) { const old = $(id).value; $(id).innerHTML = '<option value="">选择作业</option>' + state.graph.nodes.map(n => `<option value="${esc(n.id)}">${esc(n.id)} · ${esc(label(n.kind))}</option>`).join(''); $(id).value = state.graph.nodes.some(n => n.id === old) ? old : ''; }
  const valid = state.validation?.valid === true;
  $('plan').disabled = !valid || !state.graph.nodes.length;
  $('validate').disabled = !catalog || !state.graph.nodes.length;
  $('validation-badge').textContent = valid ? '检查通过' : state.validation ? '需要调整' : '待校验';
  $('validation-badge').className = `badge ${valid ? 'good' : ''}`;
  $('validation').innerHTML = state.validation ? issueHtml(state.validation) : '任务内容变更后需要重新校验。';
  $('plan-badge').textContent = state.stale ? '已过期 · 请重新生成' : state.plan ? '计划已生成' : '暂无计划';
  $('plan-badge').className = `badge ${state.stale ? 'warn' : state.plan ? 'good' : ''}`;
  $('plan-result').innerHTML = state.stale ? '<p class="stale">任务内容已更改，旧计划已停用。请重新校验并生成分配。</p>' : state.plan ? planHtml(state.plan) : '校验通过后可生成计划。';
  $('plan').disabled = !state.validation?.valid || !catalog;
  execution?.refresh();
  gazebo?.refresh();
}
function renderInspector() {
  const node = selection?.type === 'node' && state.graph.nodes.find(n => n.id === selection.id);
  const edge = selection?.type === 'edge' && state.graph.edges.find(e => e.id === selection.id);
  $('selection-label').textContent = node?.id ?? edge?.id ?? '未选择';
  if (edge) { $('inspector').innerHTML = `<p class="selected-edge">${esc(edge.source)} → ${esc(edge.target)}</p><p>前置作业完成后，后续作业才能开始。</p><button class="danger" data-delete>删除这条关系</button>`; return; }
  if (!node) { $('inspector').innerHTML = '<p class="muted inspector-empty">选择一个作业调整参数，或选择连线修改关系。</p>'; return; }
  const opts = (items, value) => items.map(i => `<option value="${esc(i.id)}" ${i.id === value ? 'selected' : ''}>${esc(i.label ?? i.id)}</option>`).join('');
  $('inspector').innerHTML = `<form id="parameters"><label>任务类型<select name="kind">${opts(catalog?.kinds ?? [{id:node.kind}], node.kind)}</select></label><div class="field-pair"><label>起点<select name="source">${opts(catalog?.locations ?? [{id:node.source}], node.source)}</select></label><label>终点<select name="destination">${opts(catalog?.locations ?? [{id:node.destination}], node.destination)}</select></label></div><label>工作量<input name="work" type="number" min="0.01" step="any" value="${esc(node.work)}" required></label><label>载荷（kg）<input name="payload" type="number" min="0" step="any" value="${esc(node.payload)}" required></label><p class="field-note">工作量使用任务库定义的模型单位。</p><button type="submit">应用参数</button></form><button class="danger delete-node" data-delete>删除作业及连线</button>`;
}
function issueHtml(report) { const issues = report.issues ?? []; return issues.length ? `<ul class="issues">${issues.map(i => `<li>${esc(i.message ?? i)}${i.node_id ? ` <small>${esc(i.node_id)}</small>` : ''}</li>`).join('')}</ul>` : report.valid ? '<p class="pass">参数、地点与先后关系检查通过。</p>' : '<p>任务尚未通过检查，请调整后重试。</p>'; }
function planHtml(data) { const scale = data.time_basis?.ticks_per_model_unit ?? 100, rows = data.plan?.rows ?? []; return `<p class="plan-summary">预计总时长 <strong>${((data.plan?.makespan_tick ?? 0) / scale).toFixed(2)}</strong> 模型时间单位</p><div class="table-scroll"><table><thead><tr><th>作业</th><th>机器人</th><th>开始</th><th>完成</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r.node_id)}</td><td>${esc(r.robot_id)}</td><td>${(r.start_tick / scale).toFixed(2)}</td><td>${(r.end_tick / scale).toFixed(2)}</td></tr>`).join('')}</tbody></table></div><p class="field-note">仅规划，未派发、未执行机器人任务。</p>`; }
async function api(path, body) { const response = await fetch(`/api/task-editor/${path}`, body ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)} : {}); let data; try {data = await response.json();} catch {throw new Error('服务返回了无法读取的内容。');} if (!response.ok) throw new Error(data.message ?? data.error?.message ?? data.error ?? `服务暂不可用（${response.status}）`); return data; }
function envelope() { if(!state.metadata.id)state.metadata.id=`draft-${crypto.randomUUID()}`; return { graph: clone(state.graph), draft: { id: state.metadata.id, revision: state.revision, origin: state.metadata.origin ?? 'manual', ...(state.metadata.generated_draft_id ? {generated_draft_id:state.metadata.generated_draft_id} : {}), ...(state.metadata.source_text ? {source_text:state.metadata.source_text} : {}) } }; }
async function validateAndPlan(planning) {
  if(pendingParameters) return say('请先应用右侧正在编辑的参数。',true);
  const local = checkGraph(state.graph, catalog); if (local.length || !state.graph.nodes.length) return say(local.join(' ') || '请先添加作业。', true);
  const token = state.token(), payload = envelope(); say(planning ? '正在生成机器人分配…' : '正在检查任务图…');
  try { const data = await api(planning ? 'plan' : 'validate', { ...payload, ...(planning && state.validation?.graph_hash ? { expected_graph_hash: state.validation.graph_hash } : {}) });
    if (!state.accepts(token)) return say('任务已更新，已忽略旧版本响应。请重新校验。');
    if (planning) { state.validation = data.validation; if (data.status === 'READY' && data.plan) { state.plan = data; state.stale = false; say('分配计划已生成，可查看预计时刻。尚未执行任务。'); } else say('任务未通过检查，尚未生成计划。', true); }
    else { state.validation = data; say(data.valid ? '任务检查通过，可以生成分配计划。' : '请根据检查结果调整任务。', !data.valid); }
    render();
  } catch (error) { if (state.accepts(token)) say(`服务请求未完成：${error.message}`, true); }
}
async function generate() {
  const text = $('description').value.trim(); if (!text) return say('请先描述需要完成的任务。', true);
  if (!catalog) return say('请先等待任务库连接成功。', true);
  const token = state.token(), mode = $('generate-mode')?.value ?? 'auto'; $('generate').disabled = true; say(mode === 'static_dag' ? '正在调用语言模型生成静态 DAG 草稿…' : '正在调用语言模型与分层意图编译器生成草稿…');
  try { const data = await api('generate', {text,mode,draft:{id:'language-draft',revision:state.revision,origin:'model',source_text:text}});
    if (!state.accepts(token)) return say('编辑期间任务已改变，生成结果未覆盖当前草稿。请重新生成。');
    const questions = data.questions ?? [];
    if (data.status !== 'DRAFT' || !data.graph) { $('generation-note').textContent = questions.map(q => typeof q === 'string' ? q : q.message ?? JSON.stringify(q)).join('；') || '模型未生成可编辑草稿，请补充描述后重试。'; say(data.status === 'NEEDS_CLARIFICATION' ? '请补充说明后再次生成。' : '模型生成未完成，当前任务保持原样。', true); return; }
    const doc = readDocument(data.graph, catalog); doc.metadata = {id:data.draft.id,generated_draft_id:data.draft.id,origin:'model',source_text:text,original_graph_hash:data.graph_hash,model_original:clone(data.graph),model:clone(data.model ?? {}),manually_edited:false};
    state.apply(doc,true,'load'); selection = null; autoLayout(); draft(); render();
    const hs = data.hierarchical_summary;
    if (hs) {
      const reuseInfo = hs.reused_merges?.length ? ` · 合并复用 ${hs.reused_merges.length} 组` : '';
      $('generation-note').textContent = `已通过分层意图编译与联合择优生成草稿（业务目录 ${hs.catalog} · 展开 ${hs.member_count} 个备选方案，择优选取 ${hs.selected_member_id}${reuseInfo} · 共 ${hs.physical_task_count} 项物理作业 · 联合预估 ${hs.estimated_makespan_s} s）。请核对下方任务图，再校验与规划。`;
    } else {
      $('generation-note').textContent = `已生成草稿${data.model?.new_model_call ? ' · 来自本次真实模型调用' : ''}。请检查参数和顺序，再校验与规划。`;
    }
    say('语言任务已进入编辑器，尚未规划或执行。');
  } catch (error) { if (state.accepts(token)) say(`生成未完成：${error.message}。当前草稿已保留。`, true); }
  finally { $('generate').disabled = !catalog; }
}
function autoLayout() { const doc = state.snapshot(), ranks = new Map(doc.graph.nodes.map(n => [n.id,0])); for(let i=0;i<doc.graph.nodes.length;i++) for(const edge of doc.graph.edges) ranks.set(edge.target, Math.max(ranks.get(edge.target), ranks.get(edge.source)+1)); const counts = {}; for(const n of doc.graph.nodes) {const rank = ranks.get(n.id); doc.layout[n.id] = {x:65+rank*260,y:55+(counts[rank] ?? 0)*135}; counts[rank]=(counts[rank]??0)+1;} state.apply(doc); draft(); render(); fit(); }
function setZoom(value) { zoom = Math.max(.25,Math.min(2,value)); $('viewport').setAttribute('transform',`scale(${zoom})`); $('zoom-label').textContent = `${Math.round(zoom*100)}%`; }
function fit() { const positions=state.graph.nodes.map(n=>position(n.id)); const width=Math.max(900,...positions.map(p=>p.x+235)),height=Math.max(500,...positions.map(p=>p.y+130)); const box=$('canvas').viewBox.baseVal; setZoom(Math.min(box.width/width,box.height/height,1)); }
function point(event) { const p = new DOMPoint(event.clientX,event.clientY).matrixTransform($('canvas').getScreenCTM().inverse()); return {x:p.x/zoom,y:p.y/zoom}; }
$('canvas').addEventListener('pointerdown', event => { const node=event.target.closest('[data-node]'), edge=event.target.closest('[data-edge]'); if (node) { const id=node.dataset.node, port=event.target.dataset.port; if(port==='output') {connectFrom=id; say(`已选择 ${id}，请点后续作业的左侧圆点。`); render(); return;} if(port==='input' && connectFrom) return addEdge(connectFrom,id); selection={type:'node',id}; const p=point(event), pos=position(id); drag={id,start:p,pos:clone(pos),snapshot:state.snapshot(),moved:false}; $('canvas').setPointerCapture(event.pointerId); render(); } else if(edge) {selection={type:'edge',id:edge.dataset.edge}; render();} else {selection=null;connectFrom=null;render();} });
$('canvas').addEventListener('pointermove', event => { if(!drag) return; const p=point(event); if(Math.abs(p.x-drag.start.x)+Math.abs(p.y-drag.start.y)>3) drag.moved=true; if(drag.moved) {state.layout[drag.id]={x:Math.max(12,p.x-drag.start.x+drag.pos.x),y:Math.max(12,p.y-drag.start.y+drag.pos.y)}; render();} });
$('canvas').addEventListener('pointerup',()=>{if(drag?.moved) {state.past.push(drag.snapshot);state.future=[];draft();render();}drag=null;});
$('canvas').addEventListener('pointercancel',()=>{if(drag) state.layout=drag.snapshot.layout;drag=null;render();});
$('canvas').addEventListener('keydown',event=>{const node=event.target.closest('[data-node]'),edge=event.target.closest('[data-edge]');if(event.key==='Enter'&&(node||edge)){selection=node?{type:'node',id:node.dataset.node}:{type:'edge',id:edge.dataset.edge};render();$('inspector').querySelector('select,button')?.focus();}});
$('canvas-wrap').addEventListener('dragover',e=>{e.preventDefault();});
$('canvas-wrap').addEventListener('drop',e=>{e.preventDefault();const kind=e.dataTransfer.getData('application/task-kind');if(catalog?.kinds.some(k=>k.id===kind))addNode(kind,point(e));});
$('catalog').addEventListener('click',e=>{const card=e.target.closest('[data-kind]');if(card)addNode(card.dataset.kind);});
$('catalog').addEventListener('dragstart',e=>{const card=e.target.closest('[data-kind]');if(card)e.dataTransfer.setData('application/task-kind',card.dataset.kind);});
$('inspector').addEventListener('click',e=>{if(e.target.closest('[data-delete]'))removeSelection();});
$('inspector').addEventListener('input',event=>{if(!event.target.closest('#parameters'))return;if(!pendingParameters){pendingParameters=true;state.revision++;state.validation=null;state.stale=Boolean(state.plan);} $('save').disabled=true;$('plan').disabled=true;$('validation-badge').textContent='参数待应用';$('validation').textContent='请先应用右侧参数，再重新校验。';if(state.plan){$('plan-badge').textContent='已过期 · 请重新生成';$('plan-result').innerHTML='<p class="stale">作业参数正在修改，旧计划已停用。</p>';}say('参数已修改，请点击“应用参数”确认。');});
$('inspector').addEventListener('submit',e=>{e.preventDefault();const node=state.graph.nodes.find(n=>n.id===selection?.id);if(!node)return;const f=new FormData(e.target),updated={...node,kind:f.get('kind'),source:f.get('source'),destination:f.get('destination'),work:Number(f.get('work')),payload:Number(f.get('payload'))};const graph=clone(state.graph);graph.nodes[graph.nodes.findIndex(n=>n.id===node.id)]=updated;const errors=checkGraph(graph,catalog);if(errors.length)return say(errors.join(' '),true);edit(doc=>{doc.graph=graph;});say('参数已更新，请重新校验任务。');});
$('connect').onclick=()=>addEdge($('edge-source').value,$('edge-target').value);
$('undo').onclick=()=>{state.undo();selection=null;draft();render();}; $('redo').onclick=()=>{state.redo();selection=null;draft();render();};
$('layout').onclick=autoLayout; $('zoom-in').onclick=()=>setZoom(zoom+.15);$('zoom-out').onclick=()=>setZoom(zoom-.15);$('fit').onclick=fit;
$('validate').onclick=()=>validateAndPlan(false);$('plan').onclick=()=>validateAndPlan(true);$('generate').onclick=generate;
$('save').onclick=()=>{const blob=new Blob([JSON.stringify(state.document(),null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='机器人任务图.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);say('已保存任务图、布局及来源记录。');};
function load(value) {const doc=readDocument(value,catalog);if(!doc.metadata.id)doc.metadata.id=`draft-${crypto.randomUUID()}`;state.token();state.apply(doc,true,'load');state.validation=null;state.stale=Boolean(state.plan);selection=null;connectFrom=null;draft();render();if(!Object.keys(doc.layout).length)autoLayout();else fit();say('任务图已载入，请校验后生成新的计划。');}
function renderResources() {
  const robots = catalog.robots ?? [], locations = catalog.locations ?? [];
  $('resource-count').textContent = `${robots.length} 台机器人 · ${locations.length} 个地点`;
  $('locations').innerHTML = locations.map(place => `<span class="location-chip"><b>${esc(place.label ?? place.id)}</b><small>坐标 (${esc(place.xy?.join(', ') ?? '未配置')})</small></span>`).join('') || '暂无配置地点';
  const typeNames = { UAV: '无人机', UGV: '地面机器人', DOG: '四足机器人' };
  $('robots').innerHTML = [...new Set(robots.map(robot => robot.kind))].map(kind => {
    const group = robots.filter(robot => robot.kind === kind);
    return `<details class="robot-group"><summary>${esc(typeNames[kind] ?? kind)} <span>${group.length} 台 · 查看配置</span></summary><div class="robot-list">${group.map(robot => {
      const skills = Object.entries(robot.skill_rates ?? {}).filter(([, rate]) => rate > 0).map(([skill]) => skill === 'delivery' ? '物资配送' : label(skill));
      return `<article class="robot-card"><b>${esc(robot.id)}</b><p>${esc(skills.join(' / ') || '暂无能力配置')}</p><small>载荷上限 ${esc(robot.payload)} kg · 初始地点 ${esc(robot.start?.zone ?? '未配置')}</small></article>`;
    }).join('')}</div></details>`;
  }).join('') || '<p>暂无配置机器人。</p>';
  $('examples').innerHTML = examples.map(example => {
    const compatible = !checkGraph(example.graph, catalog).length;
    return `<article class="example-card"><h3>${esc(example.title)} <small>${example.graph.nodes.length} 个作业</small></h3><p>${esc(example.summary)}</p><button data-example="${esc(example.id)}" ${compatible ? '' : 'disabled'}>${compatible ? '加载示例' : '当前任务库不支持'}</button></article>`;
  }).join('');
}
$('examples').addEventListener('click', event => {
  const button = event.target.closest('[data-example]');
  if (!button || !catalog) return;
  const example = examples.find(item => item.id === button.dataset.example);
  if (!example) return;
  try {
    load({ schema: 'task-editor-document-v1', graph: example.graph, layout: example.layout, metadata: { origin: 'manual', example_id: example.id, source_text: example.text } });
    $('description').value = example.text;
    $('generation-note').textContent = `已加载「${example.title}」预设示例，未调用模型。可以直接编辑下方任务图，也可修改描述后重新生成。`;
    say(`已加载「${example.title}」。可修改节点与连线，校验后生成分配计划；点击“撤销”可恢复原任务图。`);
  } catch (error) { say(`示例未加载：${error.message}`, true); }
});
$('import').onclick=()=>$('file').click();$('file').onchange=async event=>{const file=event.target.files[0];if(!file)return;try{if(file.size>2*1024*1024)throw new Error('文件超过 2 MB，请检查是否为任务图文件。');load(JSON.parse(await file.text()));}catch(error){say(`未载入：${error.message} 当前草稿保持原样。`,true);}event.target.value='';};
$('restore').onclick=()=>{try{const saved=localStorage.getItem(DRAFT);if(!saved)return say('没有找到本地草稿。');load(JSON.parse(saved));}catch(error){say(`草稿未恢复：${error.message}`,true);}};
document.addEventListener('keydown',event=>{if(event.target.closest('input,textarea,select'))return;if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='z'){event.preventDefault();(event.shiftKey?$('redo'):$('undo')).click();}if(event.key==='Delete'||event.key==='Backspace'){event.preventDefault();removeSelection();}if(event.key==='Escape'){connectFrom=null;selection=null;render();}});
execution = mountExecution({api, esc, say, getPlan:()=>state.plan, usable:()=>Boolean(catalog && state.plan && !state.stale && !pendingParameters)});
// Parameter edits invalidate simulation immediately, before the form is applied.
gazebo = mountGazebo({ getPlan: () => !state.stale && !pendingParameters ? state.plan : null, esc });
$('inspector').addEventListener('input',()=>{ execution.refresh(); gazebo.refresh(); });
render();
api('catalog').then(data=>{catalog=data;renderResources();$('connection').textContent='任务库已连接';$('connection').classList.add('online');$('catalog').innerHTML=data.kinds.map((k,i)=>`<button class="task-card" data-kind="${esc(k.id)}" draggable="true"><span class="task-symbol">${String(i+1).padStart(2,'0')}</span><span><b>${esc(k.label)}</b><small>${k.delivery?'搬运与配送':'区域作业'}</small></span><span class="add-symbol">＋</span></button>`).join('');$('map-key').innerHTML='<b>可用地点</b><p>'+data.locations.map(l=>esc(l.label??l.id)).join(' · ')+'</p>';$('generate').disabled=false;say('任务库已连接，可以加载示例或添加作业开始设计。');render();}).catch(error=>{$('connection').textContent='任务服务未连接';$('resource-count').textContent='资源暂不可用';$('locations').textContent='请检查任务服务后刷新页面。';$('examples').textContent='连接任务服务后可加载示例。';$('catalog').innerHTML='<p class="muted">任务库暂不可用。请检查任务服务后刷新页面。</p>';$('generate').disabled=true;say(`无法连接任务服务：${error.message}`,true);});

