# AI 作图项目说明

## 项目概览

这是一个面向跨境电商运营的「AI 场景图生成工作台」。用户上传产品白底图，填写产品名称、卖点、销售国家、类目、价格带等信息后，系统会先生成用户画像、使用场景和详细生图提示词，再基于白底图调用图片模型生成电商生活方式场景图。

项目是一个轻量级静态前端加 Go 本地服务，没有 npm、构建工具或后端框架。前端使用 Vue 3 CDN 版本，后端能力由 `server.go` 提供，兼容原来的 `/api/generate-text` 和 `/api/generate-image` 接口。

## 目录结构

```text
.
├── AGENTS.md
├── index.html
├── src
│   ├── app.js
│   └── styles.css
├── tools
│   └── serve.ps1
├── AI作图-go
│   ├── server.go
│   ├── ai-image-tool-server.exe
│   ├── serve-go.ps1
│   └── data
│       ├── operations.jsonl
│       ├── operations
│       ├── references
│       └── images
└── screenshots
    ├── ai-image-tool-preview.png
    └── ai-image-tool-real-api.png
```

## 运行方式

在项目根目录运行：

```powershell
.\AI作图-go\serve-go.ps1
```

Go 服务默认会通过 V2Ray 本地 HTTP 代理访问 OpenRouter：

```text
http://127.0.0.1:10809
```

可以用参数覆盖：

```powershell
.\AI作图-go\serve-go.ps1 -Proxy http://127.0.0.1:10809
```

也可以访问下面的接口检查 Go 服务当前出口 IP：

```text
http://127.0.0.1:4174/api/network-check
```

默认监听地址：

```text
http://127.0.0.1:4174/
```

也可以指定端口：

```powershell
.\AI作图-go\serve-go.ps1 -Port 4175
```

调用模型前需要配置环境变量：

```powershell
[Environment]::SetEnvironmentVariable("OPENROUTER_API_KEY", "你的 OpenRouter Key", "User")
```

Go 服务会读取进程环境变量 `OPENROUTER_API_KEY`。通过 Windows 用户级环境变量配置后，新启动的 PowerShell/服务进程会自动继承。

也可以直接运行已编译的服务：

```powershell
.\AI作图-go\ai-image-tool-server.exe -port 4174 -root . -data .\AI作图-go\data
```

## 技术栈

- 前端：原生 HTML、CSS、JavaScript、Vue 3 CDN。
- 本地服务：Go 标准库 `net/http`。
- 模型网关：OpenRouter `https://openrouter.ai/api/v1/chat/completions`。
- 文本模型默认值：`deepseek/deepseek-v4-flash`，下拉框也提供 Google Gemini 文本模型如 `google/gemini-2.5-flash`、`google/gemini-2.5-pro`、`google/gemini-2.5-flash-lite`。
- 图片模型默认值：`black-forest-labs/flux.2-pro`。
- 默认图片尺寸：`1024x1024`。
- 默认图片质量：`low`。

## 核心流程

前端包含两个侧边栏页面：`AI场景图生成` 和 `AI作图列表`。主流程在 `src/app.js` 的 `runPipeline()` 中：

1. 读取产品资料和上传的产品白底图。
2. 调用 `/api/generate-text` 生成用户画像。
3. 调用 `/api/generate-text` 生成使用场景。
4. 调用 `/api/generate-text` 生成详细场景描述和生图提示词。
5. 准备图片占位数据，等待用户手动点击生成选中场景图。
6. 点击生成时调用 `/api/generate-image`，把提示词和白底图一起传给图片模型。
7. 生成结果会写入对应场景的 `history`，支持同一场景多次生成和切换历史版本。
8. 用户点击生成页顶部的 `保存` 按钮后，当前产品的白底图、画像、场景、详细描述和多次生图历史会作为一个产品级 AI 作图任务保存，可在侧边栏同级页面 `AI作图列表` 中查看。

## 前端页面结构

界面模拟 ERP 产品模块，主要由三块组成：

- 左侧栏：产品资料输入、白底图上传、示例产品、模型和图片参数设置。
- 中间工作区：流程步骤、用户画像、使用场景、详细提示词、生成图片卡片。
- 右侧栏：生成对话日志，记录每一步的模型调用、失败信息和用户操作。

侧边栏 `产品库` 下有两个 AI 页面：

- `AI场景图生成`：上传产品图、生成画像/场景/描述并手动生图。
- `AI作图列表`：独立历史任务页，展示产品级 AI 作图任务；点击任务可恢复完整生成工作台，继续换模型或参数生图。

关键状态集中在 Vue `data()` 中：

- `form`：产品资料、国家、类目、价格带、文本模型、图片模型、尺寸和质量。
- `previews`：上传的白底图 Data URL。
- `audiences`：用户画像列表。
- `scenarios`：使用场景列表。
- `detailedPrompts`：每个场景对应的详细提示词。
- `generatedImages`：图片生成结果、状态、错误信息和历史版本。
- `chat`：右侧对话记录。

## 本地 API

### `POST /api/generate-text`

由 `server.go` 处理。请求字段包括：

- `model`：OpenRouter 文本模型。
- `prompt`：发送给模型的完整提示词。
- `stage`：当前阶段名称，用于日志和错误定位。

服务端会构造 chat completion 请求，并要求模型按指定结构输出，结尾保留可解析 JSON。

### `POST /api/generate-image`

由 `server.go` 处理。请求字段包括：

- `model`：OpenRouter 图片模型。
- `size`：前端选择的尺寸，服务端会转换为 `aspect_ratio`。
- `quality`：前端选择的质量，服务端会转换为 `image_size`。
- `prompt`：详细场景描述。
- `referenceImages`：上传的产品白底图 Data URL 列表。
- `taskId`：产品级 AI 作图任务 ID，用于把本次生图追加到同一个任务。
- `productName`：产品名，用于创建和更新产品级 AI 作图任务名。
- `country`、`category`、`sceneTitle`、`audience`：任务列表展示用的上下文信息。

服务端要求至少有一张参考图。请求会强调必须保留产品形状、结构、材质、颜色、比例和功能细节，避免模型把商品改成另一个产品。

### `GET/POST /api/product-tasks`

由 `server.go` 处理，读取和更新本地 `AI作图-go/data/product-tasks`，返回历史产品级 AI 作图任务列表。前端只在用户点击 `保存` 时写入或更新任务；生成过程中的草稿状态保留在页面内。

支持传入 `id` 查询单个任务详情：

```text
GET /api/product-tasks?id=<task-id>
```

详情响应会包含任务本身和恢复后的白底参考图 Data URL，前端点击历史任务后会用它恢复产品资料、全部受众、全部场景、详细描述、图片历史和参考图，以便继续生图。

## 本地数据保存

Go 服务会把每一次真正发起到 OpenRouter 的生文/生图操作保存到本地 `AI作图-go\data` 目录：

- `AI作图-go/data/operations/YYYY-MM-DD/<operation-id>.json`：单次操作的完整记录。
- `AI作图-go/data/operations.jsonl`：所有操作的追加式索引，便于后续批量分析。
- `AI作图-go/data/product-tasks/<task-id>.json`：产品级 AI 作图任务；任务名由产品名和上传/创建任务时间拼接，任务内保存该产品的全部受众、场景、详细描述和图片历史。
- `AI作图-go/data/references/<operation-id>/`：生图时上传的白底参考图副本。
- `AI作图-go/data/images/`：图片模型返回的图片副本；如果返回的是远程 URL，服务会尝试下载到本地。

保存内容包括模型、阶段、提示词、尺寸、质量、OpenRouter 请求体、OpenRouter 响应、错误信息、图片 URL、本地图片文件路径和参考图文件路径。不会保存 API Key。

## 模型与降级逻辑

前端内置了若干兜底数据：

- `audienceSeed`：按国家预置的用户画像种子。
- `sceneTemplates`：家庭日常、小户型收纳、户外庭院、效率工作、礼品节日等场景模板。
- `sampleProducts`：若干示例产品。

当文本模型返回失败或 JSON 不可解析时，会使用本地兜底逻辑：

- `fallbackAudienceReport()`
- `fallbackScenarios()`
- `fallbackDetailedPrompts()`

图片生成失败时，错误会显示在对应图片卡片和右侧对话日志中。代码中已针对额度不足、区域不可用、无效参考图、模型参数错误等常见情况做了中文化提示。

## 样式与设计特点

样式集中在 `src/styles.css`：

- 整体是 ERP 后台风格，布局密度较高。
- 主布局为三栏：左侧菜单、中间工作区、右侧对话。
- 颜色以白、浅灰、蓝色为主，强调工作台和表单工具感。
- 响应式断点在 `1180px` 和 `760px`，窄屏下会转成单列布局。
- 图片候选区使用卡片展示，并保留历史缩略图条。

## 已知注意事项

1. 当前 `index.html` 和 `src/app.js` 中大量中文文本呈现为乱码，疑似历史编码转换问题。代码里有 `repairMojibake()` 和 `Repair-MojibakeText()` 用于修复模型返回文本，但源码静态 UI 文案本身仍有乱码，需要后续统一修复编码或替换为正常中文。
2. 项目不是 git 仓库，当前目录没有 `.git`。
3. 没有自动化测试、lint 或格式化配置。
4. 前端通过 CDN 加载 Vue，离线环境或 CDN 不可访问时页面无法正常运行。
5. `serve.ps1` 同时负责静态文件服务和 API 代理，不适合作为公网服务直接暴露。
6. 图片生成必须先上传白底图，否则前端会阻止调用并提示需要产品参考图。
7. `index.html` 引用了带版本参数的 `src/styles.css` 和 `src/app.js`，修改文件后通常刷新页面即可看到更新。

## 后续开发建议

- 优先修复源码中的中文乱码，尤其是页面标题、表单标签、按钮、示例产品和提示词模板。
- 如果继续扩展功能，可先保持当前无构建工具结构，避免引入过重依赖。
- 若要增加复杂交互或组件复用，再考虑迁移到 Vite + Vue 单文件组件。
- 对服务端代理逻辑做增强时，重点保护 `OPENROUTER_API_KEY`，不要把密钥写入前端或提交到项目文件。
- 增加模型时，需要确认 OpenRouter 返回图片的位置是否仍兼容当前解析逻辑：`message.images`、`image_url.url`、`b64_json` 或 `message.content`。
- 调整布局时注意 `styles.css` 里的三栏网格和响应式断点，避免图片卡片、历史缩略图和右侧聊天栏在窄屏重叠。

## 2026-05-26 更新

- 每次成功生成场景图后，前端会自动调用支持图片输入的图生文模型，将生成图转换为中文 JSON 描述，并保存到对应图片历史版本的 `imageJson` 字段中。
- 图片历史版本新增 `jsonStatus`、`jsonError`、`editInstruction`、`editedFrom` 等字段，产品级任务保存时会一并写入本地数据。
- 已生成图片卡片新增“修改图片”按钮，弹窗左侧展示原图，中间展示图片 JSON，右侧填写修改要求；确认后调用图片模型基于原图生成新版本，旧图仍保留在同一卡片历史中。
- 左侧菜单新增独立“产品抠图”页面，上传产品图后调用 `/api/cutout-product` 生成白底产品图；抠图操作会按 `cutout` 类型保存到本地 operation 记录，并可一键设为 AI 场景图生成的白底参考图。
