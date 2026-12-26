# ping-locate

无框架依赖的浏览器 ESM 包。使用 `npm install ping-locate` 安装，或下载 [GitHub Release](https://github.com/Sunwuyuan/roughly-here/releases) 中的 tgz 文件本地安装。请在用户主动点击后调用 `measure`。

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
