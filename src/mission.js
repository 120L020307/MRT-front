const byId = id => document.getElementById(id);
let source = null;
let current = null;
const labels = { observe: '无人机巡检', recheck: '地面复查' };
const outcomes = { completed: '已完成', partial: '部分完成', infeasible: '当前条件下不可恢复', execution_failed: '执行未达成目标', no_feasible_plan_within_budget: '预算内未找到计划' };
const reasons = { explicit_input_valid_at_dispatch: '观察有效，可以读取', evidence_revalidate: '区域变化，需要重新观察', evidence_invalid: '原观察已失效', evidence_age_limit_exceeded: '观察已过期', evidence_digest_mismatch: '版本校验不一致', missing_evidence: '未找到保存的观察', consumer_value_precondition_unsatisfied: '观察未发现异常，不满足本次异常复查条件' };
const solverLabels = { OPTIMAL: '已求得最优计划', FEASIBLE: '已找到可行计划', INFEASIBLE: '已证明当前模型无解', UNKNOWN: '未确定', BUDGET_EXHAUSTED: '计算预算已用完' };

function sample() {
  return {
    requests: [
      { id: 'observe', capability: 'inspect_area', params: { area: 'C区', mode: '巡检' }, duration: 2, originalRobot: 'UAV-01' },
      { id: 'recheck', capability: 'recheck_area', params: { area: 'C区', source: 'observe' }, duration: 2, originalRobot: 'UGV-01' }
    ],
    goals: [{ id: 'confirmed_anomaly', terminals: ['recheck'], required: true }], horizon: 8,
    evidenceLinks: [{ consumer: 'recheck', producer: 'observe', maxAgeMs: 60000, expectedValue: true }],
    simulationResults: { observe: { anomaly_detected: true } }, solverSeconds: 1, millisecondsPerUnit: 2
  };
}

function recovery(kind) {
  const request = sample();
  if (kind === 'negative') { request.simulationResults.observe.anomaly_detected = false; return request; }
  const observation = source.execution.results.observe;
  const sha = source.executionResultDigests.observe;
  request.savedResults = { [sha]: observation };
  request.evidenceLinks[0].savedReference = { producerRunId: source.runId, sha256: sha };
  request.robotStates = Object.fromEntries(Object.entries(source.execution.robot_states).map(([id, state]) => [id, {
    battery: state.battery, online: id !== 'UAV-01' && !(['reuse', 'infeasible'].includes(kind) && id === 'UAV-02')
  }]));
  if (kind !== 'reuse') request.events = [{ event_id: 'demo-region-change', event_type: 'region_changed',
    timestamp_ms: observation.execution_provenance.finished_at_ms, time_basis: 'host_wall_ms',
    affected_regions: ['C区'], source: 'explicit frontend scenario', evidence: 'Declared synthetic region change after observation' }];
  return request;
}

function cell(parent, value, tag = 'td') {
  const el = document.createElement(tag); el.textContent = String(value); parent.append(el); return el;
}

function render(result) {
  current = result;
  byId('missionMetrics').replaceChildren();
  const metrics = [['业务目标', outcomes[result.outcome] || result.outcome], ['实际执行动作', result.execution?.completed?.length || 0],
    ['求解状态', solverLabels[result.solver.status] || result.solver.status], ['计算时间', `${(result.solver.wall_seconds * 1000).toFixed(1)} ms`]];
  for (const [label, value] of metrics) {
    const card = document.createElement('div'); card.className = 'mission-metric';
    cell(card, label, 'span'); cell(card, value, 'strong'); byId('missionMetrics').append(card);
  }
  const evidence = byId('missionEvidence'); evidence.className = ''; evidence.replaceChildren();
  for (const decision of result.evidenceDecisions) {
    const row = document.createElement('div'); row.className = 'mission-evidence-row';
    const checks = [...decision.saved_checks, ...(result.execution?.input_checks?.[decision.consumer] || []).filter(c => c.state !== 'valid')];
    const why = [...new Set(checks.map(c => reasons[c.reason] || c.reason))].join('；');
    row.textContent = `${labels[decision.consumer] || decision.consumer}：${decision.reuse ? '复用保存的有效观察' : '需要执行巡检获取观察'}${why ? `。检查：${why}` : ''}。`;
    evidence.append(row);
  }
  if (!result.evidenceDecisions.length) evidence.textContent = '本轮只执行巡检、保存观察，尚未派发地面复查。';
  byId('missionRows').replaceChildren();
  for (const task of result.problem.tasks) {
    const row = document.createElement('tr'); const actual = result.execution?.dispatch?.[task.id];
    const done = result.execution?.results?.[task.id];
    const state = result.execution?.failed?.includes(task.id) ? '失败或阻止执行' : done ? '完成' : result.outcome === 'infeasible' ? '没有可行计划' : '未执行';
    const sha = done?.execution_input_receipt?.anomaly?.sha256;
    [labels[task.id] || task.id, done?.robot_id || '—', state, actual?.started_offset_ms?.toFixed(2) ?? '—',
      actual?.finished_offset_ms?.toFixed(2) ?? '—', sha ? `${sha.slice(0, 16)}…` : '—'].forEach(value => cell(row, value));
    byId('missionRows').append(row);
  }
  byId('missionJson').textContent = JSON.stringify(result, null, 2);
  byId('downloadMission').disabled = false;
}

async function run(initial) {
  byId('initialMission').disabled = true; byId('recoverMission').disabled = true;
  byId('missionStatus').textContent = '正在生成计划并执行，请稍候…';
  try {
    let request;
    if (initial) {
      source = null;
      request = sample(); request.requests = request.requests.slice(0, 1); request.evidenceLinks = [];
      request.goals = [{ id: 'observation_saved', terminals: ['observe'], required: true }];
    } else request = recovery(byId('recoveryKind').value);
    const response = await fetch('/api/missions/execute', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || '本地任务运行失败');
    if (initial && result.missionComplete) source = result;
    render(result);
    byId('missionStatus').textContent = `${outcomes[result.outcome] || result.outcome}。运行编号：${result.runId}`;
  } catch (error) { byId('missionStatus').textContent = error.message; }
  finally { byId('initialMission').disabled = false; byId('recoverMission').disabled = !source; }
}

byId('initialMission').addEventListener('click', () => run(true));
byId('recoverMission').addEventListener('click', () => run(false));
byId('downloadMission').addEventListener('click', () => {
  if (!current) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(current, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a'); link.href = url; link.download = `${current.runId}.json`; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
