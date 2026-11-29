const task = (id, kind, source, work, destination = source, payload = 0) => ({ id, kind, source, destination, work, payload });
const graph = (nodes, pairs) => ({ schema: 'editable-task-graph-v1', nodes, edges: pairs.map(([source, target], i) => ({ id: `E${i + 1}`, source, target })) });

// Preset graphs are authored examples, not language-model output.
export const examples = [
  {
    id: 'inspection', title: '顺序巡检', summary: '先巡检，再热成像检查。适合熟悉节点与连线。',
    text: '先在 A 区地面巡检，工作量 35；完成后在 A 区地面热成像，工作量 22。两项均不携货，全部必做。',
    graph: graph([task('T1', 'ground_inspect', 'A', 35), task('T2', 'thermal_ground', 'A', 22)], [['T1', 'T2']]),
    layout: { T1: { x: 65, y: 100 }, T2: { x: 325, y: 100 } },
  },
  {
    id: 'air-ground', title: '空地协作', summary: '空中搜索与地面巡检可并行，两项完成后再复查。',
    text: '在 B 区空中搜索，工作量 31；在 C 区地面巡检，工作量 29。这两项无先后关系；两项都完成后，在 C 区地面热成像复查，工作量 22。全部必做，均不携货，无其他先后关系。',
    graph: graph([task('T1', 'aerial_search', 'B', 31), task('T2', 'ground_inspect', 'C', 29), task('T3', 'thermal_ground', 'C', 22)], [['T1', 'T3'], ['T2', 'T3']]),
    layout: { T1: { x: 65, y: 55 }, T2: { x: 65, y: 215 }, T3: { x: 325, y: 135 } },
  },
  {
    id: 'inspection-delivery', title: '巡检配送', summary: '巡检后运送物资，再检查到达区域，体验载荷约束。',
    text: '先在 D 区地面巡检，工作量 35，不携货；完成后从 D 区向 A 区重载配送 8 kg 物资，配送工作量 24；配送结束后在 A 区地面热成像，工作量 22，不携货。全部必做，无其他先后关系。',
    graph: graph([task('T1', 'ground_inspect', 'D', 35), task('T2', 'heavy_delivery', 'D', 24, 'A', 8), task('T3', 'thermal_ground', 'A', 22)], [['T1', 'T2'], ['T2', 'T3']]),
    layout: { T1: { x: 65, y: 100 }, T2: { x: 325, y: 100 }, T3: { x: 585, y: 100 } },
  },
];
