// components/image-waterfall/image-waterfall.js
// 通用图片瀑布流组件：预留高度防抖动 + 骨架屏 + 淡入 + 多列分配 + 触底加载 + 点击事件。
// 用法与配置见同目录 README.md。开源协议：MIT。

const DEFAULT_RATIOS = [0.72, 0.86, 1.0, 1.16, 1.3] // 无真实尺寸时的预留宽高比集合
const DESIGN_WIDTH = 750 // rpx 设计基准宽（用于估算单列宽度）
const TITLE_RESERVE = 56 // rpx，标题区高度（仅用于列高平衡）

Component({
  properties: {
    // 数据源：元素可为对象或图片 URL 字符串
    list: { type: Array, value: [] },
    // 列数
    columns: { type: Number, value: 2 },
    // 间距(rpx)：外边距、列间距、卡片下边距统一使用
    gap: { type: Number, value: 20 },
    // 取图片 URL 的字段名（元素为字符串时忽略）
    imageKey: { type: String, value: 'src' },
    // 图片加载失败时回退的字段名
    fallbackKey: { type: String, value: 'thumb' },
    // 标题字段名
    titleKey: { type: String, value: 'title' },
    // 是否展示标题
    showTitle: { type: Boolean, value: true },
    // 预留宽高比集合；留空用内置默认
    ratios: { type: Array, value: [] },
    // 变化即整体重建并回到顶部（用于切换分类/搜索）
    resetToken: { type: null, value: 0 },
    // 触底触发阈值(px)
    lowerThreshold: { type: Number, value: 120 },
  },

  data: {
    cols: [], // [{ list: [cell], h: 0 }]
    scrollTop: 0,
  },

  observers: {
    'list.**, resetToken': function (list, token) {
      if (!this._colW) this._colW = this._calcColW()
      list = list || []
      if (this._count === undefined || token !== this._token) {
        // 重建（首次渲染 / 切换分类）
        this._token = token
        this._rebuild(list)
      } else if (list.length > this._count) {
        // 追加（加载更多）
        this._append(list)
      } else if (list.length < this._count) {
        // 变短/清空 → 重建
        this._rebuild(list)
      }
    },
    'columns, gap': function () {
      this._colW = this._calcColW()
      if (this._count !== undefined) this._rebuild(this.properties.list || [])
    },
  },

  methods: {
    // 估算单列宽度(rpx)：整体两侧留白 + 列间距
    _calcColW() {
      const n = Math.max(1, this.properties.columns)
      const g = this.properties.gap
      return (DESIGN_WIDTH - g * (n + 1)) / n
    },

    _emptyCols() {
      const n = Math.max(1, this.properties.columns)
      const cols = []
      for (let i = 0; i < n; i++) cols.push({ id: i, list: [], h: 0 })
      return cols
    },

    _pick(item, key) {
      if (item == null) return ''
      if (typeof item === 'string' || typeof item === 'number') return item
      return item[key] || ''
    },

    _toCell(item, index) {
      const ratios =
        this.properties.ratios && this.properties.ratios.length
          ? this.properties.ratios
          : DEFAULT_RATIOS
      const ratio = ratios[index % ratios.length]
      const strItem = typeof item === 'string' || typeof item === 'number'
      return {
        _wfId: index,
        _wfKey: `${this._generation}:${index}`,
        _h: Math.round(this._colW * ratio), // 预留高度：加载前后一致 → 0 抖动
        _loaded: false,
        _src: strItem ? item : this._pick(item, this.properties.imageKey),
        _fallback: strItem ? '' : this._pick(item, this.properties.fallbackKey),
        _title: this.properties.showTitle ? this._pick(item, this.properties.titleKey) : '',
      }
    },

    // 依次把新卡片分到当前最矮的一列。
    _distribute(list, start, heights, addCell) {
      const titleH = this.properties.showTitle ? TITLE_RESERVE : 0
      for (let index = start; index < list.length; index++) {
        if (!(index in list)) continue
        const cell = this._toCell(list[index], index)
        let min = 0
        for (let i = 1; i < heights.length; i++) {
          if (heights[i] < heights[min]) min = i
        }
        heights[min] += cell._h + titleH
        addCell(min, cell)
      }
    },

    _rebuild(list) {
      this._generation = (this._generation || 0) + 1
      this._count = list.length
      const cols = this._emptyCols()
      const heights = cols.map((col) => col.h)
      this._distribute(list, 0, heights, (ci, cell) => cols[ci].list.push(cell))
      cols.forEach((col, ci) => {
        col.h = heights[ci]
      })
      // 0/1 交替确保 scroll-top 值变化能触发回顶
      this.setData({ cols, scrollTop: this.data.scrollTop ? 0 : 1 })
    },

    _append(list) {
      const cols = this.data.cols
      if (cols.length !== Math.max(1, this.properties.columns)) {
        this._rebuild(list)
        return
      }

      const heights = cols.map((col) => col.h)
      const lengths = cols.map((col) => col.list.length)
      const patch = {}
      this._distribute(list, this._count, heights, (ci, cell) => {
        patch[`cols[${ci}].list[${lengths[ci]++}]`] = cell
      })
      this._count = list.length
      cols.forEach((col, ci) => {
        if (lengths[ci] !== col.list.length) patch[`cols[${ci}].h`] = heights[ci]
      })
      if (Object.keys(patch).length) this.setData(patch)
    },

    _currentCell({ ci, index, key }) {
      const col = this.data.cols[ci]
      const cell = col && col.list[index]
      return cell && cell._wfKey === key ? cell : null
    },

    onLoad(e) {
      const dataset = e.currentTarget.dataset
      const { ci, index, src } = dataset
      const cell = this._currentCell(dataset)
      if (cell && cell._src === src && !cell._loaded) {
        this.setData({ [`cols[${ci}].list[${index}]._loaded`]: true })
      }
    },

    onError(e) {
      const dataset = e.currentTarget.dataset
      const { ci, index, src } = dataset
      const cell = this._currentCell(dataset)
      if (!cell || cell._src !== src || cell._loaded) return
      if (cell._fallback && cell._src !== cell._fallback) {
        this.setData({ [`cols[${ci}].list[${index}]._src`]: cell._fallback })
      } else {
        this.setData({ [`cols[${ci}].list[${index}]._loaded`]: true })
      }
    },

    onTap(e) {
      const cell = this._currentCell(e.currentTarget.dataset)
      const list = this.properties.list || []
      if (!cell || !(cell._wfId in list)) return
      this.triggerEvent('itemtap', { item: list[cell._wfId], index: cell._wfId })
    },

    onLower() {
      this.triggerEvent('loadmore')
    },
  },
})
