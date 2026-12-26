# Roughly Here 中文实验版

[在线体验](https://roughly-here-9ky.pages.dev) · [JS 库接口](packages/latency-atlas/README.md)

原创代码按 [MIT](LICENSE) 开源。第三方数据 `cables.json`、`cities.json`、`endpoints.js`、`places.js` 和 `grid.js` 保留原有权利及许可，详见下文。

使用 Node.js 22.12+，运行 `npm ci` 和 `npm run dev`。`npm test` 运行离线测试，`npm run build` 输出 `dist/`。推送到 `Sunwuyuan/roughly-here` 的 `main` 分支后，Cloudflare 的 `wuyuan` 账户会自动测试、构建并发布到 Pages 项目 `roughly-here`。

`packages/latency-atlas` 是独立的 ESM 工作区。`App.vue` 调用它并处理界面状态、可选 GPS 比对和剪贴板操作。`Globe.vue` 使用 D3 正射投影绘制可旋转地球、海缆、节点和估算热区。连线表示大圆弧，不能据此推断真实路由。

## 数据与验证

参考 [Gage Berghoff 的 Roughly Here](https://roughlyhere.com/) 公开浏览器版本 `index-BpSlTzmT.js`。分析公开脚本中的采样过程、传播模型和网格搜索后独立实现。节点元数据来自该版本，地理权重来自 `/data/network.json` 和 `/data/people.json`。城市名称、人口点和底图来自 [Natural Earth](https://www.naturalearthdata.com/)，地形通过 world-atlas 加载。`cables.json` 来自参考站的 OSM 导出，© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。

`test/atlas.test.js` 记录原站求解器在四组模拟区域延迟下的输出。复现时选择距给定点 1350 km 内的节点，往返毫秒数取 `8 + 0.018 × 距离公里数`。半峰值面积使用离散网格积分，细化步长和浮点误差可能影响结果。城市标签取人口至少 30 万的最近城市。极端冲突、样本不足和几乎无约束时可能返回空结果。

页面在用户点击后才开始测速，节点可见访问者网络出口地址。选中累积测量时，当前页面保留各节点的最短延迟。GPS 只在手动比对时请求，坐标不上传。切换网络后应重置测量。
