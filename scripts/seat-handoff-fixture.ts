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
