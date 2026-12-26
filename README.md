# Ping Locate

[在线体验](https://where.wuyuan.dev) · [ping-locate 接口](packages/ping-locate/README.md) · [版本下载](https://github.com/Sunwuyuan/ping-locate/releases)

使用编程 Agent 时，可以[复制接入提示词](https://where.wuyuan.dev/agents)，也可以直接提供 [Markdown 指南](https://where.wuyuan.dev/agents.md) 和 [llms.txt 索引](https://where.wuyuan.dev/llms.txt)。

输入 `npm install ping-locate` 安装。建议在用户点击时执行测量。完整示例见[调用文档](https://where.wuyuan.dev/docs)。

```js
import { locate } from 'ping-locate'

const point = await locate()
console.log(point?.city ?? '无法估算')
```

原创代码按 [MIT](LICENSE) 开源。第三方数据 `cables.json`、`cities.json`、`endpoints.js`、`places.js` 和 `grid.js` 保留原有权利及许可，详见下文。

使用 Node.js 22.12+，运行 `npm ci` 和 `npm run dev`。`npm test` 运行离线测试，`npm run build` 输出 `dist/`。推送到 `Sunwuyuan/ping-locate` 的 `main` 分支后，Cloudflare 的 `wuyuan` 账户会自动测试、构建并发布到 Pages 项目 `ping-locate`。

`packages/ping-locate` 是独立的 ESM 工作区。`App.vue` 调用它并处理界面状态、可选 GPS 比对和剪贴板操作。`Globe.vue` 使用 D3 正射投影绘制可旋转地球、海缆、节点和估算热区。连线表示大圆弧，不能据此推断真实路由。

## 发布 ping-locate

仓库已配置 npm Trusted Publishing。发布工作流会打包 ESM、CommonJS、浏览器脚本和类型声明，并将同一个安装包上传到 GitHub Release 和 npm。

进入 [npm 包设置](https://www.npmjs.com/package/ping-locate/access)，在 Trusted Publisher 中选择 GitHub Actions。填写用户 `Sunwuyuan`、仓库 `ping-locate`、文件名 `release.yml`，环境留空，允许 `npm publish`。根据 [npm 文档](https://docs.npmjs.com/trusted-publishers/)，新配置需要在两天内首次成功发布，建议在准备好下一个版本时配置。

后续在仓库根目录执行以下命令。按改动规模把 `patch` 换为 `minor` 或 `major`。

```sh
npm version patch -w ping-locate --no-git-tag-version
git add packages/ping-locate/package.json package-lock.json
git commit -m 'Bump ping-locate version'
git push origin main
```

Actions 会验证稳定版本号、运行测试和构建、创建 `vX.Y.Z` 标签与 GitHub Release，并附上 npm 安装包。npm 上已有该包时会用 OIDC 发布新版本。如果授权失败，修正配置后从 Actions 重跑失败的工作流。已发布的版本会跳过，已有标签不会移动。

## 数据与验证

参考 [Gage Berghoff 的 Roughly Here](https://roughlyhere.com/) 公开浏览器版本 `index-BpSlTzmT.js`。分析公开脚本中的采样过程、传播模型和网格搜索后独立实现。节点元数据来自该版本，地理权重来自 `/data/network.json` 和 `/data/people.json`。城市名称、人口点和底图来自 [Natural Earth](https://www.naturalearthdata.com/)，地形通过 world-atlas 加载。`cables.json` 来自参考站的 OSM 导出，© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。

`test/atlas.test.js` 记录原站求解器在四组模拟区域延迟下的输出。复现时选择距给定点 1350 km 内的节点，往返毫秒数取 `8 + 0.018 × 距离公里数`。半峰值面积使用离散网格积分，细化步长和浮点误差可能影响结果。城市标签取人口至少 30 万的最近城市。极端冲突、样本不足和几乎无约束时可能返回空结果。

页面在用户点击后才开始测速，节点可见访问者网络出口地址。选中累积测量时，当前页面保留各节点的最短延迟。GPS 只在手动比对时请求，坐标不上传。切换网络后应重置测量。
