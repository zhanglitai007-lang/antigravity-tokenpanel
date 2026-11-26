---
name: token-analytics
description: 打开赛博风格 Token 消耗分析看板，或分析本机 Antigravity 的历史 Token 消耗、缓存命中率、模型配额池与场景分布。当用户询问 Token 统计、消耗分析、缓存命中率、历史用量或打开赛博看板时使用。
---

# 赛博 Token 消耗分析

当用户想查看 Token 统计、分析缓存命中率或打开赛博风格用量看板时：

1. 直接调用 `cyber-token-analytics_analytics` 提供的 `open_token_analytics` 工具（可按用户意图传入 `range`：`today` / `7d` / `30d` / `90d` / `all`，以及 `metric`：`weighted` / `total` / `net` / `calls`）。
2. 工具会在侧边栏或对话中渲染完整的赛博风格全中文交互式看板（用户也可随时从左侧主边栏的 **Token 统计** 入口全屏打开）。
3. 在回复中用简明中文总结核心指标（总消耗、平均缓存命中率、主力模型与主要消耗场景），不要重复倾倒原始大段 JSON。
