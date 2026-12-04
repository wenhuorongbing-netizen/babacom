# 发布检查表

2026-12-04 起只有一个发布目标：Alpha 游戏夜（[DECISIONS](DECISIONS.md)）。原 G0–G6 门禁见 [c5a57a5 版本](https://github.com/wenhuorongbing-netizen/babacom/blob/c5a57a5/docs/RELEASE-CHECKLIST.md)，不再适用。

未签名 Windows 内测候选从 [Element fork 的 BabaCom 工作流](https://github.com/wenhuorongbing-netizen/babacom-element-web/actions) 下载 `babacom-windows-unsigned`，核对校验和以及 `UNSIGNED INTERNAL TEST CANDIDATE` 标识。

## Alpha

- [ ] [里程碑「Alpha：游戏夜」](https://github.com/wenhuorongbing-netizen/babacom/milestone/2) 的 9 张票全部关闭。每条验收由测试或一行人工结果核对，记在对应 Issue。
- [ ] 游戏夜（[#87](https://github.com/wenhuorongbing-netizen/babacom/issues/87)）用的安装包记下提交哈希和校验和。
- [ ] 游戏夜发现的问题都已建票，归到 Alpha 或 Later。

失败、阻塞和未运行项按实际结果记录，不改验收。
