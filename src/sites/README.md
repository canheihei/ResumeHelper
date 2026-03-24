# Site Adapters

这个目录用于放具体招聘网站的专用适配器。

推荐每个站点一个文件，例如：

- `bytedance-campus.js`
- `moka.js`
- `tencent-career.js`
- `mi-campus.js`

典型职责：

- 识别站点专用的表单根节点
- 处理不可直接设置 `value` 的 React / Vue 组件
- 支持级联城市、可搜索下拉、多段教育经历、附件上传等特殊控件
