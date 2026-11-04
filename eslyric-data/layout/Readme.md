---
created: 2026-04-16
updated: 2026-11-04
---

# README

自定义布局和第三方布局。

专辑封面主要使用遮罩Mask实现！

`Layout.xsd` 会被依赖，需要手动更新。

```xml
xsi:schemaLocation="https://github.com/ESLyric/layout ./Layout.xsd"
```

## 文件夹说明

- `design`: 使用AI生成的设计稿件，其中有几个静态网页是用于生成遮罩图片的，如`Vertical Vinyl Pro UI1 1.0-黑胶摩尔纹等遮罩素材生成.html`。
  - `AlphaMaskTool.html`: 生成简单遮罩图的纯本地工具，该工具主要用于设计ESLyric封面。

- `imgs`: 个人定义布局使用的图片素材。
  - `icon`: 图标
  - `mask`: 遮罩图片

- `Style1`: 该布局样式来自仓库[ESLyric-full-screen-imitation-IOS-configuration](https://github.com/gebilaowang66662/ESLyric-full-screen-imitation-IOS-configuration/blob/main/README.zh-CN.md)，_目前该文件夹已删除！！_

## 文件命名说明

`h1_mask3-vinyl2-bg_window-light`：横向布局样式1，适配窗口模式light主题。

- `vertical = v`：竖向布局，v1，竖向布局样式1
- `horizontal = h`：横向布局，h1，横向布局样式1
- `mask3-vinyl2-bg`：专辑封面样式信息，这部分名字和使用的资源图片对应
- `window-light`：窗口模式，light主题
- `window-dark`：窗口模式，dark主题
- `panel-light`：组件模式，light主题
- `panel-dark`：组件模式，dark主题
- `full-light`：全屏模式，light主题
- `full-dark`：全屏模式，dark主题

### 其它

`mini1`：浮动小窗口。
