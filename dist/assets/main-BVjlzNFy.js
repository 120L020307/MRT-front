import"./modulepreload-polyfill-P2Xu9kJm.js";/* empty css               */var e=``,t=document.querySelector(`#taskText`),n=document.querySelector(`#runBtn`),r=document.querySelector(`#eventBtn`),i=document.querySelector(`#failureBinding`),a=document.querySelector(`#sampleActions`),o=document.querySelector(`#sampleAssessment`),s=document.querySelector(`#reloadContractsBtn`),c=document.querySelector(`#saveContractsBtn`),l=document.querySelector(`#contractEditor`),u=document.querySelector(`#contractStatus`),d=document.querySelector(`#agentTimeline`),f=document.querySelector(`#artifactList`),p=document.querySelector(`#graph`),m=document.querySelector(`#detail`),h=document.querySelector(`#validation`),g=document.querySelector(`#schedule`),_=document.querySelector(`#kgEvaluation`),v=document.querySelector(`#kgEvaluationSummary`),y=document.querySelector(`#codegenSummary`),b=document.querySelector(`#codegenMeta`),x=document.querySelector(`#codegenOut`),S=document.querySelector(`#copyCodeBtn`),C=document.querySelector(`#recovery`),w=document.querySelector(`#recoveryShadow`),T=document.querySelector(`#jsonOut`),E=document.querySelector(`#backendStatus`),D=document.querySelector(`#runLog`),O=document.querySelector(`#runLogSummary`),k=[],A=null,j=null,M=[],N=[];async function ee(){le(),await P(),await te(),await ie()}async function P(){try{j=await R(`/api/health`),se(j)}catch(e){ce(e)}}async function te(){try{k=await R(`/api/samples`),ne(),k.length&&!t.value.trim()&&(t.value=k[0].text,F(k[0]))}catch(e){k=[],ne(e),Q(`样例加载失败：${e.message}`)}}function ne(e=null){if(a){if(a.innerHTML=``,e){let t=document.createElement(`span`);t.className=`sample-loading error`,t.textContent=`样例加载失败：${e.message}`;let n=document.createElement(`button`);n.className=`ghost`,n.type=`button`,n.textContent=`重新加载样例`,n.addEventListener(`click`,()=>te()),a.append(t,n)}else if(k.length)k.forEach((e,n)=>{let r=document.createElement(`button`);r.className=`ghost sample-btn`,r.type=`button`,r.classList.add(`support-${e.support_level||`unknown`}`),r.textContent=`样例 ${n+1} · ${re(e.support_level)}：${e.title||e.id||`未命名任务`}`,r.title=e.text||``,r.addEventListener(`click`,()=>{t.value=e.text||``,F(e),t.focus()}),a.appendChild(r)});else{let e=document.createElement(`span`);e.className=`sample-loading`,e.textContent=`后端暂无任务样例。`,a.appendChild(e)}}}function re(e){return{candidate:`待验收`,supported:`已支持`,partial:`部分支持`,challenge:`挑战`}[e]||`未评估`}function F(e){if(!o)return;if(!e){o.innerHTML=``;return}let t=e.support_level||`unknown`;o.className=`sample-assessment ${t}`,o.innerHTML=`
    <div>
      <span class="sample-level">${$(re(t))}</span>
      <strong>${$(e.title||e.id||`任务样例`)}</strong>
    </div>
    <p><b>预期机器人：</b>${$((e.expected_actors||[]).join(`、`)||`未标注`)}</p>
    <p><b>预期能力：</b>${$((e.expected_capabilities||[]).join(`、`)||`未标注`)}</p>
    <p><b>复杂语义：</b>${$((e.semantic_tags||[]).join(`、`)||`无`)}</p>
    ${e.current_limit?`<p><b>当前限制：</b>${$(e.current_limit)}</p>`:`<p><b>当前限制：</b>核心语义已纳入当前基线</p>`}
  `}async function ie(){try{N=await R(`/api/contracts`),l&&(l.value=JSON.stringify(N,null,2));let e=await R(`/api/contracts/config`).catch(()=>null);L(`已加载 ${N.length} 个机器人能力契约${e?.path?`，保存路径：${e.path}`:``}`,`ok`)}catch(e){L(`能力契约加载失败：${e.message}`,`error`)}}async function ae(){if(!l)return;let e;try{if(e=JSON.parse(l.value),!Array.isArray(e))throw Error(`根节点必须是数组，每个元素是一个机器人契约。`)}catch(e){L(`JSON 格式错误：${e.message}`,`error`);return}I(!0);try{let t=await R(`/api/contracts`,{method:`PUT`,headers:{"Content-Type":`application/json`},body:JSON.stringify(e)});N=t.contracts||e,l.value=JSON.stringify(N,null,2),L(`保存成功：${N.length} 个机器人契约已写入 ${t.config?.path||`后端 data/contracts.json`}`,`ok`),await P()}catch(e){L(`保存失败：${e.message}`,`error`)}finally{I(!1)}}function I(e){s&&(s.disabled=e),c&&(c.disabled=e),c&&(c.textContent=e?`保存中...`:`保存契约 JSON`)}function L(e,t=`info`){u&&(u.className=`contract-status ${t}`,u.textContent=e)}async function R(t,n={}){let r=await fetch(e+t,n),i=await r.text(),a;try{a=i?JSON.parse(i):null}catch{throw Error(`接口返回不是 JSON：${i.slice(0,200)}`)}if(!r.ok||a?.error)throw Error(a?.error||`HTTP ${r.status}`);return a}async function z(e=null){let n=t.value.trim();if(!n)Q(`请输入自然语言任务。`);else{V(!0,e?`恢复事件计算中...`:`DeepSeek Agent 运行中...`),H();try{A=await oe(`/api/pipeline/stream`,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify({text:n,event:e})}),M=A.run_logs?.length?A.run_logs:M,W(),pe(A)}catch(e){Q(e.message)}finally{V(!1)}}}async function oe(t,n={}){let r=await fetch(e+t,{...n,headers:{Accept:`text/event-stream`,...n.headers||{}}});if(!r.ok||!r.body){let e=await r.text();throw Error(e||`HTTP ${r.status}`)}let i=r.body.getReader(),a=new TextDecoder(`utf-8`),o=``,s=null;for(;;){let{value:e,done:t}=await i.read();if(e){o+=a.decode(e,{stream:!0});let t=o.split(`

`);o=t.pop()||``;for(let e of t){let t=B(e);if(t&&(t.event===`log`&&ue(t.data),t.event===`result`&&(s=t.data),t.event===`error`))throw Error(t.data?.error||`后端流式接口失败`)}}if(t)break}if(o.trim()){let e=B(o);if(e?.event===`result`&&(s=e.data),e?.event===`error`)throw Error(e.data?.error||`后端流式接口失败`)}if(!s)throw Error(`后端未返回最终结果。`);return s}function B(e){let t=e.split(/\r?\n/),n=t.find(e=>e.startsWith(`event:`))?.slice(6).trim()||`message`,r=t.filter(e=>e.startsWith(`data:`)).map(e=>e.slice(5).trimStart()).join(`
`);if(!r)return null;try{return{event:n,data:JSON.parse(r)}}catch{return{event:n,data:r}}}function V(e,t=`运行中...`){n.disabled=e,r.disabled=e,n.textContent=e?t:`运行闭环流程`}function se(e){E.innerHTML=`
    <div class="health-card ok">
      <span class="status-dot"></span>
      <div>
        <strong>Java Spring Boot 后端已连接</strong>
        <small>${e.name} · ${e.mode} · ${e.provider} · ${e.model} · Key：${e.has_llm_key?`已配置`:`未配置`}</small>
      </div>
    </div>`}function ce(e){E.innerHTML=`
    <div class="health-card bad">
      <span class="status-dot error"></span>
      <div>
        <strong>后端未连接</strong>
        <small>${$(e.message)}。请先启动 backend-java 的 RobotDemoApplication。</small>
      </div>
    </div>`}function le(){d.innerHTML=`<div class="empty">点击“运行闭环流程”后，将显示 Java 后端真实 Agent 调用状态。</div>`,f.innerHTML=`<span class="artifact muted">等待运行</span>`,H(),p.innerHTML=`<div class="graph-empty">等待生成 EvidenceTaskGraph</div>`,m.textContent=`运行后点击任务节点查看 evidence_span、参数和接口绑定。`,h.innerHTML=`<div class="report-warn">尚未运行校验。</div>`,g.innerHTML=`<div class="step">尚未生成 SchedulePlan / InterfaceBinding。</div>`,G(null),ke(null),Ne([]),Fe(null),C.innerHTML=`<div class="recovery-card"><h3>等待异常事件</h3><p>运行闭环后可模拟 low_battery。</p></div>`,T.textContent=`// 运行后显示 Java 后端返回的 JSON 产物与 LLM traces`}function H(){M=[],O&&(O.textContent=`等待运行`),D&&(D.innerHTML=`<div class="empty">运行后实时显示每个环节的输入、输出与耗时。</div>`)}function ue(e){M.push(U(e)),W()}function U(e){return{step:e.step??M.length+1,stage:e.stage||`Pipeline`,direction:e.direction||`info`,title:e.title||``,payload:e.payload??e,elapsed_ms:e.elapsed_ms??null,timestamp:e.timestamp||new Date().toISOString()}}function W(){D&&(M.length?(O&&(O.textContent=`${M.length} 条日志`),D.innerHTML=M.map(e=>`
    <details class="log-entry ${$(e.direction)}" ${e.step>=Math.max(1,M.length-2)?`open`:``}>
      <summary>
        <span class="log-step">#${$(e.step)}</span>
        <span class="log-direction">${$(de(e.direction))}</span>
        <strong>${$(e.stage)}</strong>
        <span>${$(e.title)}</span>
        <em>${e.elapsed_ms==null?``:`+${$(e.elapsed_ms)}ms`}</em>
      </summary>
      <pre>${$(fe(e.payload))}</pre>
    </details>
  `).join(``),D.scrollTop=D.scrollHeight):H())}function de(e){return{input:`输入`,output:`输出`,info:`状态`}[e]||e}function fe(e){if(typeof e==`string`)return e;try{return JSON.stringify(e,null,2)}catch{return String(e)}}function pe(e){!e||e.error?Q(e?.error||`后端返回为空。`):(he(e.agents||[]),ge(e.final_artifacts||[]),_e(e.task_graph||{nodes:[],edges:[]},e.execution_plan||{bindings:[]}),De(e.validation||null),Oe(e.execution_plan||{schedule:[],unmapped:[]}),G(me(e.run_logs||M)),ke(e.generated_code||null),Ne(e.execution_plan?.bindings||[]),je(e.recovery||null),Fe(Pe(e.run_logs||M)),T.textContent=JSON.stringify({mode:e.mode,model:e.model,llm_traces:e.llm_traces,intent:e.intent,task_graph:e.task_graph,validation:e.validation,execution_plan:e.execution_plan,generated_code:e.generated_code,recovery:e.recovery},null,2))}function me(e){return[...(e||[]).map(U)].reverse().find(e=>e.stage===`KnowledgeGraphShadow`&&e.direction===`output`)?.payload||null}function G(e){if(!_||!v)return;if(!e||e.status!==`completed`){v.className=`badge muted`,v.textContent=e?.status||`等待运行`,_.innerHTML=`<div class="empty">${$(e?.error||`运行任务后显示 KG 候选集与动作掩码。`)}</div>`;return}let t=e.evaluation||{};v.className=`badge`,v.textContent=`压缩率 ${K(t.candidateCompressionRate)}`;let n=(e.candidateSets||[]).map(e=>`
    <div class="kg-candidate-card">
      <h3>${$(e.taskUid)} <span class="task-state">${$(e.taskState||`READY`)}</span></h3>
      <p><b>合法机器人：</b>${$((e.legalRobots||[]).join(`、`)||`无`)}</p>
      <p><b>候选压缩：</b>${$(e.candidateCount??0)} → ${$(e.legalCandidateCount??0)}（${K(e.candidateCompressionRate)}）</p>
      <p><b>动作空间：</b><code>${$(JSON.stringify(e.actionSpace||[]))}</code></p>
      <p><b>动作掩码：</b><code>${$(JSON.stringify(e.actionMask||[]))}</code></p>
      <p><b>排除原因：</b>${$((e.rejectedRobots||[]).map(e=>`${e.robotId}:${(e.reasons||[]).join(`|`)}`).join(`；`)||`无`)}</p>
    </div>
  `).join(``);_.innerHTML=`
    <div class="kg-metrics">
      <div><strong>${$(t.evaluatedNodeCount??0)}</strong><span>评估节点</span></div>
      <div><strong>${$(t.legalCandidateCount??0)}</strong><span>合法候选</span></div>
      <div><strong>${$(t.nodesWithoutLegalCandidate??0)}</strong><span>无合法候选节点</span></div>
      <div><strong>${$(t.kgRefinementCount??0)}</strong><span>KG 有效剪枝</span></div>
      <div><strong>${$(t.unexpectedDifferenceCount??0)}</strong><span>异常差异</span></div>
    </div>
    <div class="kg-candidate-list">${n||`<div class="empty">没有候选集。</div>`}</div>
  `}function K(e){let t=Number(e);return Number.isFinite(t)?`${(t*100).toFixed(2)}%`:`0.00%`}function he(e){d.innerHTML=e.length?e.map((e,t)=>`
    <div class="agent">
      <div class="num">${t+1}</div>
      <div><strong>${$(e.name)}</strong><small>输出：${$(e.output)}<br>实现：${$(e.implementation||`Java Service`)}</small></div>
      <span class="badge ${e.status===`done`?``:`muted`}">${$(e.status)}</span>
    </div>
  `).join(``):`<div class="empty">后端未返回 Agent 状态。</div>`}function ge(e){f.innerHTML=e.length?e.map(e=>`<span class="artifact">${$(e)}</span>`).join(``):`<span class="artifact muted">无产物</span>`}function _e(e,t){let n=e.nodes||[],r=e.edges||[];if(!n.length){p.innerHTML=`<div class="graph-empty">后端未返回任务图节点。</div>`;return}let i=1080,a=Math.max(460,170+Math.ceil(n.length/2)*150),o=Te(n,r,i,a);p.innerHTML=`
    <div class="graph-tip">提示：拖动节点可手动整理布局；边和箭头会自动重绘。</div>
    <svg viewBox="0 0 ${i} ${a}" preserveAspectRatio="xMidYMid meet">
      
    <defs>
      <marker id="arrow" markerWidth="10" markerHeight="10" refX="9" refY="3" orient="auto" markerUnits="strokeWidth"><path d="M0,0 L0,6 L9,3 z" fill="#6a7d93"></path></marker>
      <marker id="arrowCondition" markerWidth="10" markerHeight="10" refX="9" refY="3" orient="auto" markerUnits="strokeWidth"><path d="M0,0 L0,6 L9,3 z" fill="#2e86c1"></path></marker>
      <marker id="arrowRecover" markerWidth="10" markerHeight="10" refX="9" refY="3" orient="auto" markerUnits="strokeWidth"><path d="M0,0 L0,6 L9,3 z" fill="#cc3d3d"></path></marker>
    </defs>
      <g class="edge-layer"></g>
      <g class="node-layer"></g>
    </svg>`;let s={nodes:n,edges:r,plan:t,width:i,height:a,positions:o,svg:p.querySelector(`svg`),edgeLayer:p.querySelector(`.edge-layer`),nodeLayer:p.querySelector(`.node-layer`),dragging:null};q(s),xe(s),Ee(n[0].id)}function q(e){e.edgeLayer.innerHTML=e.edges.map((t,n)=>ve(t,n,e.positions)).join(``),e.nodeLayer.innerHTML=e.nodes.map(t=>be(t,e.positions[t.id],e.plan)).join(``),e.nodeLayer.querySelectorAll(`.graph-node`).forEach(t=>{t.addEventListener(`click`,()=>Ee(t.dataset.node)),t.addEventListener(`pointerdown`,n=>Se(n,t,e))})}function ve(e,t,n){let r=n[e.source],i=n[e.target];if(!r||!i)return``;let a=e.type===`recovery`?`#cc3d3d`:e.type===`condition`?`#2e86c1`:`#6a7d93`,o=e.type===`recovery`?`arrowRecover`:e.type===`condition`?`arrowCondition`:`arrow`,s=e.type===`condition`?`stroke-dasharray="7 5"`:e.type===`parallel`?`stroke-dasharray="2 6"`:e.type===`recovery`?`stroke-dasharray="6 5"`:``,c=$(e.condition||e.type||`edge`);if(e.source===e.target){let n=`M ${r.x+78} ${r.y-24} C ${r.x+170} ${r.y-110}, ${r.x+235} ${r.y+40}, ${r.x+88} ${r.y+36}`;return`<path class="edge-path" data-edge="${$(e.id||t)}" d="${n}" fill="none" stroke="${a}" stroke-width="2.4" ${s} marker-end="url(#${o})"></path><text class="edge-label" x="${r.x+118}" y="${r.y-54}">${c}</text>`}let l=ye(r,i,t);return`<path class="edge-path" data-edge="${$(e.id||t)}" d="${l.d}" fill="none" stroke="${a}" stroke-width="2.2" ${s} marker-end="url(#${o})"></path><text class="edge-label" x="${l.labelX}" y="${l.labelY}">${c}</text>`}function ye(e,t,n){let r=t.x-e.x,i=t.y-e.y,a=Math.max(1,Math.hypot(r,i)),o=r/a,s=i/a,c={x:e.x+o*86,y:e.y+s*42},l={x:t.x-o*90,y:t.y-s*44},u=-s,d=o,f=(n%5-2)*18,p=Math.max(26,Math.min(90,a*.18))+f,m=(c.x+l.x)/2+u*p,h=(c.y+l.y)/2+d*p;return{d:`M ${c.x} ${c.y} Q ${m} ${h} ${l.x} ${l.y}`,labelX:m-28,labelY:h-8}}function be(e,t,n){let r=e.actor_type===`UAV`?`#2e86c1`:e.actor_type===`UGV`?`#d88921`:e.actor_type===`DOG`?`#1d9a6c`:`#667085`,i=(n.bindings||[]).find(t=>t.node_id===e.id);return`<g class="graph-node" data-node="${$(e.id)}" transform="translate(${t.x-76}, ${t.y-38})">
    <rect rx="16" ry="16" width="152" height="76" fill="${r}"></rect>
    <text x="14" y="24">${$(e.id)} · ${$(e.actor_type)}</text>
    <text x="14" y="46">${$(e.task_type)}</text>
    <text x="14" y="64" style="font-size:11px;opacity:.9">${i?$(i.robot_id):`未绑定`}</text>
  </g>`}function xe(e){e.svg.addEventListener(`pointermove`,t=>Ce(t,e)),e.svg.addEventListener(`pointerup`,t=>J(t,e)),e.svg.addEventListener(`pointercancel`,t=>J(t,e)),e.svg.addEventListener(`mouseleave`,t=>J(t,e))}function Se(e,t,n){e.preventDefault();let r=t.dataset.node,i=Y(e,n.svg),a=n.positions[r];n.dragging={nodeId:r,offsetX:i.x-a.x,offsetY:i.y-a.y},t.classList.add(`dragging`),t.setPointerCapture?.(e.pointerId)}function Ce(e,t){if(!t.dragging)return;let n=Y(e,t.svg),r=t.dragging.nodeId;t.positions[r]={x:we(n.x-t.dragging.offsetX,95,t.width-95),y:we(n.y-t.dragging.offsetY,55,t.height-55)},q(t)}function J(e,t){t.dragging&&=(t.nodeLayer.querySelectorAll(`.graph-node.dragging`).forEach(e=>e.classList.remove(`dragging`)),null)}function Y(e,t){let n=t.createSVGPoint();n.x=e.clientX,n.y=e.clientY;let r=t.getScreenCTM();return r?n.matrixTransform(r.inverse()):{x:n.x,y:n.y}}function we(e,t,n){return Math.max(t,Math.min(n,e))}function Te(e,t,n,r){let i={};if(e.length===1)return i[e[0].id]={x:n/2,y:r/2},i;let a={UAV:135,UGV:r/2,DOG:r-135,SYSTEM:r-70},o=e.reduce((e,t)=>{let n=a[t.actor_type]==null?`SYSTEM`:t.actor_type;return e[n]=e[n]||[],e[n].push(t),e},{});Object.entries(o).forEach(([e,t])=>{let r=(n-240)/Math.max(1,t.length-1);t.forEach((o,s)=>{i[o.id]={x:t.length===1?n/2:120+s*r,y:a[e]+(s%2==0?0:34)}})});let s=e[0];return s&&i[s.id]&&(i[s.id].x=Math.min(i[s.id].x,160)),i}function Ee(e){let n=A?.task_graph?.nodes?.find(t=>t.id===e);if(!n)return;let r=A?.execution_plan?.bindings?.find(t=>t.node_id===e),i=n.evidence,a=A?.task_graph?.raw_text||t.value||``,o=i?.start>=0?`${$(a.slice(0,i.start))}<mark>${$(a.slice(i.start,i.end))}</mark>${$(a.slice(i.end))}`:`未找到证据片段`;m.innerHTML=`<div class="kv">
    <div><b>节点</b>：${$(n.id)} / ${$(n.task_type)} / ${$(n.actor_type)}</div>
    <div><b>参数</b>：<code>${$(JSON.stringify(n.params||{}))}</code></div>
    <div><b>原文证据</b>：${o}</div>
    <div><b>接口绑定</b>：${r?`${$(r.robot_id)} · ${$(r.ros_interface.type)} · <code>${$(r.ros_interface.name)}</code>`:`未绑定`}</div>
    <div><b>接口参数</b>：<code>${r?$(JSON.stringify(r.interface_params||{})):`无`}</code></div>
  </div>`}function De(e){if(!e){h.innerHTML=`<div class="report-warn">后端未返回校验报告。</div>`;return}let t=[];t.push(`<div class="${e.overall_valid?`report-ok`:`report-error`}">${e.overall_valid?`校验通过`:`校验未通过`}：${$(e.summary||``)}</div>`),e.errors?.length&&t.push(...e.errors.map(e=>`<div class="report-error"><strong>${$(e.code)}</strong> ${$(e.node_id||e.edge_id||``)}<br>${$(e.message||``)}</div>`)),e.warnings?.length&&t.push(...e.warnings.map(e=>`<div class="report-warn"><strong>${$(e.code)}</strong> ${$(e.node_id||``)}<br>${$(e.message||``)}</div>`)),!e.errors?.length&&!e.warnings?.length&&t.push(`<div class="report-ok">Schema、DAG、证据、能力契约和接口映射检查均无阻断错误。</div>`),h.innerHTML=t.join(``)}function Oe(e){let t=e.schedule||[],n=e.unmapped||[];g.innerHTML=(t.length?t.map(e=>{let t=e.binding;return`<div class="step">
      <strong>Step ${e.order} · ${$(e.node_id)}</strong>
      ${t?`<span>${$(t.robot_id)} 调用 <code>${$(t.ros_interface.name)}</code></span><span>参数：<code>${$(JSON.stringify(t.interface_params||{}))}</code></span>`:`<span>暂无可执行绑定</span>`}
    </div>`}).join(``):`<div class="step">暂无调度步骤。</div>`)+(n.length?`<div class="report-warn">未映射节点：${$(JSON.stringify(n))}</div>`:``)}function ke(e){if(!e)y&&(y.textContent=`等待生成`),b&&(b.innerHTML=`<div class="step">尚未生成 GeneratedRos2Code。</div>`),x&&(x.textContent=`# 运行闭环后显示 ROS 2 Python 执行骨架`),X(!1);else{if(y&&(y.textContent=`${e.generation_mode||e.language||`code`} · ${e.entrypoint||`entrypoint`}`),b){let t=(e.assumptions||[]).map(e=>`<li>${$(e)}</li>`).join(``),n=(e.safety_notes||[]).map(e=>`<li>${$(e)}</li>`).join(``);b.innerHTML=`
      <div class="codegen-card"><strong>包名</strong><span>${$(e.package_name||``)}</span></div>
      <div class="codegen-card"><strong>生成模式</strong><span>${$(e.generation_mode||`legacy`)}</span></div>
      <div class="codegen-card"><strong>入口</strong><span>${$(e.entrypoint||``)}</span></div>
      <div class="codegen-card"><strong>文件</strong><span>${$((e.files||[]).join(`、`)||`无`)}</span></div>
      <div class="codegen-card wide"><strong>生成假设</strong><ul>${t||`<li>无</li>`}</ul></div>
      <div class="codegen-card wide"><strong>安全提示</strong><ul>${n||`<li>无</li>`}</ul></div>
    `}x&&(x.textContent=e.code||`# 后端未返回代码内容`),X(!!e.code)}}function X(e,t=`复制代码`){S&&(S.disabled=!e,S.textContent=t)}async function Ae(){let e=x?.textContent||``;if(e.trim()&&!S?.disabled)try{if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(e);else{let t=document.createElement(`textarea`);t.value=e,t.style.position=`fixed`,t.style.opacity=`0`,document.body.appendChild(t),t.select(),document.execCommand(`copy`),t.remove()}X(!0,`已复制`),setTimeout(()=>X(!0),1400)}catch{X(!0,`复制失败`),setTimeout(()=>X(!0),1800)}}function je(e){C.innerHTML=e?`
    <div class="recovery-card"><h3>异常事件</h3><p><strong>${$(e.event?.event_type||``)}</strong><br>${$(e.event?.robot_id||``)} · ${$(e.event?.task_id||``)}<br>${$(e.event?.message||``)}</p></div>
    <div class="recovery-card"><h3>受影响子图</h3><p>${$((e.affected_subgraph||[]).join(`、`)||`无`)}</p></div>
    <div class="recovery-card"><h3>冻结任务</h3><p>${$((e.frozen_tasks||[]).join(`、`)||`无`)}</p></div>
    <div class="recovery-card"><h3>替换结果</h3><p>替换机器人：<strong>${$(e.replacement_robot||`无`)}</strong><br>扰动代价：${$(e.disturbance_cost??`无`)}</p></div>
    <div class="recovery-card" style="grid-column: 1 / -1"><h3>恢复说明</h3><p>${$(e.explanation||e.llm_strategy?.reasoning_summary||``)}</p></div>
  `:`<div class="recovery-card"><h3>暂无恢复计划</h3><p>运行后自动生成默认 low_battery 恢复计划。</p></div>`}function Me(){let e=A?.execution_plan?.bindings||[],t=e.find(e=>Z(e)===i?.value)||e[0],n=(A?.execution_plan?.schedule||[]).find(e=>e.node_id===t?.node_id)?.order??1,r=(A?.execution_plan?.schedule||[]).filter(e=>e.order<n&&e.binding).map(e=>e.node_id);return{event_type:`low_battery`,robot_id:t?.robot_id||null,task_id:t?.node_id||null,interface_name:t?.ros_interface?.name||null,completed_tasks:r,message:`${t?.robot_id||`robot`} battery below threshold during ${t?.node_id||`task`}`}}function Ne(e){if(!i||!r)return;let t=i.value;e.length?(i.innerHTML=e.map(e=>`
    <option value="${$(Z(e))}">
      ${$(e.node_id)} · ${$(e.robot_id)} · ${$(e.task_type)}
    </option>
  `).join(``),e.some(e=>Z(e)===t)&&(i.value=t),i.disabled=!1,r.disabled=!1):(i.innerHTML=`<option value="">当前没有可模拟的任务绑定</option>`,i.disabled=!0,r.disabled=!0)}function Z(e){return`${e?.node_id||``}::${e?.robot_id||``}`}function Pe(e){return[...(e||[]).map(U)].reverse().find(e=>e.stage===`KnowledgeGraphRecoveryShadow`&&e.direction===`output`)?.payload||null}function Fe(e){if(!w)return;if(!e){w.innerHTML=`<div class="shadow-empty">运行恢复事件后，这里显示规则恢复与知识图谱恢复的对比。</div>`;return}let t=e.status||`unknown`,n=t===`completed`&&e.match===!0,r=n?`ok`:t===`failed_open`?`warn`:`bad`,i=e.differences||[];w.innerHTML=`
    <div class="shadow-summary ${r}">
      <div>
        <span class="badge ${n?``:`muted`}">${$(t)}</span>
        <strong>${n?`规则恢复与 KG 恢复一致`:t===`failed_open`?`KG 查询失败，原恢复流程未受影响`:`两套恢复结果存在差异`}</strong>
      </div>
      <p>差异项：${$(i.join(`、`)||`无`)}${e.error?`<br>${$(e.error)}`:``}</p>
    </div>
    ${Ie(`规则恢复`,e.ruleRecovery)}
    ${Ie(`知识图谱恢复`,e.kgRecovery)}
  `}function Ie(e,t){return t?`
    <div class="shadow-projection">
      <h3>${$(e)}</h3>
      <div><b>受影响：</b>${$((t.affectedTasks||[]).join(`、`)||`无`)}</div>
      <div><b>冻结：</b>${$((t.frozenTasks||[]).join(`、`)||`无`)}</div>
      <div><b>改绑：</b>${$((t.changedTasks||[]).join(`、`)||`无`)}</div>
      <div><b>保持：</b>${$((t.preservedTasks||[]).join(`、`)||`无`)}</div>
      <div><b>替代机器人：</b>${$(t.replacementRobot||`无`)}</div>
      <div><b>扰动代价：</b>${$(t.disturbanceCost??`无`)}</div>
    </div>
  `:``}function Q(e){h.innerHTML=`<div class="report-error"><strong>接口调用失败</strong><br>${$(e)}</div>`,T.textContent=JSON.stringify({error:e},null,2)}function $(e){return String(e??``).replace(/[&<>"]/g,e=>({"&":`&amp;`,"<":`&lt;`,">":`&gt;`,'"':`&quot;`})[e])}n.addEventListener(`click`,()=>z()),r.addEventListener(`click`,async()=>{A&&await z(Me())}),s?.addEventListener(`click`,()=>ie()),c?.addEventListener(`click`,()=>ae()),S?.addEventListener(`click`,()=>Ae()),ee();