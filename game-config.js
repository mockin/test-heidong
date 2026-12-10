const N=4, MAX_ROUND=60, HITS=3;

const SPEED={'蓝':1,'绿':1,'红':2,'黄':3,'紫':2};

const COLORS=[{n:'蓝',c:'#2f7fd0'},{n:'红',c:'#d8483f'},{n:'黄',c:'#e0a02c'},{n:'绿',c:'#4f9e57'},{n:'紫',c:'#7f77dd'}];

// 开局裂痕格式为 [q, r, 已敲次数]。各关可用 initialHits 覆盖。
const INITIAL_HITS=[[-4,3,1],[0,-1,1],[4,-4,1],[-3,2,1],[-2,4,2],[-3,-1,2],[2,-4,2]];

// ballColors 使用 COLORS 下标。targetOrder 使用球编号，按从先到后排列。
const LEVELS=[
  {hits:3,ballColors:[0,0,0,1,1,1,2,2],targetOrder:[7,2,5,4,6,1,3,0]},
  {hits:3,targetOrder:[1,2,0]},
  {hits:3,targetOrder:[2,1,3,0]},
  {hits:3,targetOrder:[2,3,1,0]},
  {hits:3,targetOrder:[2,4,1,3,0]},
  {hits:3,targetOrder:[2,4,1,0,3]}
];
