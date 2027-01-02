import type { Problem } from './model'

const pairs: [number, number, string, string][] = [
  [33,81,'When duplicates obscure the sorted half, which bounds can you still discard?', '重复值让有序区间难以判断时，还能排除哪些位置？'],
  [46,47,'How do duplicate values change the choices at one recursion level?', '出现重复值时，同一递归层应怎样去重？'],
  [39,40,'How does single use change the next starting index?', '每个元素只能用一次时，下一层从哪个下标开始？'],
  [198,213,'What breaks when the first and last houses are adjacent?', '首尾相邻后，哪些选择不能同时保留？'],
  [200,695,'What should each traversal return to measure area instead of counting islands?', '从统计岛屿数量改为求最大面积，每次遍历应返回什么？'],
  [1,167,'How does sorted input change your space requirements?', '输入有序后，能否减少额外空间？'],
  [15,18,'How many values must be fixed before a two-pointer scan?', '增加一个加数后，双指针扫描前要固定几个值？'],
  [78,90,'Which branches now produce identical subsets?', '哪些分支会产生重复子集？'],
  [51,52,'Which state can be omitted if only the number of boards matters?', '只需方案数时，可以省去哪些棋盘信息？'],
  [53,918,'How can you represent a wrapping subarray? Test all-negative input.', '如何表示跨越首尾的子数组？试试全负输入。'],
  [56,57,'How does a sorted, disjoint input simplify insertion?', '原区间有序且互不重叠时，怎样简化插入？'],
  [62,63,'How do obstacles affect the first row and column?', '障碍会怎样影响首行和首列的初始化？'],
  [70,746,'What changes in the base cases and the recurrence when steps have costs?', '台阶有代价后，初始条件和转移方程怎样变化？'],
  [79,212,'How could many words share a prefix search?', '一次搜索多个单词时，如何复用共同前缀？'],
  [121,122,'Which state transition becomes legal with unlimited trades?', '允许多次交易后，新增了哪种状态转移？'],
  [206,92,'Which links must be restored after reversing only part of a list?', '只翻转局部链表时，哪些连接需要恢复？'],
  [207,210,'What must be recorded to return a valid ordering?', '从判断可行性到输出合法顺序，需要多记录什么？'],
  [208,211,'When a wildcard matches any letter, how does traversal branch?', '通配符能匹配任意字母时，遍历如何分支？'],
]

export function variants(problems: Problem[], visible: Set<string>) {
  const byId = new Map(problems.map(p => [p.id, p]))
  return pairs.flatMap(([first, second, en, zh]) => {
    const a = byId.get('leetcode:' + first), b = byId.get('leetcode:' + second)
    return a && b && (visible.has(a.id) || visible.has(b.id)) ? [{ pair: [a,b], en, zh }] : []
  })
}
