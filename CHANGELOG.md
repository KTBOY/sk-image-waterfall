# 更新日志 (Changelog)

本项目的所有显著改动都会记录在此文件中。

格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.0.0/)，版本号遵循[语义化版本 semver](https://semver.org/lang/zh-CN/)。

## [未发布]

## [1.0.1] - 2026-12-31

### 新增

- 新增 `发布组件.bat` 一键发布脚本（自动切官方源、检查/唤起登录、拦截重复版本、演练确认、浏览器安全密钥发布、线上验证）
- 新增 GitHub Actions 工作流 `.github/workflows/publish.yml`：推送 main 自动发版，通过 npm Trusted Publisher（OIDC）免 token / 免 OTP 发布
- 新增 `scripts/release.mjs` 自动发版脚本：按提交信息判定版本级别（feat→minor、fix→patch、BREAKING→major），自动升版本并归档修改日志

### 变更

- 瀑布流兼容整表追加和父级数组路径追加，组件仅下发新增卡片和受影响的列高。点击从原列表读取完整数据。
- `组件发布流程.md` 补充：安全密钥（passkey）2FA 的发布方式说明、发布组件.bat 用法、CI/CD 自动发布章节
- 瀑布流分页仅下发新增卡片并隔离过期图片事件
- 接入 GitHub Actions 自动发版（OIDC Trusted Publisher 免 token 发布、自动升版本与归档 CHANGELOG）
- 初始化 sk-image-waterfall 组件包（组件复刻、使用文档、发布流程、提交脚本、changelog 规则）

### 修复

- 忽略已重建卡片和已切换图片源的过期事件，骨架屏隐藏后停止流光动画。

## [1.0.0] - 2026-07-25

### 新增

- 首个版本：图片瀑布流组件 `image-waterfall`（预留高度防抖动、骨架屏流光、图片淡入、多列最矮优先分配、触底加载、加载失败回退、CSS 变量主题化）
- `README.md` 速查文档（特性 / 属性 / 事件 / 插槽 / CSS 变量表）
- `USAGE.md` 手把手接入指南（含可直接运行的完整示例页）
- `组件发布流程.md` 发布流程文档（编写流程 / 注意事项 / 发布清单）
- `提交代码.bat` 一键提交脚本（add → commit → push）
- `.qoder/rules/auto-changelog.md` 自动生成修改日志规则
