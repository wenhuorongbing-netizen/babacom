# BabaCom 主题包

管理面板 → 实例配置（Identity & branding）→ Public App Identity，设置后对所有人生效。安装向导里也能填品牌，但没有 Custom CSS。

| 字段 | 填什么 |
|---|---|
| Product Name | `BabaCom` |
| Theme Color | `#CA8A04` |
| App icon | `app-icon.png` |
| Symbol | `symbol.svg` 或 `symbol.png` |
| Wordmark | `wordmark.svg` 或 `wordmark.png` |
| Custom CSS | 粘贴 `custom.css`。Fluxer 会在整个应用里加载它，我们的选择器只选了登录、注册和找回页 |

Logo、Favicon、登录背景留空：前两个会自动用 App icon。升级 Fluxer 后看一眼登录页；选择器失效时只会变回默认样式。
