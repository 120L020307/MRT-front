export const SCHEMA = 'editable-task-graph-v1';
export const clone = value => JSON.parse(JSON.stringify(value));
export const blank = () => ({ schema: SCHEMA, nodes: [], edges: [] });
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
export function checkGraph(graph, catalog) {
  const errors = [];
  const unknown = (o, allowed, path) => { for (const key of Object.keys(o)) if (!allowed.includes(key)) errors.push(`${path} 包含暂不支持的字段「${key}」，未载入以避免丢失条件或层次信息。`); };
  if (!isObject(graph)) return ['任务图必须是一个对象。'];
  unknown(graph, ['schema', 'nodes', 'edges'], '任务图');
  if (graph.schema !== SCHEMA) errors.push('任务图格式版本不受支持。');
  if (!Array.isArray(graph.nodes) || !Array.isArray(graph.edges)) return [...errors, 'nodes 和 edges 必须为数组。'];
  if (graph.nodes.length > (catalog?.limits?.max_nodes ?? 24) || graph.edges.length > (catalog?.limits?.max_edges ?? 128)) errors.push('任务图超过当前可编辑数量上限。');
  const ids = new Set(), edgeIds = new Set(), pairs = new Set();
  const kinds = catalog ? new Set(catalog.kinds.map(k => k.id)) : null;
  const locations = catalog ? new Set(catalog.locations.map(k => k.id)) : null;
  for (const node of graph.nodes) {
    if (!isObject(node)) { errors.push('作业必须是对象。'); continue; }
    unknown(node, ['id', 'kind', 'source', 'destination', 'work', 'payload'], `作业 ${node.id ?? ''}`);
    if (typeof node.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(node.id) || ids.has(node.id)) errors.push('作业编号须以字母开头，仅含字母数字、下划线或短横线，且不能重复。');
    ids.add(node.id);
    if (typeof node.kind !== 'string' || (kinds && !kinds.has(node.kind))) errors.push(`作业 ${node.id} 的类型不在任务库中。`);
    for (const key of ['source', 'destination']) if (typeof node[key] !== 'string' || (locations && !locations.has(node[key]))) errors.push(`作业 ${node.id} 的地点无效。`);
    if (typeof node.work !== 'number' || !Number.isFinite(node.work) || node.work <= 0) errors.push(`作业 ${node.id} 的工作量必须大于 0。`);
    if (typeof node.payload !== 'number' || !Number.isFinite(node.payload) || node.payload < 0) errors.push(`作业 ${node.id} 的载荷不能小于 0。`);
  }
  const next = new Map([...ids].map(id => [id, []]));
  for (const edge of graph.edges) {
    if (!isObject(edge)) { errors.push('关系必须是对象。'); continue; }
    unknown(edge, ['id', 'source', 'target'], `关系 ${edge.id ?? ''}`);
    if (typeof edge.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(edge.id) || edgeIds.has(edge.id)) errors.push('关系编号格式无效或重复。');
    edgeIds.add(edge.id);
    if (!ids.has(edge.source) || !ids.has(edge.target) || edge.source === edge.target) errors.push(`关系 ${edge.id} 的起点与终点无效。`);
    else next.get(edge.source).push(edge.target);
    const pair = `${edge.source}\0${edge.target}`;
    if (pairs.has(pair)) errors.push('同一先后关系不能重复。');
    pairs.add(pair);
  }
  const visiting = new Set(), visited = new Set();
  function visit(id) { if (visiting.has(id)) return true; if (visited.has(id)) return false; visiting.add(id); for (const child of next.get(id) ?? []) if (visit(child)) return true; visiting.delete(id); visited.add(id); return false; }
  if ([...ids].some(visit)) errors.push('先后关系形成循环，请调整连线。');
  return [...new Set(errors)];
}
export function readDocument(value, catalog) {
  const wrapped = isObject(value) && Object.hasOwn(value, 'graph');
  if (wrapped) {
    const keys = Object.keys(value).filter(k => !['schema', 'graph', 'layout', 'metadata'].includes(k));
    if (keys.length) throw new Error(`文件包含未支持的信息「${keys.join('、')}」，未载入，原文件及当前草稿均保留。`);
    if (value.schema !== 'task-editor-document-v1') throw new Error('保存文件的格式版本不受支持。');
  }
  const graph = wrapped ? value.graph : value;
  const issues = checkGraph(graph, catalog);
  if (issues.length) throw new Error(issues.join('\n'));
  const layout = wrapped ? value.layout ?? {} : {};
  if (!isObject(layout)) throw new Error('布局数据必须为对象。');
  for (const [id, pos] of Object.entries(layout)) if (!graph.nodes.some(n => n.id === id) || !isObject(pos) || !Number.isFinite(pos.x) || !Number.isFinite(pos.y) || Object.keys(pos).some(k => !['x', 'y'].includes(k))) throw new Error(`作业 ${id} 的布局数据无效，文件未载入。`);
  const metadata = wrapped ? value.metadata ?? {} : {};
  if (!isObject(metadata)) throw new Error('来源记录必须为对象，文件未载入。');
  if (metadata.id !== undefined && (typeof metadata.id !== 'string' || !/^draft-[0-9a-f-]{36}$/.test(metadata.id))) throw new Error('草稿来源编号无效。');
  if (metadata.origin !== undefined && !['manual','model'].includes(metadata.origin)) throw new Error('草稿来源类型无效。');
  if (metadata.source_text !== undefined && typeof metadata.source_text !== 'string') throw new Error('草稿原文必须为文字。');
  return { graph: clone(graph), layout: clone(layout), metadata: clone(metadata) };
}
export class EditorState {
  constructor() { this.graph = blank(); this.layout = {}; this.metadata = {}; this.revision = 0; this.past = []; this.future = []; this.validation = null; this.plan = null; this.stale = false; this.request = 0; }
  snapshot() { return clone({ graph: this.graph, layout: this.layout, metadata: this.metadata }); }
  apply(doc, record = true, source = 'manual') {
    const changed = JSON.stringify(doc.graph) !== JSON.stringify(this.graph);
    if (record) { this.past.push(this.snapshot()); if(this.past.length>80)this.past.shift(); this.future = []; }
    this.graph = clone(doc.graph); this.layout = clone(doc.layout); this.metadata = clone(doc.metadata ?? {});
    if (changed) { this.revision++; this.validation = null; this.stale = Boolean(this.plan); if (source === 'manual' && this.metadata.origin === 'model') this.metadata.manually_edited = true; }
    return changed;
  }
  undo() { if (!this.past.length) return; this.future.push(this.snapshot()); this.apply(this.past.pop(), false); }
  redo() { if (!this.future.length) return; this.past.push(this.snapshot()); this.apply(this.future.pop(), false); }
  token() { return { revision: this.revision, request: ++this.request }; }
  accepts(token) { return token.revision === this.revision && token.request === this.request; }
  document() { return { schema: 'task-editor-document-v1', ...this.snapshot() }; }
}
