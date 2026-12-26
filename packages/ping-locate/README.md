# ping-locate

用网络往返时间估算位置。无运行时依赖，内置 TypeScript 声明。[在线测量](https://where.wuyuan.dev) · [调用文档](https://where.wuyuan.dev/docs) · [版本下载](https://github.com/Sunwuyuan/ping-locate/releases)

```sh
npm install ping-locate
```

请在用户主动点击后调用。`locate()` 成功时返回 `{city, lat, lon, radiusKm, replies}`，无法估算时返回 `null`。`city` 为最近的参考城市名称或 `null`。在服务器上运行时测得的是服务器自身的网络位置。

```js
import { locate } from 'ping-locate'

const point = await locate()
console.log(point?.city ?? '无法估算')
```

CommonJS 可用 `const { locate } = require('ping-locate')`。普通网页可直接加载浏览器脚本。

```html
<button id="start">测量位置</button>
<script src="https://cdn.jsdelivr.net/npm/ping-locate@0.2.0/dist/ping-locate.min.js"></script>
<script>
  document.getElementById('start').onclick = async () => {
    console.log(await PingLocate.locate())
  }
</script>
```

## 详细结果与进度

`locate` 和 `measure` 共用配置。`maxDuration` 控制整轮网络测量时限，默认 30000 毫秒。到期会停止余下探测，使用已收集的样本计算。`measure` 额外提供 `timedOut`、`durationMs` 与 `reason`。失败原因包括 `timeout`、`insufficient` 和 `inconsistent`。主动取消会拒绝 Promise。在线调用需要 Fetch 和 AbortController，建议使用现代浏览器或 Node.js 18+。

```js
import { measure } from 'ping-locate'

const controller = new AbortController()
const { position, samples, replies } = await measure({
  signal: controller.signal,
  onProgress({ stage, done, total, samples, position }) {
    console.log(stage, done, total, samples.length, position?.city?.name)
  }
})
if (position) console.log(position.lat, position.lon, position.radiusKm)
```

`measure` 只在调用时发出匿名 HEAD 请求。公共节点可见网络出口 IP。通过 `controller.abort()` 取消。`previous` 可传上轮 samples，`servers` 可替换默认的 426 个候选节点。节点字段为 `id, name, lat, lon, url, uncertaintyKm`。可注入 `ping(node, signal)` 返回毫秒数，需响应中止信号。默认单次超时 6000 ms，并发 6。`replies` 为本轮有效节点数。

`estimate(samples, { cities })` 完全离线，每个样本至少提供 `id, lat, lon, ms`。经纬度为度数，东经和北纬取正。`cities` 为可选的 `{name, lat, lon}` 数组。至少需要 4 个有效节点。无法定位返回 `null`。成功返回 `lat, lon, city, delayMs, inflation, radiusKm, fastest, excluded, model, peak`。`radiusKm` 是半峰值区域的等面积圆半径，不代表置信区间。`distance(a,b)` 返回球面距离公里数，`logLikelihood(position.model,p)` 可供绘制热区。

默认分三批选择 18、24、14 个节点，预热后保留最低往返延迟，最后复测 8 个节点。传播距离上限取每毫秒 100 公里加机房位置误差。求解器在可行网格上拟合本地延迟和 1.2 至 2.2 的绕行系数，降低慢速异常值的权重，再结合陆地与人口权重细化估计。VPN、代理和网络路由可使结果偏离设备位置。

模型和节点信息参考 [Roughly Here](https://roughlyhere.com/) 的公开浏览器版本，地理权重来自其 network.json 和 people.json，城市数据来自 Natural Earth。

MIT 许可证适用于原创代码。第三方数据 endpoints.js、grid.js、places.js 保留原有权利及许可。
