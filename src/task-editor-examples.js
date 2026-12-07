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
  {
    id: 'park-overheat', title: '园区夜间超温应急（第 6 章）', summary: '五区域、三类异构平台协同，A 区地面测温并复用同轮核查的 8 作业落地计划。',
    text: '园区A区配电厂房与B区储罐区触发夜间超温告警，C区北侧主干道光照不足且疑似有障。请先派无人机执行C区高空巡查，确认北侧干道安全；对A区开展设备温度诊断（系统可在完整地面测温与空中红外测温之间择优）并完成A区地面通道安全核查，若采用地面测温则允许同轮次地面安全核查合并复用，避免重复派车进入告警区；同步对B区开展完整地面测温。确认A区通道安全与设备温度后，从仓储中心向A区运送6kg重型抢修冷却物资；确认B区设备温度后，从仓储中心向B区运送2kg隔热密封备件；确认C区干道安全、A区通道安全且A区超温确诊后，从仓储中心向A区正后方的D区精密设备间运送1.5kg应急隔离检漏器材。',
    graph: graph(
      [
        task('T1', 'aerial_search', 'C', 7),
        task('T2', 'ground_inspect', 'A', 2),
        task('T3', 'thermal_ground', 'A', 10),
        task('T4', 'ground_inspect', 'B', 2),
        task('T5', 'thermal_ground', 'B', 10),
        task('T6', 'heavy_delivery', 'DEPOT', 9, 'A', 6),
        task('T7', 'light_delivery', 'DEPOT', 9, 'B', 2),
        task('T8', 'light_delivery', 'DEPOT', 9, 'D', 1.5),
      ],
      [['T2', 'T3'], ['T4', 'T5'], ['T2', 'T6'], ['T3', 'T6'], ['T5', 'T7'], ['T1', 'T8'], ['T2', 'T8'], ['T3', 'T8']],
    ),
    layout: {
      T1: { x: 55, y: 40 },
      T2: { x: 55, y: 175 },
      T4: { x: 55, y: 315 },
      T3: { x: 320, y: 175 },
      T5: { x: 320, y: 315 },
      T6: { x: 590, y: 80 },
      T8: { x: 590, y: 205 },
      T7: { x: 590, y: 330 },
    },
  },
];
