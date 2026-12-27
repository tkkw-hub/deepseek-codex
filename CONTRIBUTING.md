# Contributing

欢迎提交 Issue 和 Pull Request。这个项目是社区维护的 DSH 插件，不是 OpenAI 或 DeepSeek 的官方项目。

## 开始之前

- 先搜索已有 Issue，避免重复。
- 报告问题时请提供：DSH 版本、Codex 版本、操作系统、复现步骤和脱敏后的日志。
- 不要在 Issue、PR、测试夹具或提交历史中包含真实 Token、Cookie、私人对话、公司文件或个人绝对路径。

## 本地开发

项目没有运行时 npm 依赖，也没有构建步骤；DSH 提供 Node.js 运行时。

```powershell
# 在仓库根目录
node tests/run-tests.mjs
# 或者
npm test
```

安装到本地 DSH 进行手工验证、调试日志位置和发布流程见 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)。架构与 RPC/工具清单见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

## 提交准则

- 保持改动聚焦；行为变化请同时更新 README、CHANGELOG 和相关测试。
- 新增 UI 文案时同时更新 `locale/zh.json` 与 `locale/en.json`，并补充 `client.js` 中对应的中英文词条。
- 涉及模型目录、历史对话过滤、额度解析、任务状态机或安全边界的改动，请添加或更新 `tests/run-tests.mjs` 中的测试。
- 不要提交 `.workgroup/`、`state.json`、`logs/`、真实历史对话或本地环境配置。
- 不要随意更改 `cordis.patch.yml` 中的 `workspace`；仓库默认不预设用户目录。需要固定默认路径的用户应在自己的安装环境中配置。
- 提交信息建议使用简洁的祈使句，例如 `fix: keep quota retry after restart` 或 `docs: add model switching guide`。

## 许可证

提交贡献即表示你同意以 [MIT License](LICENSE) 许可你的贡献。
