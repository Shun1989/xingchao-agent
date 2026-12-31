---
version: alpha
name: Xingchao Stillwater
description: A desktop engineering workspace with legible surfaces and an independent fleet identity.
colors:
  primary: "#286997"
  on-primary: "#FFFFFF"
  canvas: "#081522"
  surface: "#142A3C"
  ink: "#F5F4EF"
  muted: "#B7CBDA"
typography:
  display:
    fontSize: 40px
    fontWeight: 600
  compact-heading:
    fontSize: 28px
    fontWeight: 600
  label:
    fontSize: 14px
    fontWeight: 500
  control:
    fontSize: 13px
    fontWeight: 500
  caption:
    fontSize: 12px
    fontWeight: 400
  heading:
    fontFamily: "system-ui, PingFang SC, Microsoft YaHei UI, sans-serif"
    fontSize: 30px
    fontWeight: 600
    lineHeight: 1.24
  body:
    fontFamily: "system-ui, PingFang SC, Microsoft YaHei UI, sans-serif"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 1.6
rounded:
  indicator: 2px
  small: 8px
  control: 10px
  entry: 12px
  panel: 16px
  panorama: 18px
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
components:
  action:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.control}"
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
---

# 静水航台

## Overview

以现有舰队资产为识别点。用 Apple 桌面分栏的结构区分导航、工作和检查，用 Material 的语义色角色区分底面、内容与交互。顶部留给选中舰队，正文采用平稳实底。主色示例对应深海蓝铜，实际配色随舰队切换。

## Colors

文字使用主题正文色，次级文字向正文色混合。输入框、侧栏、弹层与报告独立于场景透明度。焦点线、选中记号和状态文字同时提供非色彩线索。高对比模式使用原生主题的强对比色板。

## Typography

中文用系统无衬线字体，主题标题可保留舰队专属字体。正文行高约 1.6。长编号可折行，日期与版本使用等宽数字。

## Layout

第一轮以大幅场景与并列卡片为主，测试小窗口时重复信息推迟了任务入口。

    | 导航 | 舰队场景与人数       | 舰长 |
    |      | 等宽信息卡 × 5       |      |
    |      | 任务与证据           |      |

第二轮保留场景横幅，把主操作放在阅读起点。删除重复计数与泛化口号，目录按可用宽度换列，历史用紧凑行，展开后显示追溯和退回原因。

    | 导航 | 当前团队       规划新航程 | 舰长 |
    |      | 选团目录 / 目标与模板    |      |
    |      | 成员 / 执行顺序与确认    |      |
    |      | 历史、状态、按需展开证据 |      |

## Components

侧栏用位置标记当前页。任务起步选项只填入草稿。舰队条目使用自己的纹章，外部团队回退至锚标。危险操作保留原有权限。聊天、知识、连接、补给及设置共用焦点、字号和表面层级。

## Do's and Don'ts

保留主任务区域的阅读空间。避免用标签堆叠代替标题、用彩色小圆点假装在线状态，或把方案得分描述成用户研究。不要让背景画面穿过表格、正文和审批文字。
