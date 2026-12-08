# Issue 通知链路

两条链路用途不同：

- **原始新建通知**：`.github/workflows/issue-to-slack.yml` 仅在
  `issues: opened` 时运行，通过现有 Slack Webhook 发到 `#zzz-automatic`。
  保留仓库 Actions Secret `SLACK_WEBHOOK_URL`；工作流只有独立的 Slack job，
  不发送邮件，也不带试验性用户提及。
- **核实后的成功回执**：GitHub 自带的 Issue 通知邮件 → Outlook 收件箱规则
  自动转发 → 专用 Gmail 新邮件事件唤醒 Mirai → Mirai 核实确为新建 Issue
  后，将成功回执发到 `#通用-杂谈联络`。邮件由 GitHub 产生，无需在 Actions
  配置发件服务。邮件转发、唤醒和回执不由本仓库工作流实现。

评论（comments）和关闭（close）通知邮件会按同一 Issue 合并到邮件会话，
但每封仍是独立消息。处理时应检查具体邮件的引用关系（如 `Message-ID`、
`In-Reply-To`、`References`）和内容，再到 GitHub 核实对应事件；不能仅凭
会话主题或“收到新邮件”判定为新建 Issue。以 `owner/repo` 和 Issue 编号
作为去重键，避免评论、关闭或重复转发触发重复的新建回执。

上述邮件链路仅完成了一次性成功测试，**不表示长期监听已经开启**。真实邮件
地址、Webhook、私有 ID 和凭据不写入仓库。

本地回归测试直接执行 workflow 的 Bash 脚本，使用伪造 Issue 事件和 mock curl，
不发外部消息。仅需 Python 标准库及工作流本身使用的 Bash、jq，无额外 Python
依赖；它不能验证 GitHub runner、真实 Webhook、邮箱规则或 Mirai 唤醒。

```sh
python3 -B -m unittest discover -s tests -p 'test_issue_notifications.py' -v
git diff --check
```
