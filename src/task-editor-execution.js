// The adapter advances only when requested. No physical robot commands are sent.
export function mountExecution({ api, esc, say, getPlan, usable }) {
  const $ = id => document.getElementById(id);
  const storageKey = 'mrt-task-editor-last-simulation-v1';
  let session = null, busy = false, automatic = false, timer = null;
  const labels = { RUNNING: '执行中', PAUSED: '故障暂停', COMPLETED: '已完成', CANCELLED: '已终止', WAITING: '等待机器人', TRAVELLING: '行进中', WAITING_DEPENDENCIES: '等待前置作业', FAILED: '失败' };
  const eventLabels = { SESSION_STARTED: '开始模拟', TRAVEL_STARTED: '开始行进', ARRIVED: '到达作业地点', STARTED: '开始作业', COMPLETED: '作业完成', FAILED: '注入短暂故障', SESSION_PAUSED: '全部模拟机器人暂停', RECOVERED: '故障恢复，重试失败作业', SESSION_COMPLETED: '全部作业完成', SESSION_CANCELLED: '模拟已终止' };
  const connected = () => Boolean(session && usable() && session.plan_run_id === getPlan()?.run_id && session.graph_hash === getPlan()?.graph_hash);
  const stopAuto = () => { automatic = false; clearTimeout(timer); timer = null; };
  const time = value => value == null ? '—' : (value / (session?.time_basis?.ticks_per_model_unit ?? 100)).toFixed(2);

  function refresh() {
    const current = connected();
    if (!current || session?.status !== 'RUNNING') stopAuto();
    $('sim-start').disabled = busy || !usable() || (current && ['RUNNING', 'PAUSED'].includes(session.status));
    $('sim-step').disabled = busy || automatic || !current || session.status !== 'RUNNING';
    $('sim-auto').disabled = busy || automatic || !current || session.status !== 'RUNNING';
    $('sim-stop-auto').disabled = !automatic;
    $('sim-recover').disabled = busy || !current || session.status !== 'PAUSED';
    $('sim-cancel').disabled = busy || !session || !['RUNNING', 'PAUSED'].includes(session.status);
    $('sim-history').disabled = busy;
    $('sim-export').disabled = !session || busy;
    const running = Object.values(session?.nodes ?? {}).filter(node => node.status === 'RUNNING');
    const old = $('sim-fault-node').value;
    $('sim-fault-node').innerHTML = '<option value="">选择正在执行的作业</option>' + running.map(node => `<option value="${esc(node.id)}">${esc(node.id)} · ${esc(node.robot_id)}</option>`).join('');
    $('sim-fault-node').value = running.some(node => node.id === old) ? old : running[0]?.id ?? '';
    $('sim-fault-node').disabled = busy || automatic || !current || session.status !== 'RUNNING';
    $('sim-fail').disabled = $('sim-fault-node').disabled || !running.length;
    $('sim-status').textContent = session ? `${labels[session.status]}${current ? '' : ' · 历史记录'}` : '尚未模拟';
    $('sim-status').className = `badge ${session?.status === 'COMPLETED' ? 'good' : session?.status === 'PAUSED' ? 'warn' : ''}`;
    $('sim-binding').textContent = !session ? '生成分配计划后开始模拟。' : current ? '使用当前分配计划。每次推进到下一个状态变化时刻。' : '此记录未绑定当前计划，仅供查看或导出。请为当前任务重新生成计划并开始模拟。';
    if (!session) return;
    const nodes = Object.values(session.nodes), completed = nodes.filter(node => node.status === 'COMPLETED').length;
    $('sim-progress').textContent = `已完成 ${completed} / ${nodes.length} · 模拟时间 ${time(session.tick)} · 原计划总时长 ${time(session.planned_makespan_tick)}（模型时间单位）`;
    $('sim-table').innerHTML = `<div class="table-scroll"><table><thead><tr><th>作业</th><th>机器人</th><th>状态</th><th>尝试次数</th><th>本次开始</th><th>完成</th></tr></thead><tbody>${nodes.map(node => `<tr><td>${esc(node.id)}</td><td>${esc(node.robot_id)}</td><td><span class="sim-node-status status-${esc(node.status)}">${esc(labels[node.status])}</span></td><td>${node.attempts}</td><td>${time(node.start_tick)}</td><td>${time(node.end_tick)}</td></tr>`).join('')}</tbody></table></div>`;
    $('sim-log').innerHTML = session.events.slice(-80).reverse().map(event => `<li><time>${time(event.tick)}</time><span>${esc(event.node_id ?? '')} ${esc(eventLabels[event.kind] ?? event.kind)}${event.attempt ? `（第 ${event.attempt} 次）` : ''}${event.repair_ticks ? `，恢复耗时 ${time(event.repair_ticks)}` : ''}</span></li>`).join('');
  }

  async function command(operation, extras = {}) {
    if (busy) return;
    if (operation === 'start' && !usable()) return say('请先校验并生成当前任务的计划。', true);
    if (!['start', 'read', 'cancel'].includes(operation) && !connected()) return say('当前图与模拟计划不一致，请重新开始模拟。', true);
    if (operation !== 'step') stopAuto();
    const plan = getPlan();
    let body;
    if (operation === 'start') body = { operation, plan_run_id: plan.run_id, expected_graph_hash: plan.graph_hash, expected_domain_hash: plan.domain_hash };
    else if (operation === 'read') body = { operation, ...extras };
    else body = { operation, session_id: session.session_id, version: session.version, ...extras };
    busy = true; refresh();
    try {
      session = await api('simulation', body);
      try { localStorage.setItem(storageKey, session.session_id); } catch { /* Export remains available. */ }
      if (session.status === 'COMPLETED') say('模拟执行完成。状态和事件记录可以导出，未向实体机器人下发命令。');
      else if (operation === 'fail') say('已注入短暂故障，模拟已暂停。设置恢复耗时后，可恢复并重试失败作业。');
      else if (operation === 'recover') say('失败作业已由原机器人重新开始，已完成作业保持完成。');
      else if (operation === 'start') say('模拟已开始。可逐步推进，或自动推进到完成。');
    } catch (error) { stopAuto(); say(`模拟操作未完成：${error.message}。可点击“查看上次记录”同步服务端状态。`, true); }
    finally {
      busy = false; refresh();
      if (automatic && connected() && session.status === 'RUNNING') timer = setTimeout(() => command('step'), 650);
    }
  }
  $('sim-start').onclick = () => command('start');
  $('sim-step').onclick = () => command('step');
  $('sim-auto').onclick = () => { automatic = true; command('step'); };
  $('sim-stop-auto').onclick = () => { stopAuto(); refresh(); };
  $('sim-fail').onclick = () => command('fail', { node_id: $('sim-fault-node').value });
  $('sim-recover').onclick = () => {
    const duration = Number($('sim-repair').value), ticks = Math.round(duration * (session?.time_basis?.ticks_per_model_unit ?? 100));
    if (!Number.isFinite(duration) || duration <= 0 || ticks < 1 || ticks > 100000) return say('恢复耗时须为 0.01 至 1000 个模型时间单位。', true);
    command('recover', { repair_ticks: ticks });
  };
  $('sim-cancel').onclick = () => command('cancel');
  $('sim-history').onclick = () => {
    let sessionId;
    try { sessionId = localStorage.getItem(storageKey); } catch { return say('无法读取本地记录编号。', true); }
    if (!sessionId) return say('当前浏览器尚未保存模拟记录。');
    command('read', { session_id: sessionId });
  };
  $('sim-export').onclick = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(session, null, 2)], { type: 'application/json' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = '任务模拟执行记录.json'; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  window.addEventListener('pagehide', stopAuto);
  refresh();
  return { refresh };
}
