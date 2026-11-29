const base = 'http://127.0.0.1:8775/editor';
const key = 'mrt-editor-gazebo-run-v1';
const active = status => ['QUEUED', 'RUNNING'].includes(status);
const labels = { QUEUED:'正在连接 Ubuntu', RUNNING:'仿真运行中', COMPLETED:'已完成', FAILED:'运行失败', INTERRUPTED:'运行已中断',
  pending:'待执行', travelling:'行进中', waiting:'等待前置作业', working:'作业中', completed:'已完成' };

export function mountGazebo({ getPlan, esc }) {
  const el = id => document.getElementById(id);
  let run, runId, sending = false, timer, generation = 0, error = '';
  try { runId = localStorage.getItem(key); } catch {}
  function refresh() {
    const plan = getPlan();
    const same = Boolean(run && plan?.run_id === run.session_id);
    el('gz-send').disabled = !plan || sending || active(run?.status);
    el('gz-refresh').disabled = !runId || sending;
    el('gz-download').disabled = !run || active(run.status) || sending;
    el('gz-state').textContent = labels[run?.status] || '尚未发送';
    el('gz-message').textContent = [error, run && !same ? '上次计划的记录。' : '',
      run?.error, run ? `运行编号 ${run.run_id} · 位姿确认 ${run.acknowledged_poses} 次` :
      '先生成分配计划，再发送到 Ubuntu 中已启动的 Gazebo 工业场景。'].filter(Boolean).join(' ');
    el('gz-tasks').innerHTML = run?.tasks?.length ? '<div class="table-scroll"><table><thead><tr><th>作业</th><th>机器人</th><th>状态</th></tr></thead><tbody>' +
      run.tasks.map(t => `<tr><td>${esc(t.task_id)}</td><td>${esc(t.robot_id)}</td><td>${esc(labels[t.status] || t.status)}</td></tr>`).join('') + '</tbody></table></div>' : '';
  }
  async function request(path, options) {
    let response;
    try { response = await fetch(base + path, { ...options, cache:'no-store', signal:AbortSignal.timeout(10000) }); }
    catch { throw new Error('无法连接 Windows 上的 Gazebo 网关，请启动工作台服务后重试。'); }
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Gazebo 请求失败。');
    return data;
  }
  async function read() {
    clearTimeout(timer);
    if (!runId || sending) return;
    const version = ++generation;
    try {
      const result = await request('/runs/' + encodeURIComponent(runId));
      if (version !== generation) return;
      if (result.run_id !== runId) throw new Error('回执编号与当前运行不一致。');
      run = result; error = '';
    } catch (e) { if (version === generation) error = e.message; }
    if (version === generation) {
      refresh();
      if (active(run?.status)) timer = setTimeout(read, error ? 5000 : 1500);
    }
  }
  el('gz-send').onclick = async () => {
    const plan = getPlan();
    if (!plan || sending || active(run?.status)) return;
    clearTimeout(timer); ++generation; sending = true; error = ''; refresh();
    try {
      const data = await request('/send', {method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({source_schema:'task-editor-v1',session_id:plan.run_id,expected_graph_hash:plan.graph_hash})});
      if (data.session_id !== plan.run_id) throw new Error('返回记录与发送的计划不一致。');
      run = data; runId = data.run_id;
      try { localStorage.setItem(key, runId); } catch {}
    } catch (e) { error = e.message; }
    finally { sending = false; refresh(); if (active(run?.status)) timer = setTimeout(read, 500); }
  };
  el('gz-refresh').onclick = read;
  el('gz-download').onclick = () => {
    if (!run || active(run.status)) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(run, null, 2)], {type:'application/json'}));
    const link = document.createElement('a');
    link.href = url; link.download = run.run_id + '-receipt.json'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  refresh();
  if (runId) read();
  return { refresh };
}
