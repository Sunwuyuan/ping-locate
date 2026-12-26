const pages = {
  "/": {
    title: "Ping Locate · 网络延迟定位",
    description:
      "在浏览器中测量全球节点的网络延迟，估算你所在的城市、经纬度和范围。无需 GPS，也不查询 IP 归属地。",
    alt: "用网络延迟估算你的位置，点阵地球上标出了测速节点与连线。",
  },
  "/docs": {
    title: "调用文档 · Ping Locate",
    description:
      "通过 ESM、CommonJS 或 CDN 接入 ping-locate。查看 locate() 和 measure() 的参数、返回值、进度与取消示例。",
    alt: "Ping Locate 开发者文档，包含安装、调用示例与 API 参数参考。",
  },
  "/agents": {
    title: "Agent 接入指南 · Ping Locate",
    description:
      "复制英文提示词，让编程 Agent 在项目中接入 ping-locate。获取 Markdown 指南、调用示例与离线验证方法。",
    alt: "Ping Locate Agent 接入指南，提供可复制的提示词和 Markdown 文档。",
  },
};

function render(html, path) {
  const { title, description, alt } = pages[path];
  const origin = "https://where.wuyuan.dev";
  const image = `${origin}/og${path === "/" ? "" : `-${path.slice(1)}`}.png`;
  return html.replace(
    "<!-- page metadata -->",
    `<title>${title}</title>
    <link rel="canonical" href="${origin}${path}" />
    <meta name="description" content="${description}" />
    <meta property="og:site_name" content="Ping Locate" />
    <meta property="og:type" content="website" />
    <meta property="og:locale" content="zh_CN" />
    <meta property="og:url" content="${origin}${path}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:image" content="${image}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${alt}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="${image}" />
    <meta name="twitter:image:alt" content="${alt}" />`,
  );
}

export const shareMetadata = {
  name: "share-metadata",
  transformIndexHtml(html, { server, originalUrl }) {
    if (!server) return html;
    const path = new URL(originalUrl, "http://localhost").pathname.replace(
      /\/$/,
      "",
    );
    return render(html, Object.hasOwn(pages, path) ? path : "/");
  },
  // Cloudflare Pages serves docs.html and agents.html at their extensionless URLs.
  generateBundle: {
    order: "post",
    handler(_, bundle) {
      const index = bundle["index.html"];
      const template = index.source;
      for (const path of Object.keys(pages)) {
        const source = render(template, path);
        if (path === "/") index.source = source;
        else
          this.emitFile({
            type: "asset",
            fileName: `${path.slice(1)}.html`,
            source,
          });
      }
    },
  },
};
