// play.test.mjs 里“换了新规则”用的第 1 版规则
export const start = () => 0;
export const step = (s, op) => s + op.do;
export const upgrade = (s, op) => ({ sum: s, since: op.n }); // 第 1 版的局面 → 第 2 版的
