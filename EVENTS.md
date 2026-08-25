# EVENTS

## 2026-08-25 — Opus 5 按 1 小时缓存写入价计费

- **操作者**：Codex
- **背景**：Tokscale 对 `claude-opus-5` 默认只给出 5 分钟缓存写入价 `$6.25/M`，但 Azure VM 的 Claude Code 转录中 `cache_creation_input_tokens` 全部属于 `ephemeral_1h_input_tokens`，官方 1 小时价为 `$10/M`。Token Monitor 原自定义价格界面只有输入、缓存读取、输出三档，不能持久覆盖缓存写入价。
- **决策理由**：把 `cacheWritePerM` 增加为正式第四档，自设置界面一路写入 tokscale 的 `cache_creation_input_token_cost_per_million_tokens`；本机为 `claude-opus-5` 配置 input `$5/M`、cache read `$0.5/M`、cache write `$10/M`、output `$25/M`。
- **影响范围**：Opus 5 的 API 等价成本按真实 1 小时缓存写入计价；Kimi/GLM 原有六条自定义价格同时从 2026-08-25 10:02 备份恢复。部署继续使用 `try-range` 分支，保留实际 token、任意区间/翻页、Heatmap、区间缓存与 MiniMax 定制。
- **事故与恢复**：首次部署时误从 `pr-client-hints` 上游 PR 分支打包，短暂覆盖了定制应用。发现后立即停止错误版本，切回含完整定制的 `try-range` 重建部署，并在 `app.asar` 中逐项验证上述定制与缓存写字段均存在。会话数据与 settings 未删除。
- **验证**：自定义价格相关 18 项测试通过；ESLint 的 4 个失败位于 `try-range` 既有区间代码，均不在本次 diff。tokscale `pricing claude-opus-5 --json` 返回 `source: Custom` 与 `cacheCreationInputTokenCost: 0.00001`。
- **相关提交**：`7853867`
