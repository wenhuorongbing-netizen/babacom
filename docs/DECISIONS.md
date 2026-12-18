# 仍生效的决策

- **2026-10-13**　[#50](https://github.com/wenhuorongbing-netizen/babacom/issues/50) 采用标准 Matrix，优先选择维护中的 Element，以最小定制保留单一权威及可升级性。来源：[D16](archive/04-open-decisions.md#d16-matrix迁移2026-10-13) 和 [PRD §7](PRD-matrix-migration.md#7-解决方案与迁移约束)。
- **2026-11-22**　PO 流程重置 Q1–Q4：每 PR 只走快速自动门和正常 review，普通扩范围可同 PR 提交且仍由可信 base 裁决。文档合并，实时状态只维护在 GitHub Issues 和里程碑。暂停 R0 / N1–N5 逐项审批链。来源：2026-11-22 PO 裁决。
- **2026-11-23**　[Element fork](https://github.com/wenhuorongbing-netizen/babacom-element-web/tree/babacom/main) 的 `babacom/main` 是产品线，受保护并有必需 CI 检查。`babacom-base/v1.12.30` 锁定为未改动的上游参考，升级跟随上游稳定 tag。允许带标识与校验和的未签名 Windows 内测包，签名在 RC 验收。来源：2026-11-23 PO 裁决。
- **2026-12-04**　范围缩减（[#174](https://github.com/wenhuorongbing-netizen/babacom/issues/174)）。审计时 36 张迁移票 0 关闭、13 张同时进行中，且还没有朋友能用的服务器；旧原型没有数据库，会话只在内存，没有要迁移的数据。
  - 终点是一次真实游戏夜。Alpha 是 milestone「Alpha：游戏夜」的 9 张票，全部关闭即完成；其余工作在 milestone「Later」。
  - 每票最多 5 条验收，每条用测试或一行人工结果核对；同时最多 2 张票进行中。
  - G0–G6 门禁、迁移/切换/回滚演练、两周观察和逐文件退役流程不再适用。
  - 删除旧原型（apps/、packages/、tests/、infra/、根 package.json 及其 CI），不走退役流程。Git 历史保留全部内容。
  - 政策：公开注册关闭，联邦关闭，由管理员发邀请。
  - 取代 2026-10-04 / 2026-10-06「旧活动路径继续遵守 T1/T2 契约」，以及 2026-11-22 中「G5/G6 单独验收」与「M24 是宣称 PRD 完成的前置」两句。
  - 来源：2026-12-04 Jack 裁决。
- **2026-12-17**　账号管理（#67）。BabaCom 客户端里自己做中文「管理后台」，不用现成的 synapse-admin；后台只经 SSH 隧道访问 Synapse 管理接口，不对公网；忘记密码由管理员在后台重置，不收集邮箱。来源：2026-12-17 Jack 裁决。
- **2026-12-18**　产品方向（[PRD](PRD.md)）。
  - 目标从“办成一次游戏夜”扩大为对标 Discord，分功能、体验设计、文案三个方向推进。游戏夜仍是第一个检查点。
  - 开放注册：网页版 `app.beidi.games` 和 Windows 版都能直接注册，不要邀请码，不收集邮箱或手机号；注册后自动进入 BabaCom 空间和默认频道。取代 2026-12-04“公开注册关闭，由管理员发邀请”和 2026-12-17 的邀请码部分。联邦仍关闭。
  - 先做电脑端（Windows + 网页），手机 App 以后再定。
  - 取代 [Scope v2](01-scope-v2.md) Won't 列里的“公开注册”；其余 Won't 项按 PRD 的优先级重新排。
  - 来源：2026-12-18 Jack 裁决。
- **2026-12-18**　服务器和身份组（[PRD](PRD.md)）。
  - 任何注册用户都能建自己的服务器，和 Discord 一样：起名、上传图标，自带一个文字频道和一个语音频道，用邀请链接拉人。BabaCom 社区本身也用这个流程重建。
  - 权限用 Discord 式身份组：有名字和颜色，一人可有多个，频道可按身份组单独设看、发言、进语音。界面里不再出现数字权限等级。
  - 实现限制：Matrix 每人每个频道只有一个权限数字，所以身份组按排位生效，排位高的身份组自动拥有排位低的身份组的全部权限；谁都不能改排位不低于自己的身份组。
  - 身份组从 P2 提到 P1。#71“只有管理员能建频道”改为“只有有「管理频道」权限的人能建频道”，随身份组一起验收。
  - 来源：2026-12-18 Jack 裁决。

旧裁决、签认和证据出处见 [docs/archive/04-open-decisions.md](archive/04-open-decisions.md)。
