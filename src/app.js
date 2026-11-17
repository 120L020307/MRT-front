const apiBase = '';

const taskText = document.querySelector('#taskText');
const runBtn = document.querySelector('#runBtn');
const eventBtn = document.querySelector('#eventBtn');
const failureBinding = document.querySelector('#failureBinding');
const sampleActions = document.querySelector('#sampleActions');
const sampleAssessment = document.querySelector('#sampleAssessment');
const reloadContractsBtn = document.querySelector('#reloadContractsBtn');
const saveContractsBtn = document.querySelector('#saveContractsBtn');
const contractEditor = document.querySelector('#contractEditor');
const contractStatus = document.querySelector('#contractStatus');
const agentTimeline = document.querySelector('#agentTimeline');
const artifactList = document.querySelector('#artifactList');
const graphEl = document.querySelector('#graph');
const detailEl = document.querySelector('#detail');
const validationEl = document.querySelector('#validation');
const scheduleEl = document.querySelector('#schedule');
const kgEvaluationEl = document.querySelector('#kgEvaluation');
const kgEvaluationSummary = document.querySelector('#kgEvaluationSummary');
const codegenSummary = document.querySelector('#codegenSummary');
const codegenMeta = document.querySelector('#codegenMeta');
const codegenOut = document.querySelector('#codegenOut');
const copyCodeBtn = document.querySelector('#copyCodeBtn');
const recoveryEl = document.querySelector('#recovery');
const recoveryShadowEl = document.querySelector('#recoveryShadow');
const jsonOut = document.querySelector('#jsonOut');
const backendStatus = document.querySelector('#backendStatus');
const runLogEl = document.querySelector('#runLog');
const runLogSummary = document.querySelector('#runLogSummary');

let samples = [];
let result = null;
let health = null;
let runLogs = [];
let contracts = [];

async function init() {
  renderInitialState();
  await loadHealth();
  await loadSamples();
  await loadContracts();
}

async function loadHealth() {
  try {
    health = await fetchJson('/api/health');
    renderHealth(health);
  } catch (error) {
    renderHealthError(error);
  }
}

async function loadSamples() {
  try {
    samples = await fetchJson('/api/samples');
    renderSamples();
    if (samples.length && !taskText.value.trim()) {
      taskText.value = samples[0].text;
      renderSampleAssessment(samples[0]);
    }
  } catch (error) {
    samples = [];
    renderSamples(error);
    showError(`样例加载失败：${error.message}`);
  }
}

function renderSamples(error = null) {
  if (!sampleActions) return;
  sampleActions.innerHTML = '';
  if (error) {
    const message = document.createElement('span');
    message.className = 'sample-loading error';
    message.textContent = `样例加载失败：${error.message}`;
    const retry = document.createElement('button');
    retry.className = 'ghost';
    retry.type = 'button';
    retry.textContent = '重新加载样例';
    retry.addEventListener('click', () => loadSamples());
    sampleActions.append(message, retry);
    return;
  }
  if (!samples.length) {
    const empty = document.createElement('span');
    empty.className = 'sample-loading';
    empty.textContent = '后端暂无任务样例。';
    sampleActions.appendChild(empty);
    return;
  }
  samples.forEach((sample, index) => {
    const button = document.createElement('button');
    button.className = 'ghost sample-btn';
    button.type = 'button';
    button.classList.add(`support-${sample.support_level || 'unknown'}`);
    button.textContent = `样例 ${index + 1} · ${supportLabel(sample.support_level)}：${sample.title || sample.id || '未命名任务'}`;
    button.title = sample.text || '';
    button.addEventListener('click', () => {
      taskText.value = sample.text || '';
      renderSampleAssessment(sample);
      taskText.focus();
    });
    sampleActions.appendChild(button);
  });
}

function supportLabel(level) {
  return {
    candidate: '待验收',
    supported: '已支持',
    partial: '部分支持',
    challenge: '挑战'
  }[level] || '未评估';
}

function renderSampleAssessment(sample) {
  if (!sampleAssessment) return;
  if (!sample) {
    sampleAssessment.innerHTML = '';
    return;
  }
  const level = sample.support_level || 'unknown';
  sampleAssessment.className = `sample-assessment ${level}`;
  sampleAssessment.innerHTML = `
    <div>
      <span class="sample-level">${escapeHtml(supportLabel(level))}</span>
      <strong>${escapeHtml(sample.title || sample.id || '任务样例')}</strong>
    </div>
    <p><b>预期机器人：</b>${escapeHtml((sample.expected_actors || []).join('、') || '未标注')}</p>
    <p><b>预期能力：</b>${escapeHtml((sample.expected_capabilities || []).join('、') || '未标注')}</p>
    <p><b>复杂语义：</b>${escapeHtml((sample.semantic_tags || []).join('、') || '无')}</p>
    ${sample.current_limit ? `<p><b>当前限制：</b>${escapeHtml(sample.current_limit)}</p>` : '<p><b>当前限制：</b>核心语义已纳入当前基线</p>'}
  `;
}

async function loadContracts() {
  try {
    contracts = await fetchJson('/api/contracts');
    if (contractEditor) contractEditor.value = JSON.stringify(contracts, null, 2);
    const config = await fetchJson('/api/contracts/config').catch(() => null);
    renderContractStatus(`已加载 ${contracts.length} 个机器人能力契约${config?.path ? `，保存路径：${config.path}` : ''}`, 'ok');
  } catch (error) {
    renderContractStatus(`能力契约加载失败：${error.message}`, 'error');
  }
}

async function saveContracts() {
  if (!contractEditor) return;
  let parsed;
  try {
    parsed = JSON.parse(contractEditor.value);
    if (!Array.isArray(parsed)) throw new Error('根节点必须是数组，每个元素是一个机器人契约。');
  } catch (error) {
    renderContractStatus(`JSON 格式错误：${error.message}`, 'error');
    return;
  }
  setContractButtons(true);
  try {
    const response = await fetchJson('/api/contracts', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(parsed)
    });
    contracts = response.contracts || parsed;
    contractEditor.value = JSON.stringify(contracts, null, 2);
    renderContractStatus(`保存成功：${contracts.length} 个机器人契约已写入 ${response.config?.path || '后端 data/contracts.json'}`, 'ok');
    await loadHealth();
  } catch (error) {
    renderContractStatus(`保存失败：${error.message}`, 'error');
  } finally {
    setContractButtons(false);
  }
}

function setContractButtons(disabled) {
  if (reloadContractsBtn) reloadContractsBtn.disabled = disabled;
  if (saveContractsBtn) saveContractsBtn.disabled = disabled;
  if (saveContractsBtn) saveContractsBtn.textContent = disabled ? '保存中...' : '保存契约 JSON';
}

function renderContractStatus(message, type = 'info') {
  if (!contractStatus) return;
  contractStatus.className = `contract-status ${type}`;
  contractStatus.textContent = message;
}

async function fetchJson(url, options = {}) {
  const res = await fetch(apiBase + url, options);
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch (error) {
    throw new Error(`接口返回不是 JSON：${text.slice(0, 200)}`);
  }
  if (!res.ok || data?.error) {
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
  return data;
}

async function runPipeline(customEvent = null) {
  const text = taskText.value.trim();
  if (!text) {
    showError('请输入自然语言任务。');
    return;
  }
  setLoading(true, customEvent ? '恢复事件计算中...' : 'DeepSeek Agent 运行中...');
  clearRunLogs();
  try {
    result = await fetchPipelineStream('/api/pipeline/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, event: customEvent })
    });
    runLogs = result.run_logs?.length ? result.run_logs : runLogs;
    renderRunLogs();
    renderAll(result);
  } catch (error) {
    showError(error.message);
  } finally {
    setLoading(false);
  }
}

async function fetchPipelineStream(url, options = {}) {
  const res = await fetch(apiBase + url, { ...options, headers: { Accept: 'text/event-stream', ...(options.headers || {}) } });
  if (!res.ok || !res.body) {
    const text = await res.text();
    throw new Error(text || `HTTP ${res.status}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let finalResult = null;
  while (true) {
    const { value, done } = await reader.read();
    if (value) {
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split('\n\n');
      buffer = parts.pop() || '';
      for (const part of parts) {
        const message = parseSseMessage(part);
        if (!message) continue;
        if (message.event === 'log') appendRunLog(message.data);
        if (message.event === 'result') finalResult = message.data;
        if (message.event === 'error') throw new Error(message.data?.error || '后端流式接口失败');
      }
    }
    if (done) break;
  }
  if (buffer.trim()) {
    const message = parseSseMessage(buffer);
    if (message?.event === 'result') finalResult = message.data;
    if (message?.event === 'error') throw new Error(message.data?.error || '后端流式接口失败');
  }
  if (!finalResult) throw new Error('后端未返回最终结果。');
  return finalResult;
}

function parseSseMessage(raw) {
  const lines = raw.split(/\r?\n/);
  const event = lines.find(line => line.startsWith('event:'))?.slice(6).trim() || 'message';
  const dataText = lines.filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n');
  if (!dataText) return null;
  try {
    return { event, data: JSON.parse(dataText) };
  } catch {
    return { event, data: dataText };
  }
}

function setLoading(loading, text = '运行中...') {
  runBtn.disabled = loading;
  eventBtn.disabled = loading;
  runBtn.textContent = loading ? text : '运行闭环流程';
}

function renderHealth(data) {
  backendStatus.innerHTML = `
    <div class="health-card ok">
      <span class="status-dot"></span>
      <div>
        <strong>Java Spring Boot 后端已连接</strong>
        <small>${data.name} · ${data.mode} · ${data.provider} · ${data.model} · Key：${data.has_llm_key ? '已配置' : '未配置'}</small>
      </div>
    </div>`;
}

function renderHealthError(error) {
  backendStatus.innerHTML = `
    <div class="health-card bad">
      <span class="status-dot error"></span>
      <div>
        <strong>后端未连接</strong>
        <small>${escapeHtml(error.message)}。请先启动 backend-java 的 RobotDemoApplication。</small>
      </div>
    </div>`;
}

function renderInitialState() {
  agentTimeline.innerHTML = '<div class="empty">点击“运行闭环流程”后，将显示 Java 后端真实 Agent 调用状态。</div>';
  artifactList.innerHTML = '<span class="artifact muted">等待运行</span>';
  clearRunLogs();
  graphEl.innerHTML = '<div class="graph-empty">等待生成 EvidenceTaskGraph</div>';
  detailEl.textContent = '运行后点击任务节点查看 evidence_span、参数和接口绑定。';
  validationEl.innerHTML = '<div class="report-warn">尚未运行校验。</div>';
  scheduleEl.innerHTML = '<div class="step">尚未生成 SchedulePlan / InterfaceBinding。</div>';
  renderKgEvaluation(null);
  renderGeneratedCode(null);
  renderFailureBindings([]);
  renderRecoveryShadow(null);
  recoveryEl.innerHTML = '<div class="recovery-card"><h3>等待异常事件</h3><p>运行闭环后可模拟 low_battery。</p></div>';
  jsonOut.textContent = '// 运行后显示 Java 后端返回的 JSON 产物与 LLM traces';
}

function clearRunLogs() {
  runLogs = [];
  if (runLogSummary) runLogSummary.textContent = '等待运行';
  if (runLogEl) runLogEl.innerHTML = '<div class="empty">运行后实时显示每个环节的输入、输出与耗时。</div>';
}

function appendRunLog(entry) {
  runLogs.push(normalizeRunLog(entry));
  renderRunLogs();
}

function normalizeRunLog(entry) {
  return {
    step: entry.step ?? runLogs.length + 1,
    stage: entry.stage || 'Pipeline',
    direction: entry.direction || 'info',
    title: entry.title || '',
    payload: entry.payload ?? entry,
    elapsed_ms: entry.elapsed_ms ?? null,
    timestamp: entry.timestamp || new Date().toISOString()
  };
}

function renderRunLogs() {
  if (!runLogEl) return;
  if (!runLogs.length) {
    clearRunLogs();
    return;
  }
  if (runLogSummary) runLogSummary.textContent = `${runLogs.length} 条日志`;
  runLogEl.innerHTML = runLogs.map(entry => `
    <details class="log-entry ${escapeHtml(entry.direction)}" ${entry.step >= Math.max(1, runLogs.length - 2) ? 'open' : ''}>
      <summary>
        <span class="log-step">#${escapeHtml(entry.step)}</span>
        <span class="log-direction">${escapeHtml(labelDirection(entry.direction))}</span>
        <strong>${escapeHtml(entry.stage)}</strong>
        <span>${escapeHtml(entry.title)}</span>
        <em>${entry.elapsed_ms == null ? '' : `+${escapeHtml(entry.elapsed_ms)}ms`}</em>
      </summary>
      <pre>${escapeHtml(formatLogPayload(entry.payload))}</pre>
    </details>
  `).join('');
  runLogEl.scrollTop = runLogEl.scrollHeight;
}

function labelDirection(direction) {
  return { input: '输入', output: '输出', info: '状态' }[direction] || direction;
}

function formatLogPayload(payload) {
  if (typeof payload === 'string') return payload;
  try {
    return JSON.stringify(payload, null, 2);
  } catch {
    return String(payload);
  }
}

function renderAll(data) {
  if (!data || data.error) {
    showError(data?.error || '后端返回为空。');
    return;
  }
  renderAgents(data.agents || []);
  renderArtifacts(data.final_artifacts || []);
  renderGraph(data.task_graph || { nodes: [], edges: [] }, data.execution_plan || { bindings: [] });
  renderValidation(data.validation || null);
  renderSchedule(data.execution_plan || { schedule: [], unmapped: [] });
  renderKgEvaluation(findKgShadow(data.run_logs || runLogs));
  renderGeneratedCode(data.generated_code || null);
  renderFailureBindings(data.execution_plan?.bindings || []);
  renderRecovery(data.recovery || null);
  renderRecoveryShadow(findRecoveryShadow(data.run_logs || runLogs));
  jsonOut.textContent = JSON.stringify({
    mode: data.mode,
    model: data.model,
    llm_traces: data.llm_traces,
    intent: data.intent,
    task_graph: data.task_graph,
    validation: data.validation,
    execution_plan: data.execution_plan,
    generated_code: data.generated_code,
    recovery: data.recovery
  }, null, 2);
}

function findKgShadow(logs) {
  const entries = (logs || []).map(normalizeRunLog);
  return [...entries].reverse().find(entry =>
    entry.stage === 'KnowledgeGraphShadow' && entry.direction === 'output'
  )?.payload || null;
}

function renderKgEvaluation(shadow) {
  if (!kgEvaluationEl || !kgEvaluationSummary) return;
  if (!shadow || shadow.status !== 'completed') {
    kgEvaluationSummary.className = 'badge muted';
    kgEvaluationSummary.textContent = shadow?.status || '等待运行';
    kgEvaluationEl.innerHTML = `<div class="empty">${escapeHtml(shadow?.error || '运行任务后显示 KG 候选集与动作掩码。')}</div>`;
    return;
  }
  const evaluation = shadow.evaluation || {};
  kgEvaluationSummary.className = 'badge';
  kgEvaluationSummary.textContent = `压缩率 ${formatPercent(evaluation.candidateCompressionRate)}`;
  const cards = (shadow.candidateSets || []).map(set => `
    <div class="kg-candidate-card">
      <h3>${escapeHtml(set.taskUid)} <span class="task-state">${escapeHtml(set.taskState || 'READY')}</span></h3>
      <p><b>合法机器人：</b>${escapeHtml((set.legalRobots || []).join('、') || '无')}</p>
      <p><b>候选压缩：</b>${escapeHtml(set.candidateCount ?? 0)} → ${escapeHtml(set.legalCandidateCount ?? 0)}（${formatPercent(set.candidateCompressionRate)}）</p>
      <p><b>动作空间：</b><code>${escapeHtml(JSON.stringify(set.actionSpace || []))}</code></p>
      <p><b>动作掩码：</b><code>${escapeHtml(JSON.stringify(set.actionMask || []))}</code></p>
      <p><b>排除原因：</b>${escapeHtml((set.rejectedRobots || []).map(item => `${item.robotId}:${(item.reasons || []).join('|')}`).join('；') || '无')}</p>
    </div>
  `).join('');
  kgEvaluationEl.innerHTML = `
    <div class="kg-metrics">
      <div><strong>${escapeHtml(evaluation.evaluatedNodeCount ?? 0)}</strong><span>评估节点</span></div>
      <div><strong>${escapeHtml(evaluation.legalCandidateCount ?? 0)}</strong><span>合法候选</span></div>
      <div><strong>${escapeHtml(evaluation.nodesWithoutLegalCandidate ?? 0)}</strong><span>无合法候选节点</span></div>
      <div><strong>${escapeHtml(evaluation.kgRefinementCount ?? 0)}</strong><span>KG 有效剪枝</span></div>
      <div><strong>${escapeHtml(evaluation.unexpectedDifferenceCount ?? 0)}</strong><span>异常差异</span></div>
    </div>
    <div class="kg-candidate-list">${cards || '<div class="empty">没有候选集。</div>'}</div>
  `;
}

function formatPercent(value) {
  const number = Number(value);
  return Number.isFinite(number) ? `${(number * 100).toFixed(2)}%` : '0.00%';
}

function renderAgents(agents) {
  if (!agents.length) {
    agentTimeline.innerHTML = '<div class="empty">后端未返回 Agent 状态。</div>';
    return;
  }
  agentTimeline.innerHTML = agents.map((agent, index) => `
    <div class="agent">
      <div class="num">${index + 1}</div>
      <div><strong>${escapeHtml(agent.name)}</strong><small>输出：${escapeHtml(agent.output)}<br>实现：${escapeHtml(agent.implementation || 'Java Service')}</small></div>
      <span class="badge ${agent.status === 'done' ? '' : 'muted'}">${escapeHtml(agent.status)}</span>
    </div>
  `).join('');
}

function renderArtifacts(items) {
  artifactList.innerHTML = items.length
    ? items.map(item => `<span class="artifact">${escapeHtml(item)}</span>`).join('')
    : '<span class="artifact muted">无产物</span>';
}

function renderGraph(graph, plan) {
  const nodes = graph.nodes || [];
  const edges = graph.edges || [];
  if (!nodes.length) {
    graphEl.innerHTML = '<div class="graph-empty">后端未返回任务图节点。</div>';
    return;
  }
  const width = 1080;
  const height = Math.max(460, 170 + Math.ceil(nodes.length / 2) * 150);
  const positions = layout(nodes, edges, width, height);
  const defs = `
    <defs>
      <marker id="arrow" markerWidth="10" markerHeight="10" refX="9" refY="3" orient="auto" markerUnits="strokeWidth"><path d="M0,0 L0,6 L9,3 z" fill="#6a7d93"></path></marker>
      <marker id="arrowCondition" markerWidth="10" markerHeight="10" refX="9" refY="3" orient="auto" markerUnits="strokeWidth"><path d="M0,0 L0,6 L9,3 z" fill="#2e86c1"></path></marker>
      <marker id="arrowRecover" markerWidth="10" markerHeight="10" refX="9" refY="3" orient="auto" markerUnits="strokeWidth"><path d="M0,0 L0,6 L9,3 z" fill="#cc3d3d"></path></marker>
    </defs>`;
  graphEl.innerHTML = `
    <div class="graph-tip">提示：拖动节点可手动整理布局；边和箭头会自动重绘。</div>
    <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet">
      ${defs}
      <g class="edge-layer"></g>
      <g class="node-layer"></g>
    </svg>`;
  const svg = graphEl.querySelector('svg');
  const edgeLayer = graphEl.querySelector('.edge-layer');
  const nodeLayer = graphEl.querySelector('.node-layer');
  const state = {
    nodes,
    edges,
    plan,
    width,
    height,
    positions,
    svg,
    edgeLayer,
    nodeLayer,
    dragging: null
  };
  drawGraph(state);
  enableGraphDrag(state);
  showNodeDetail(nodes[0].id);
}

function drawGraph(state) {
  state.edgeLayer.innerHTML = state.edges.map((edge, index) => renderEdge(edge, index, state.positions)).join('');
  state.nodeLayer.innerHTML = state.nodes.map(node => renderNode(node, state.positions[node.id], state.plan)).join('');
  state.nodeLayer.querySelectorAll('.graph-node').forEach(el => {
    el.addEventListener('click', () => showNodeDetail(el.dataset.node));
    el.addEventListener('pointerdown', event => startGraphDrag(event, el, state));
  });
}

function renderEdge(edge, index, positions) {
  const source = positions[edge.source];
  const target = positions[edge.target];
  if (!source || !target) return '';
  const color = edge.type === 'recovery' ? '#cc3d3d' : edge.type === 'condition' ? '#2e86c1' : '#6a7d93';
  const marker = edge.type === 'recovery' ? 'arrowRecover' : edge.type === 'condition' ? 'arrowCondition' : 'arrow';
  const dash = edge.type === 'condition' ? 'stroke-dasharray="7 5"' : edge.type === 'parallel' ? 'stroke-dasharray="2 6"' : edge.type === 'recovery' ? 'stroke-dasharray="6 5"' : '';
  const label = escapeHtml(edge.condition || edge.type || 'edge');
  if (edge.source === edge.target) {
    const d = `M ${source.x + 78} ${source.y - 24} C ${source.x + 170} ${source.y - 110}, ${source.x + 235} ${source.y + 40}, ${source.x + 88} ${source.y + 36}`;
    return `<path class="edge-path" data-edge="${escapeHtml(edge.id || index)}" d="${d}" fill="none" stroke="${color}" stroke-width="2.4" ${dash} marker-end="url(#${marker})"></path><text class="edge-label" x="${source.x + 118}" y="${source.y - 54}">${label}</text>`;
  }
  const route = edgeRoute(source, target, index);
  return `<path class="edge-path" data-edge="${escapeHtml(edge.id || index)}" d="${route.d}" fill="none" stroke="${color}" stroke-width="2.2" ${dash} marker-end="url(#${marker})"></path><text class="edge-label" x="${route.labelX}" y="${route.labelY}">${label}</text>`;
}

function edgeRoute(source, target, index) {
  const dx = target.x - source.x;
  const dy = target.y - source.y;
  const distance = Math.max(1, Math.hypot(dx, dy));
  const unitX = dx / distance;
  const unitY = dy / distance;
  const start = { x: source.x + unitX * 86, y: source.y + unitY * 42 };
  const end = { x: target.x - unitX * 90, y: target.y - unitY * 44 };
  const normalX = -unitY;
  const normalY = unitX;
  const offset = ((index % 5) - 2) * 18;
  const curve = Math.max(26, Math.min(90, distance * 0.18)) + offset;
  const controlX = (start.x + end.x) / 2 + normalX * curve;
  const controlY = (start.y + end.y) / 2 + normalY * curve;
  return {
    d: `M ${start.x} ${start.y} Q ${controlX} ${controlY} ${end.x} ${end.y}`,
    labelX: controlX - 28,
    labelY: controlY - 8
  };
}

function renderNode(node, position, plan) {
  const color = node.actor_type === 'UAV' ? '#2e86c1' : node.actor_type === 'UGV' ? '#d88921' : node.actor_type === 'DOG' ? '#1d9a6c' : '#667085';
  const binding = (plan.bindings || []).find(b => b.node_id === node.id);
  return `<g class="graph-node" data-node="${escapeHtml(node.id)}" transform="translate(${position.x - 76}, ${position.y - 38})">
    <rect rx="16" ry="16" width="152" height="76" fill="${color}"></rect>
    <text x="14" y="24">${escapeHtml(node.id)} · ${escapeHtml(node.actor_type)}</text>
    <text x="14" y="46">${escapeHtml(node.task_type)}</text>
    <text x="14" y="64" style="font-size:11px;opacity:.9">${binding ? escapeHtml(binding.robot_id) : '未绑定'}</text>
  </g>`;
}

function enableGraphDrag(state) {
  state.svg.addEventListener('pointermove', event => moveGraphDrag(event, state));
  state.svg.addEventListener('pointerup', event => endGraphDrag(event, state));
  state.svg.addEventListener('pointercancel', event => endGraphDrag(event, state));
  state.svg.addEventListener('mouseleave', event => endGraphDrag(event, state));
}

function startGraphDrag(event, element, state) {
  event.preventDefault();
  const nodeId = element.dataset.node;
  const point = svgPoint(event, state.svg);
  const position = state.positions[nodeId];
  state.dragging = { nodeId, offsetX: point.x - position.x, offsetY: point.y - position.y };
  element.classList.add('dragging');
  element.setPointerCapture?.(event.pointerId);
}

function moveGraphDrag(event, state) {
  if (!state.dragging) return;
  const point = svgPoint(event, state.svg);
  const nodeId = state.dragging.nodeId;
  state.positions[nodeId] = {
    x: clamp(point.x - state.dragging.offsetX, 95, state.width - 95),
    y: clamp(point.y - state.dragging.offsetY, 55, state.height - 55)
  };
  drawGraph(state);
}

function endGraphDrag(event, state) {
  if (!state.dragging) return;
  state.nodeLayer.querySelectorAll('.graph-node.dragging').forEach(el => el.classList.remove('dragging'));
  state.dragging = null;
}

function svgPoint(event, svg) {
  const point = svg.createSVGPoint();
  point.x = event.clientX;
  point.y = event.clientY;
  const matrix = svg.getScreenCTM();
  return matrix ? point.matrixTransform(matrix.inverse()) : { x: point.x, y: point.y };
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function layout(nodes, edges, width, height) {
  const positions = {};
  if (nodes.length === 1) {
    positions[nodes[0].id] = { x: width / 2, y: height / 2 };
    return positions;
  }
  const centerY = height / 2;
  const lanes = { UAV: 135, UGV: centerY, DOG: height - 135, SYSTEM: height - 70 };
  const byActor = nodes.reduce((acc, node) => {
    const key = lanes[node.actor_type] == null ? 'SYSTEM' : node.actor_type;
    acc[key] = acc[key] || [];
    acc[key].push(node);
    return acc;
  }, {});
  Object.entries(byActor).forEach(([actor, actorNodes]) => {
    const gap = (width - 240) / Math.max(1, actorNodes.length - 1);
    actorNodes.forEach((node, index) => {
      positions[node.id] = {
        x: actorNodes.length === 1 ? width / 2 : 120 + index * gap,
        y: lanes[actor] + (index % 2 === 0 ? 0 : 34)
      };
    });
  });
  const first = nodes[0];
  if (first && positions[first.id]) positions[first.id].x = Math.min(positions[first.id].x, 160);
  return positions;
}

function showNodeDetail(nodeId) {
  const node = result?.task_graph?.nodes?.find(n => n.id === nodeId);
  if (!node) return;
  const binding = result?.execution_plan?.bindings?.find(b => b.node_id === nodeId);
  const evidence = node.evidence;
  const raw = result?.task_graph?.raw_text || taskText.value || '';
  const highlighted = evidence?.start >= 0
    ? `${escapeHtml(raw.slice(0, evidence.start))}<mark>${escapeHtml(raw.slice(evidence.start, evidence.end))}</mark>${escapeHtml(raw.slice(evidence.end))}`
    : '未找到证据片段';
  detailEl.innerHTML = `<div class="kv">
    <div><b>节点</b>：${escapeHtml(node.id)} / ${escapeHtml(node.task_type)} / ${escapeHtml(node.actor_type)}</div>
    <div><b>参数</b>：<code>${escapeHtml(JSON.stringify(node.params || {}))}</code></div>
    <div><b>原文证据</b>：${highlighted}</div>
    <div><b>接口绑定</b>：${binding ? `${escapeHtml(binding.robot_id)} · ${escapeHtml(binding.ros_interface.type)} · <code>${escapeHtml(binding.ros_interface.name)}</code>` : '未绑定'}</div>
    <div><b>接口参数</b>：<code>${binding ? escapeHtml(JSON.stringify(binding.interface_params || {})) : '无'}</code></div>
  </div>`;
}

function renderValidation(report) {
  if (!report) {
    validationEl.innerHTML = '<div class="report-warn">后端未返回校验报告。</div>';
    return;
  }
  const items = [];
  items.push(`<div class="${report.overall_valid ? 'report-ok' : 'report-error'}">${report.overall_valid ? '校验通过' : '校验未通过'}：${escapeHtml(report.summary || '')}</div>`);
  if (report.errors?.length) items.push(...report.errors.map(e => `<div class="report-error"><strong>${escapeHtml(e.code)}</strong> ${escapeHtml(e.node_id || e.edge_id || '')}<br>${escapeHtml(e.message || '')}</div>`));
  if (report.warnings?.length) items.push(...report.warnings.map(w => `<div class="report-warn"><strong>${escapeHtml(w.code)}</strong> ${escapeHtml(w.node_id || '')}<br>${escapeHtml(w.message || '')}</div>`));
  if (!report.errors?.length && !report.warnings?.length) items.push('<div class="report-ok">Schema、DAG、证据、能力契约和接口映射检查均无阻断错误。</div>');
  validationEl.innerHTML = items.join('');
}

function renderSchedule(plan) {
  const schedule = plan.schedule || [];
  const unmapped = plan.unmapped || [];
  scheduleEl.innerHTML = (schedule.length ? schedule.map(step => {
    const b = step.binding;
    return `<div class="step">
      <strong>Step ${step.order} · ${escapeHtml(step.node_id)}</strong>
      ${b ? `<span>${escapeHtml(b.robot_id)} 调用 <code>${escapeHtml(b.ros_interface.name)}</code></span><span>参数：<code>${escapeHtml(JSON.stringify(b.interface_params || {}))}</code></span>` : '<span>暂无可执行绑定</span>'}
    </div>`;
  }).join('') : '<div class="step">暂无调度步骤。</div>') + (unmapped.length ? `<div class="report-warn">未映射节点：${escapeHtml(JSON.stringify(unmapped))}</div>` : '');
}

function renderGeneratedCode(codegen) {
  if (!codegen) {
    if (codegenSummary) codegenSummary.textContent = '等待生成';
    if (codegenMeta) codegenMeta.innerHTML = '<div class="step">尚未生成 GeneratedRos2Code。</div>';
    if (codegenOut) codegenOut.textContent = '# 运行闭环后显示 ROS 2 Python 执行骨架';
    setCopyButton(false);
    return;
  }
  if (codegenSummary) codegenSummary.textContent = `${codegen.generation_mode || codegen.language || 'code'} · ${codegen.entrypoint || 'entrypoint'}`;
  if (codegenMeta) {
    const assumptions = (codegen.assumptions || []).map(item => `<li>${escapeHtml(item)}</li>`).join('');
    const safety = (codegen.safety_notes || []).map(item => `<li>${escapeHtml(item)}</li>`).join('');
    codegenMeta.innerHTML = `
      <div class="codegen-card"><strong>包名</strong><span>${escapeHtml(codegen.package_name || '')}</span></div>
      <div class="codegen-card"><strong>生成模式</strong><span>${escapeHtml(codegen.generation_mode || 'legacy')}</span></div>
      <div class="codegen-card"><strong>入口</strong><span>${escapeHtml(codegen.entrypoint || '')}</span></div>
      <div class="codegen-card"><strong>文件</strong><span>${escapeHtml((codegen.files || []).join('、') || '无')}</span></div>
      <div class="codegen-card wide"><strong>生成假设</strong><ul>${assumptions || '<li>无</li>'}</ul></div>
      <div class="codegen-card wide"><strong>安全提示</strong><ul>${safety || '<li>无</li>'}</ul></div>
    `;
  }
  if (codegenOut) codegenOut.textContent = codegen.code || '# 后端未返回代码内容';
  setCopyButton(Boolean(codegen.code));
}

function setCopyButton(enabled, label = '复制代码') {
  if (!copyCodeBtn) return;
  copyCodeBtn.disabled = !enabled;
  copyCodeBtn.textContent = label;
}

async function copyGeneratedCode() {
  const text = codegenOut?.textContent || '';
  if (!text.trim() || copyCodeBtn?.disabled) return;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
    }
    setCopyButton(true, '已复制');
    setTimeout(() => setCopyButton(true), 1400);
  } catch (error) {
    setCopyButton(true, '复制失败');
    setTimeout(() => setCopyButton(true), 1800);
  }
}

function renderRecovery(recovery) {
  if (!recovery) {
    recoveryEl.innerHTML = '<div class="recovery-card"><h3>暂无恢复计划</h3><p>运行后自动生成默认 low_battery 恢复计划。</p></div>';
    return;
  }
  recoveryEl.innerHTML = `
    <div class="recovery-card"><h3>异常事件</h3><p><strong>${escapeHtml(recovery.event?.event_type || '')}</strong><br>${escapeHtml(recovery.event?.robot_id || '')} · ${escapeHtml(recovery.event?.task_id || '')}<br>${escapeHtml(recovery.event?.message || '')}</p></div>
    <div class="recovery-card"><h3>受影响子图</h3><p>${escapeHtml((recovery.affected_subgraph || []).join('、') || '无')}</p></div>
    <div class="recovery-card"><h3>冻结任务</h3><p>${escapeHtml((recovery.frozen_tasks || []).join('、') || '无')}</p></div>
    <div class="recovery-card"><h3>替换结果</h3><p>替换机器人：<strong>${escapeHtml(recovery.replacement_robot || '无')}</strong><br>扰动代价：${escapeHtml(recovery.disturbance_cost ?? '无')}</p></div>
    <div class="recovery-card" style="grid-column: 1 / -1"><h3>恢复说明</h3><p>${escapeHtml(recovery.explanation || recovery.llm_strategy?.reasoning_summary || '')}</p></div>
  `;
}

function buildLowBatteryEvent() {
  const bindings = result?.execution_plan?.bindings || [];
  const selected = bindings.find(binding => bindingKey(binding) === failureBinding?.value) || bindings[0];
  const failedOrder = (result?.execution_plan?.schedule || [])
    .find(step => step.node_id === selected?.node_id)?.order ?? 1;
  const completed = (result?.execution_plan?.schedule || [])
    .filter(step => step.order < failedOrder && step.binding)
    .map(step => step.node_id);
  return {
    event_type: 'low_battery',
    robot_id: selected?.robot_id || null,
    task_id: selected?.node_id || null,
    interface_name: selected?.ros_interface?.name || null,
    completed_tasks: completed,
    message: `${selected?.robot_id || 'robot'} battery below threshold during ${selected?.node_id || 'task'}`
  };
}

function renderFailureBindings(bindings) {
  if (!failureBinding || !eventBtn) return;
  const previous = failureBinding.value;
  if (!bindings.length) {
    failureBinding.innerHTML = '<option value="">当前没有可模拟的任务绑定</option>';
    failureBinding.disabled = true;
    eventBtn.disabled = true;
    return;
  }
  failureBinding.innerHTML = bindings.map(binding => `
    <option value="${escapeHtml(bindingKey(binding))}">
      ${escapeHtml(binding.node_id)} · ${escapeHtml(binding.robot_id)} · ${escapeHtml(binding.task_type)}
    </option>
  `).join('');
  if (bindings.some(binding => bindingKey(binding) === previous)) {
    failureBinding.value = previous;
  }
  failureBinding.disabled = false;
  eventBtn.disabled = false;
}

function bindingKey(binding) {
  return `${binding?.node_id || ''}::${binding?.robot_id || ''}`;
}

function findRecoveryShadow(logs) {
  const entries = (logs || []).map(normalizeRunLog);
  return [...entries].reverse().find(entry =>
    entry.stage === 'KnowledgeGraphRecoveryShadow' && entry.direction === 'output'
  )?.payload || null;
}

function renderRecoveryShadow(shadow) {
  if (!recoveryShadowEl) return;
  if (!shadow) {
    recoveryShadowEl.innerHTML = '<div class="shadow-empty">运行恢复事件后，这里显示规则恢复与知识图谱恢复的对比。</div>';
    return;
  }
  const status = shadow.status || 'unknown';
  const matched = status === 'completed' && shadow.match === true;
  const tone = matched ? 'ok' : status === 'failed_open' ? 'warn' : 'bad';
  const differences = shadow.differences || [];
  recoveryShadowEl.innerHTML = `
    <div class="shadow-summary ${tone}">
      <div>
        <span class="badge ${matched ? '' : 'muted'}">${escapeHtml(status)}</span>
        <strong>${matched ? '规则恢复与 KG 恢复一致' : status === 'failed_open' ? 'KG 查询失败，原恢复流程未受影响' : '两套恢复结果存在差异'}</strong>
      </div>
      <p>差异项：${escapeHtml(differences.join('、') || '无')}${shadow.error ? `<br>${escapeHtml(shadow.error)}` : ''}</p>
    </div>
    ${renderRecoveryProjection('规则恢复', shadow.ruleRecovery)}
    ${renderRecoveryProjection('知识图谱恢复', shadow.kgRecovery)}
  `;
}

function renderRecoveryProjection(title, projection) {
  if (!projection) return '';
  return `
    <div class="shadow-projection">
      <h3>${escapeHtml(title)}</h3>
      <div><b>受影响：</b>${escapeHtml((projection.affectedTasks || []).join('、') || '无')}</div>
      <div><b>冻结：</b>${escapeHtml((projection.frozenTasks || []).join('、') || '无')}</div>
      <div><b>改绑：</b>${escapeHtml((projection.changedTasks || []).join('、') || '无')}</div>
      <div><b>保持：</b>${escapeHtml((projection.preservedTasks || []).join('、') || '无')}</div>
      <div><b>替代机器人：</b>${escapeHtml(projection.replacementRobot || '无')}</div>
      <div><b>扰动代价：</b>${escapeHtml(projection.disturbanceCost ?? '无')}</div>
    </div>
  `;
}

function showError(message) {
  validationEl.innerHTML = `<div class="report-error"><strong>接口调用失败</strong><br>${escapeHtml(message)}</div>`;
  jsonOut.textContent = JSON.stringify({ error: message }, null, 2);
}

function escapeHtml(text) {
  return String(text ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

runBtn.addEventListener('click', () => runPipeline());
eventBtn.addEventListener('click', async () => {
  if (!result) return;
  await runPipeline(buildLowBatteryEvent());
});
reloadContractsBtn?.addEventListener('click', () => loadContracts());
saveContractsBtn?.addEventListener('click', () => saveContracts());
copyCodeBtn?.addEventListener('click', () => copyGeneratedCode());

init();
