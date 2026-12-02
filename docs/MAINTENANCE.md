# 网站维护说明

本项目使用原生 HTML、CSS、JavaScript，无需安装前端框架或执行构建。公开页面入口与实现代码分开保存。

## 修改位置

| 想修改什么 | 对应文件或目录 |
| --- | --- |
| 项目说明、团队姓名、单元介绍 | `pages/about/index.html` |
| 关于页内容排版 | `src/about/styles/content.css` |
| 关于页三维区域排版、字体 | `src/about/styles/scene.css` |
| 主页展具运行逻辑 / 椅子匹配 | `src/about/scene.js` / `chair-drag.js` |
| 展具位置和模型清单 | `data/about/scene-layout.json` |
| 资料库栏位、面板和基础布局 | `src/library/styles/layout.css` |
| 资料库三维显示与单元切换 | `src/library/desk.js` |
| 资料索引 / 搜索 / 详情 | `src/library/list-index.js` / `archive-search.js` / `sidebar-detail.js` |
| 200 条图文和桌面专题 | `data/library/` |
| 坐标系绘制与悬停 | `src/coordinates/main.js` |
| 坐标系图像与条目对应 | `data/coordinates/images.js` / `references.js` |
| 中英文对照、声音、公共导航样式 | `src/shared/` 和 `src/shared/styles/` |
| 展具拆解 GIF | `public/assets/animations/`，由关于页和坐标系共用 |
| 第三方三维库 | `public/vendor/`，保留版本及许可声明 |

## 保持代码清楚的约定

1. 页面专用逻辑和样式放入对应的 `src/` 子目录；HTML 页面统一放入 `pages/`；根目录保留主入口、兼容页及项目启动文件。
2. 修改现有规则前先定位原规则，避免不断在样式末尾追加覆盖补丁。只有多个页面共用的功能才放入 `shared/`。
3. 图文数据放在 `data/`，避免混在交互代码中。正文、资料数量和展览单元需要保持一致。
4. 静态资源统一归入 `public/`，公用图片、模型、字体和动画复用已有文件；只有内容确实不同才增加新素材。场景 JSON 只引用模型，不内嵌库或模型副本。
5. 移动文件时同步修改引用。HTML 中的路径相对页面；CSS 中的 `url()` 相对 CSS 文件；模块导入和 `new URL(..., import.meta.url)` 相对脚本。资料库和坐标系的数据图片分别相对 `pages/library/index.html` 与 `pages/coordinates/index.html`，不得按数据文件的位置解析。
6. 删除前检查静态引用、动态拼接路径和数据引用。未确认用途的素材保留并继续核对。
7. 临时截图、导出包、备份和工作日志放在仓库外的 D 盘工作目录。

## 修改后的检查

```bash
npm test
npm run dev
```

然后检查：首次进入的加载页、主页三维场景和椅子拖拽、三位头像、五个单元切换、搜索及详情联动、坐标系箭头与悬停预览、声音开关。涉及公共样式时，也检查保留的辅助视图。

本地和 GitHub Pages 都需检查。不要用测试目录的绝对地址替换 `/A4-Desktop/` 下的相对路径。

## 页面与资源分工

- `pages/` 放 HTML 页面，不放图片、模型、字体和音效。
- `public/` 放静态资源，不放业务页面入口。页面专用静态文件按页面名放在子目录中。
- `src/` 放手写交互与样式；`data/` 放资料和配置。
- 旧链接映射维护在 `data/page-routes.json`；更改页面地址时同步检查兼容跳转。
