// Fictional input shared by the isolated Electron and OpenCode smoke paths.
export const seatGoal = `座椅调节执行器需求交接
项目：DEMO
需求ID：SEAT-97
版本：A
输入版本：I1
行程：20
公差：1
单位：mm
测量端：直线输出端
工况：常温空载
依据：DEMO-SPEC A §2
未决项：无`
export const changedSeatGoal = seatGoal
  .replace("版本：A", "版本：B")
  .replace("I1", "I2")
  .replace("20", "22")
  .replace("SPEC A", "SPEC B")
export const reviewedSeatGoal = changedSeatGoal + "\n复核人：示例工程师\n复核依据：DEMO-CR-2\n复核结论：同意接收"

export const dvpGoal = `座椅调节执行器 DVP&R 验证计划
DV项：DEMO/SEAT-97@A/DV-01
计划版本：1
样件配置：示例座椅滑轨总成 S1
样件数量：3
方法依据：DEMO-TEST-04 rev 1 §3
测量设备：位移计 L-01
试验负责人：示例试验工程师
复核人：示例系统工程师
计划日期：2027-01-15`
export const revisedDvpGoal = dvpGoal.replace("@A/", "@B/").replace("S1", "S2")
