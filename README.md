# Resume Helper

一个 Chrome / Edge 插件 MVP，用来根据结构化简历自动填写招聘官网表单，适合作为“求职方舟”这一类工具的原型起点。

## 当前能力

- 在插件弹窗中保存一份结构化简历 JSON
- 在插件弹窗中导入 `JSON / TXT / Markdown` 简历文件
- 在插件弹窗中保存 OpenAI 兼容接口配置：`baseUrl`、`apiKey`、`model`、`timeoutMs`
- 在任意招聘表单页面扫描 `input`、`textarea`、`select`、`combobox`、`contenteditable`
- 使用策略模式拆分字段匹配、控件填写、站点适配、LLM fallback
- 根据字段标签、占位符、`name`、`id`、`aria-label` 等信息识别常见校招字段
- 可选使用大模型做低置信度字段的语义匹配补充
- 自动触发 `input` / `change` 事件，并支持一部分下拉选择类组件
- 页面右下角注入一个“简历填表”悬浮按钮，也可以从弹窗手动触发
- 已拆出站点适配层，后续可以按域名扩展专用逻辑
- 已加入 Moka 校招站点识别入口

## 目录结构

```text
manifest.json
src/
  content.js
  popup.css
  popup.html
  popup.js
  lib/
    autofill.js
    llm-client.js
    profile-schema.js
    site-adapters.js
    storage.js
  sites/
    README.md
    moka.js
example.resume.json
```

## 快速使用

1. 打开 Chrome 或 Edge 的扩展管理页
2. 打开“开发者模式”
3. 选择“加载已解压的扩展程序”
4. 选择当前项目目录 `E:\OftenUse\CommonApp\ResumeHelper`
5. 打开插件弹窗，点击“加载示例”，按你的简历改成真实内容后保存
6. 如果你是 `TXT / Markdown` 简历，可以在弹窗里直接导入，插件会先做规则提取；开启 AI 后会继续补全结构化字段
7. 如果需要语义匹配，在弹窗中填入兼容 OpenAI 的接口配置并保存
8. 打开招聘官网职位申请页面，点击右下角“简历填表”或在弹窗里点“填写当前页面”

## 简历格式

建议优先使用结构化 JSON。示例见 [example.resume.json](/E:/OftenUse/CommonApp/ResumeHelper/example.resume.json)。

当前导入能力：

- `JSON`：直接解析
- `TXT / Markdown`：规则提取，可选再走 AI 补全
- `PDF`：入口已预留，但当前版本还没内置文本抽取引擎

当前内置识别字段：

- `basic.name`
- `basic.phone`
- `basic.email`
- `basic.wechat`
- `basic.gender`
- `basic.birthDate`
- `basic.politicalStatus`
- `location.currentCity`
- `education.school`
- `education.degree`
- `education.major`
- `education.graduationYear`
- `job.targetRole`
- `job.firstChoiceRole`
- `job.secondChoiceRole`
- `job.targetCity`
- `job.expectedSalary`
- `job.recommenderCode`
- `links.github`
- `links.portfolio`
- `links.linkedin`
- `profile.summary`
- `profile.skills`
- `profile.projects`

## 适配建议

这个版本是“规则优先，LLM 兜底”的结构，已经能覆盖一部分标准表单，但大型招聘官网通常还需要站点专用适配。

推荐下一步按下面方式扩展：

1. 在 `src/sites/` 下增加目标站点适配文件
2. 为目标站点写固定字段选择器和特殊组件填充值逻辑
3. 在 `src/lib/site-adapters.js` 中按域名注册专用适配器
4. 需要时扩展 `src/lib/autofill.js` 里的字段匹配策略和控件填写策略
5. 对日期选择器、级联城市、下拉搜索框、上传附件等复杂控件单独处理

## 已知限制

- 你提供的 Moka HTML 主要是官网与初始化数据，不是完整投递表单 DOM，所以当前是先接入 Moka 站点识别和通用控件策略，还没做到针对某个具体投递弹窗的逐字段选择器定制
- 复杂 React / Vue 组件库表单可能只靠原生事件不够，需要站点定制适配
- 纯前端插件里保存 API Key 只适合个人使用，不适合公开产品化
- `PDF -> JSON` 目前还没有内置 parser；下一步推荐接 `pdf.js` 做文本抽取，扫描版 PDF 再接 OCR
- 附件上传、短信验证码、滑块验证、登录态等能力还没做
- `DOC / DOCX`、扫描版 `PDF` 等格式还没接入
