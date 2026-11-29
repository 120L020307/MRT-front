# 多机器人任务工作台前端

更新时间：2026 年 11 月 30 日。当前主要使用 `task-editor.html`，用于描述或手工编排任务、查看分配，并向 Ubuntu Gazebo 发送计划。

## 启动和打开

在 Windows PowerShell 中运行：

```powershell
cd D:\IdeaProject\mrt_sim_ubuntu_source
powershell -ExecutionPolicy Bypass -File .\scripts\start-task-editor.ps1
```

启动脚本会检查并按需启动编辑器后端、前端和 Gazebo 网关。默认前端地址为 [任务图编辑器](http://127.0.0.1:5174/task-editor.html)。脚本依赖本机 Node.js 和 `D:\IdeaProject\multiRobotTaskProject\rl-training\.venv` 中的 Python 环境。若已有服务占用端口，脚本会检查其接口是否匹配；出现占用或启动失败时查看 `D:\IdeaProject\mrt_sim_ubuntu_source\run-artifacts\task-editor-startup\` 下的日志。

`dev-server.js` 直接提供本目录文件并代理后端接口。独立启动时它默认使用 5173 和后端 5199；上述启动脚本会为当前版本设置前端 5174、后端 5198。不要把两个启动方式的默认端口混用。`npm run build` 使用 Vite，需与所安装 Vite 版本兼容的 Node.js；本机 Node 18 构建时曾因版本不兼容失败。

## 使用任务编辑器

1. 查看当前规划配置的机器人、能力和地点，或点击“顺序巡检”“空地协作”“巡检配送”加载可编辑示例。示例直接载入，不调用模型。
2. 也可以输入任务描述并点击“生成任务草稿”。请写明地点、作业顺序、工作量和配送载荷。模型生成需要服务进程可访问模型接口并配置凭据。
3. 点击或拖入任务库作业，拖动节点调整布局，用节点端口或右侧表单连接先后关系。选中节点后在右侧修改参数并点击“应用参数”。支持撤销、重做、自动排列和缩放。
4. 点击“校验任务图”，通过后点击“生成分配计划”。任务修改后需要重新校验和规划。可以保存、载入 JSON，也可以恢复浏览器本地草稿。
5. “模拟执行与恢复”是离散事件执行，可逐事件或自动推进。执行中的作业可注入短暂故障，恢复后原机器人重试该作业，已完成作业保留。可导出事件记录。
6. 在已准备好的 Ubuntu Gazebo 场景中，可点击“发送当前计划到 Gazebo”，查看任务状态并下载回执。Ubuntu 场景准备方法见下文。

当前编辑器支持全部必做的静态有向无环任务图，包含任务类型、起终点、工作量、载荷和先后关系。A、B、C、D、DEPOT 与 15 台机器人来自规划配置，机器人列表不代表实时在线状态。模型时间尚未标定为真实时间。条件分支、可选任务、截止时间、电量约束和指定机器人要求不属于此编辑器当前支持的输入范围。

## 连接 Ubuntu Gazebo

本机配置使用 VMware Ubuntu 22.04、ROS 2 Humble、用户 `joyll`，地址 `192.168.242.139`。虚拟机需要开机、桌面已登录，Windows 可通过 SSH 免密登录，且 Ubuntu 中存在 `~/mrt_chapter5_scene_v1`。若 IP 或账户变化，需要同步调整 `mrt_sim_ubuntu_source/scripts/editor_gazebo_gateway.py` 的配置并重启网关。

在 Ubuntu 桌面打开终端，运行以下命令并保持终端开启：

```bash
source /opt/ros/humble/setup.bash
cd ~/mrt_chapter5_scene_v1
export IGN_GAZEBO_RESOURCE_PATH="$PWD/models/fuel_industrial:$PWD/models${IGN_GAZEBO_RESOURCE_PATH:+:$IGN_GAZEBO_RESOURCE_PATH}"
export IGN_PARTITION=mrt_editor_scene
export GZ_PARTITION="$IGN_PARTITION"
ign gazebo -r --render-engine ogre "$PWD/worlds/mrt_chapter5_industrial.sdf" &
ros2 run ros_gz_bridge parameter_bridge '/world/mrt_chapter5_industrial/set_pose@ros_gz_interfaces/srv/SetEntityPose'
```

场景和位姿服务就绪后，在工作台生成计划并发送。网关会通过 SSH 启动 Ubuntu 执行程序，页面显示回放状态。若提示连接失败，检查虚拟机、SSH、IP 与 Ubuntu 场景；若提示位姿服务未就绪，检查上述终端中的 Gazebo 和桥接程序。网关只负责连接和执行，不会替你启动 Gazebo 窗口。

Gazebo 当前按分配计划通过位姿服务回放模型运动，作业状态按计划推进。回执确认位姿请求和状态，尚不代表自主导航、真实热成像采集或实体机器人执行。

## 文件与服务

| 项目 | 用途 |
| --- | --- |
| `task-editor.html`、`src/task-editor*.js`、`src/task-editor.css` | 当前任务图工作台、状态和 Gazebo 回执界面 |
| `dev-server.js` | 静态页面与后端代理 |
| `../multiRobotTaskProject/engineering/task_editor_v1/` | 当前编辑器后端和离散事件执行 |
| `../mrt_sim_ubuntu_source/scripts/editor_gazebo_gateway.py` | Windows 本地 Gazebo 网关，默认端口 8775 |
| `../mrt_sim_ubuntu_source/run-artifacts/workbench-execution/` | Gazebo 运行状态、计划及回执 |

`chapter5.html`、`foundation.html`、`planning.html` 和 `index.html` 是此前的独立页面，部分使用不同后端和数据契约。第五章页面保留条件场景和恢复快照相关功能，使用时应检查对应服务；它们尚未与当前编辑器统一为同一工作流。

编辑器入口在 2026 年 11 月 29 日通过页面发送、状态刷新、回执下载及旧计划失效检查。自然语言到 Gazebo 的三作业案例和页面发送的两作业案例分别运行，证据位于上述 `workbench-execution` 目录。

前端 `.gitignore` 排除了依赖和构建目录。已暂存的 `node_modules`、`dist` 文件不会因忽略规则自动取消暂存，提交前需检查暂存区。
