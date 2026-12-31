# sk-image-waterfall 使用文档

> 微信小程序「图片瀑布流」组件的完整接入指南：从安装到跑通一个可点击、可下拉加载、可切换分类的真实页面。

组件特性、属性/事件/插槽的**速查表**见 [README.md](./README.md)；本文档侧重**手把手接入**与**常见场景配方**。

---

## 目录

- [一、安装](#一安装)
- [二、5 分钟跑通一个完整页面](#二5-分钟跑通一个完整页面)
- [三、核心约定：加载更多 vs 切换分类](#三核心约定加载更多-vs-切换分类)
- [四、常见场景配方](#四常见场景配方)
- [五、主题定制（换肤 / 深色模式）](#五主题定制换肤--深色模式)
- [六、属性 / 事件 / 插槽速查](#六属性--事件--插槽速查)
- [七、常见问题 FAQ](#七常见问题-faq)

---

## 一、安装

### 方式一：npm（推荐）

```bash
npm i sk-image-waterfall
```

安装后，在**微信开发者工具**里执行「工具 → 构建 npm」。构建成功后会生成 `miniprogram_npm` 目录，然后在页面/组件的 `.json` 中注册：

```json
{
  "usingComponents": {
    "image-waterfall": "sk-image-waterfall/image-waterfall/image-waterfall"
  }
}
```

> 首次使用 npm 需在 `project.config.json` 里开启：`"setting": { "packNpmManually": false, "nodeModules": true }`（新版工具默认支持）。构建 npm 前请确保项目根目录存在 `package.json`。

### 方式二：手动拷贝（不想用 npm 时）

把 `miniprogram_dist/image-waterfall/` 目录整体拷到你项目的 `components/` 下，然后注册：

```json
{
  "usingComponents": {
    "image-waterfall": "/components/image-waterfall/image-waterfall"
  }
}
```

---

## 二、5 分钟跑通一个完整页面

下面是一个**可直接复制运行**的页面示例（含 顶部分类切换 + 瀑布流 + 下拉加载 + 点击跳转）。这里用假数据模拟接口，替换 `fetchData` 即可对接真实后端。

### `pages/gallery/gallery.json`

```json
{
  "navigationBarTitleText": "图片瀑布流",
  "usingComponents": {
    "image-waterfall": "sk-image-waterfall/image-waterfall/image-waterfall"
  }
}
```

### `pages/gallery/gallery.wxml`

```html
<view class="page">
  <!-- 分类切换 -->
  <view class="tabs">
    <view
      wx:for="{{tabs}}"
      wx:key="*this"
      class="tab {{activeTab === item ? 'is-active' : ''}}"
      data-tab="{{item}}"
      bindtap="onSwitchTab"
    >{{item}}</view>
  </view>

  <!-- 瀑布流：给它确定高度（flex:1 + min-height:0） -->
  <image-waterfall
    class="flow"
    list="{{list}}"
    reset-token="{{token}}"
    columns="{{2}}"
    gap="{{20}}"
    image-key="url"
    fallback-key="thumb"
    title-key="name"
    bind:itemtap="onItemTap"
    bind:loadmore="onLoadMore"
  >
    <!-- 默认插槽渲染在列表底部：放 加载中 / 没有更多 / 空态 -->
    <view wx:if="{{loading}}" class="tip">加载中…</view>
    <view wx:elif="{{noMore && list.length}}" class="tip">没有更多了</view>
    <view wx:elif="{{!list.length && !loading}}" class="empty">暂无图片</view>
  </image-waterfall>
</view>
```

### `pages/gallery/gallery.wxss`

```css
.page {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: #f6f7fb;
}

.tabs {
  display: flex;
  gap: 24rpx;
  padding: 20rpx 24rpx;
  flex-shrink: 0;
}
.tab {
  padding: 10rpx 28rpx;
  border-radius: 999rpx;
  background: #fff;
  color: #666;
  font-size: 26rpx;
}
.tab.is-active {
  background: #3b82f6;
  color: #fff;
}

/* 关键：让组件占满剩余高度 */
.flow {
  flex: 1;
  min-height: 0;
}

.tip,
.empty {
  text-align: center;
  color: #9aa4b2;
  font-size: 24rpx;
  padding: 32rpx 0 48rpx;
}
```

### `pages/gallery/gallery.js`

```js
Page({
  data: {
    tabs: ['推荐', '风景', '人像'],
    activeTab: '推荐',
    list: [],
    token: 0,       // 变化即触发组件「重建 + 回到顶部」
    page: 1,
    loading: false,
    noMore: false,
  },

  onLoad() {
    this.reload()
  },

  // 首次进入 / 切换分类：重置分页并改变 token
  async reload() {
    this.setData({ loading: true, page: 1, noMore: false })
    const data = await this.fetchData(this.data.activeTab, 1)
    this.setData({
      list: data,
      token: this.data.token + 1, // ★ 切换分类务必改变 reset-token
      loading: false,
    })
  },

  // 切换分类
  onSwitchTab(e) {
    const tab = e.currentTarget.dataset.tab
    if (tab === this.data.activeTab) return
    this.setData({ activeTab: tab }, () => this.reload())
  },

  // 滚动触底：取下一页并「追加」到 list（token 保持不变）
  async onLoadMore() {
    if (this.data.loading || this.data.noMore) return
    const next = this.data.page + 1
    this.setData({ loading: true })
    const more = await this.fetchData(this.data.activeTab, next)
    this.setData({
      list: this.data.list.concat(more), // ★ 加载更多用 concat 追加
      page: next,
      loading: false,
      noMore: more.length === 0,
    })
  },

  // 点击某张图
  onItemTap(e) {
    const { item, index } = e.detail
    wx.navigateTo({ url: `/pages/detail/detail?url=${encodeURIComponent(item.url)}` })
    console.log('tapped', index, item)
  },

  // —— 假数据：请替换为真实接口 ——
  fetchData(tab, page) {
    return new Promise((resolve) => {
      setTimeout(() => {
        if (page > 3) return resolve([]) // 模拟只有 3 页
        const data = Array.from({ length: 12 }, (_, i) => {
          const id = (page - 1) * 12 + i + 1
          return {
            url: `https://picsum.photos/seed/${tab}-${id}/400/${300 + (id % 5) * 60}`,
            thumb: `https://picsum.photos/seed/${tab}-${id}/100/100`,
            name: `${tab} #${id}`,
          }
        })
        resolve(data)
      }, 600)
    })
  },
})
```

跑起来你会看到：图片未加载时是**带流光的骨架屏**，加载完成**淡入**；下拉到底**自动加载下一页**；点顶部标签**整体重建并回到顶部**。

---

## 三、核心约定：加载更多 vs 切换分类

组件通过 `list` 长度变化 + `reset-token` 判断该「追加」还是「重建」。**这是使用组件最关键的两条规则**：

| 场景 | 操作 | 效果 |
|---|---|---|
| **加载更多** | 用 `concat` 或 `setData` 的数组路径往 `list` 尾部追加，`reset-token` **保持不变** | 只下发新增卡片和受影响的列高，滚动位置不动 |
| **切换分类 / 搜索 / 刷新** | 更新 `list` 的同时 `reset-token` **改变**（如 +1） | 整体原子替换 + 自动回到顶部，无中间空白闪烁 |

替换、重排或修改已有卡片时，同一次 `setData` 也应更新 `reset-token`，组件会重新布局并回到顶部。列表缩短时组件会自动重建。

长列表可以仅下发本页数据。以下示例使用页面的数组路径追加，`list` 绑定到组件的 `list` 属性。

```js
const start = this.data.list.length
const patch = {}
more.forEach((item, index) => {
  patch[`list[${start + index}]`] = item
})
this.setData(patch)
```

---

## 四、常见场景配方

### 1. 数据是「纯图片 URL 字符串数组」

不用配置 `image-key`，直接传字符串数组即可：

```html
<image-waterfall list="{{urls}}" reset-token="{{token}}" show-title="{{false}}" />
```

```js
this.setData({ urls: ['https://a.com/1.jpg', 'https://a.com/2.jpg'], token: 1 })
```

### 2. 自定义字段名

数据项字段和默认名不一致时，用 `image-key` / `title-key` / `fallback-key` 指定：

```html
<image-waterfall
  list="{{list}}"
  image-key="cover"
  title-key="desc"
  fallback-key="smallCover"
/>
```

### 3. 三列 / 更密的错落

```html
<image-waterfall list="{{list}}" columns="{{3}}" gap="{{16}}" ratios="{{[0.7, 1, 1.3, 1.6]}}" />
```

`ratios` 是「无真实尺寸时的预留宽高比集合」，档位越多错落越丰富。

### 4. 加载失败自动回退

图片加载失败时，组件会自动尝试 `fallback-key` 指定的字段（如缩略图），避免骨架屏一直转：

```js
{ url: 'https://cdn/large.jpg', thumb: 'https://cdn/thumb.jpg', name: '标题' }
// large.jpg 加载失败 → 自动降级用 thumb.jpg
```

### 5. 下拉刷新（配合页面 onPullDownRefresh）

在页面 `.json` 开启 `"enablePullDownRefresh": true`，然后：

```js
onPullDownRefresh() {
  this.reload().then(() => wx.stopPullDownRefresh())
}
```

`reload` 里改变 `token` 即可让瀑布流回到顶部并重建。

---

## 五、主题定制（换肤 / 深色模式）

组件所有视觉细节都通过 **CSS 自定义属性**暴露。自定义属性会穿透组件边界，**在父级给组件设置即可生效**：

```css
/* 深色主题示例 */
.flow {
  --wf-radius: 16rpx;
  --wf-card-bg: #0f1526;
  --wf-card-border: 1rpx solid rgba(255, 255, 255, 0.06);
  --wf-skeleton-base: #121a2e;
  --wf-skeleton-shine: rgba(255, 255, 255, 0.07);
  --wf-skeleton-glow: rgba(59, 130, 246, 0.22);
  --wf-fade: 0.45s;
  --wf-title-color: #cbd5e1;
  --wf-title-size: 22rpx;
}
```

| 变量 | 默认值 | 说明 |
|---|---|---|
| `--wf-gap` | 取 `gap` 属性 | 间距 |
| `--wf-radius` | `16rpx` | 卡片圆角 |
| `--wf-card-bg` | `transparent` | 卡片背景 |
| `--wf-card-border` | 无 | 卡片边框 |
| `--wf-skeleton-base` | `#edf0f5` | 骨架底色 |
| `--wf-skeleton-shine` | `rgba(255,255,255,.55)` | 骨架流光色 |
| `--wf-skeleton-glow` | `rgba(0,0,0,.05)` | 骨架中心微光 |
| `--wf-fade` | `.45s` | 图片淡入时长 |
| `--wf-title-color` | `#333` | 标题颜色 |
| `--wf-title-size` | `24rpx` | 标题字号 |

---

## 六、属性 / 事件 / 插槽速查

### 属性 Props

| 属性 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `list` | Array | `[]` | 数据源，元素为对象或图片 URL 字符串 |
| `columns` | Number | `2` | 列数 |
| `gap` | Number | `20` | 间距(rpx)，用于外边距/列间距/卡片下边距 |
| `image-key` | String | `src` | 取图片 URL 的字段名（元素为字符串时忽略） |
| `fallback-key` | String | `thumb` | 图片加载失败时回退的字段名 |
| `title-key` | String | `title` | 标题字段名 |
| `show-title` | Boolean | `true` | 是否展示标题 |
| `ratios` | Array | 内置 | 预留宽高比集合，如 `[0.72,1,1.3]` |
| `reset-token` | any | `0` | 值变化即整体重建并回到顶部 |
| `lower-threshold` | Number | `120` | 触底触发距离(px) |

### 事件 Events

| 事件 | 触发时机 | `event.detail` |
|---|---|---|
| `itemtap` | 点击某张图 | `{ item, index }`，`item` 为原始数据项 |
| `loadmore` | 滚动触底 | 无（父组件负责取下一页并追加到 `list`） |

### 插槽 Slots

- **默认插槽**：渲染在瀑布流底部（滚动容器内），用于放置 `加载中` / `空状态` / `没有更多` 等提示。

---

## 七、常见问题 FAQ

**Q1：组件不显示 / 高度为 0？**
组件根节点是 `scroll-view`，高度取父容器。请给它一个**确定高度**：最常见做法是父级 `display:flex; flex-direction:column; height:100vh`，然后给组件 `flex:1; min-height:0`。

**Q2：切换分类后没有回到顶部？**
检查是否改变了 `reset-token`（例如 `token + 1`）。只有 `reset-token` 变化才会触发重建 + 回顶。

**Q3：加载更多时整个列表重新排布 / 闪烁？**
向原 `list` 尾部追加，并保持 `reset-token` 不变。用 `concat` 或 `setData` 数组路径都可以。列表变短或 `reset-token` 变化时组件会重建。

**Q4：图片被裁切了？**
组件用 `mode="aspectFill"` 填充预留框以实现「无真实尺寸也零抖动」，因此会按预留比例轻微裁切。若接口能返回真实宽高，可传入更贴近的 `ratios`，或自行扩展组件跳过随机档位。

**Q5：npm 安装后找不到组件？**
确认已在微信开发者工具执行「工具 → 构建 npm」，生成 `miniprogram_npm` 后再引用；引用路径为 `sk-image-waterfall/image-waterfall/image-waterfall`。

---

## License

MIT © 舒克 (KTBOY)
