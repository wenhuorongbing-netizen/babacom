# BabaCom 主题包

管理面板 → 实例配置（Identity & branding）→ Public App Identity，设置后对所有人生效。安装向导里也能填品牌，但没有 Custom CSS。

| 字段 | 填什么 |
|---|---|
| Product Name | `BabaCom` |
| Theme Color | `#CA8A04` |
| App icon | `app-icon.png` |
| Symbol | `symbol.svg` 或 `symbol.png` |
| Wordmark | `wordmark.svg` 或 `wordmark.png` |
| Custom CSS | 粘贴 `custom.css`。第一段管登录、注册和找回页，第二段管主界面的深色主题。浅色主题只隐藏多余的东西，不换颜色。网页和 Windows 应用都会加载它，手机商店里的应用没确认过。注册关闭时登录页不显示“注册账号”，重新开放注册就删掉 CSS 里那一条 |

Logo、Favicon、登录背景留空：前两个会自动用 App icon。升级 Fluxer 后看一眼登录页、聊天页和语音页；选择器失效时只会变回默认样式。样式出问题时，在网址后面加 `?custom_css=off` 就能关掉它。

## 表情、贴纸和徽章

`node emoji.mjs <输出目录>` 画出 12 个表情、6 张贴纸和 2 个徽章的 SVG。贴纸上的字要电脑里装了 Noto Sans SC 才对。

- 表情和贴纸：转成 512×512 的透明 PNG，在社区设置的“表情”和“贴纸”里上传。表情的名字只能用英文字母、数字和下划线。
- 徽章：管理面板 → Badges → Create a badge，可以直接传 SVG。发给谁在管理面板里那个人的页面上选。
