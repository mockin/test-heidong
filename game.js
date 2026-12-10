// ===== 引擎常量 =====
const DIRS=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
const DNAME=['东','东北','西北','西','西南','东南'];
const INBOUND_EDGE=['BC','AB','FA','EF','DE','CD'];
const EDGE_CN={BC:'左侧',AB:'左下方',FA:'右下方',EF:'右侧',DE:'右上方',CD:'左上方'};


function exposedDirs(q,r){
  const out=[];for(let d=0;d<6;d++){const [dq,dr]=DIRS[d];if(!inBoard(q+dq,r+dr))out.push(d);}return out;
}
function wallNext(color,dir,exposed){
  let d=null;
  if(exposed.length===3){for(const e of exposed){if(exposed.includes((e+1)%6)&&exposed.includes((e+2)%6)&&!exposed.includes((e+5)%6)){d=e;break;}}}
  else if(exposed.length===2){for(const e of exposed){if(exposed.includes((e+1)%6)&&!exposed.includes((e+5)%6)){d=e;break;}}}
  if(d!==null){
    const rel=(dir-d+6)%6,out=k=>(d+k)%6;
    if(exposed.length===3){
      if(rel===0)return{to:out(4),path:'粉/从AB'};
      if(rel===2)return{to:out(4),path:'黄/从AB'};
      // 三面角墙情形一：蓝、红右拐（蓝路径）；绿、黄、紫左拐（橙路径）
      if(rel===1)return(color==='蓝'||color==='红')?{to:out(5),path:'蓝/从AF'}:{to:out(3),path:'橙/从BC'};
    }else{
      if(rel===0)return{to:out(4),path:'紫/从AB'};
      if(rel===1)return{to:out(3),path:'绿/从BC'};
    }
  }
  return{to:(dir+1)%6,path:'默认60°'};
}

const key=(q,r)=>q+','+r;
const inBoard=(q,r)=>Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r))<=N;



const WALL_LIMIT=N+2/3;
const WALL_CORNERS=[[WALL_LIMIT,0],[0,WALL_LIMIT],[-WALL_LIMIT,WALL_LIMIT],[-WALL_LIMIT,0],[0,-WALL_LIMIT],[WALL_LIMIT,-WALL_LIMIT]];

function wallContact(q,r,dq,dr){
  const bounds=[[q,dq],[r,dr],[q+r,dq+dr]];
  const distance=Math.min(...bounds.filter(([,delta])=>delta).map(([value,delta])=>(Math.sign(delta)*WALL_LIMIT-value)/delta));
  return [q+dq*distance,r+dr*distance];
}

function simulate(level){
  const hits=level.hits||HITS;
  const cells=new Map();
  for(let q=-N;q<=N;q++)for(let r=-N;r<=N;r++)if(inBoard(q,r))cells.set(key(q,r),{q,r,hits:0,hole:false});
  const initialHits=level.initialHits??INITIAL_HITS;
  for(const [q,r,count] of initialHits){
    const cell=cells.get(key(q,r));
    cell.hits=count;
    cell.hole=count>=hits;
  }
  const initialBoard={
    hits:initialHits.filter(([, ,count])=>count<hits),
    holes:initialHits.filter(([, ,count])=>count>=hits).map(([q,r])=>[q,r])
  };
  const balls=level.balls.map((b,i)=>({id:b.id??i,color:b.color,speed:b.speed,q:b.q,r:b.r,dir:b.dir,alive:true,fallRound:null,fallPos:null}));
  const initial=balls.map(b=>({id:b.id,color:b.color,speed:b.speed,q:b.q,r:b.r,dir:b.dir,alive:true}));
  const history=[];let round=0;
  while(round<MAX_ROUND&&balls.some(b=>b.alive)){
    round++;const events=[];const paths={};
    const landings=new Map();
    for(const b of balls){
      if(!b.alive)continue;
      let steps=b.speed,guard=0;
      const cellsOnPath=[[b.q,b.r]];const waypoints=[[b.q,b.r]];
      while(steps>0&&guard++<40){
        const [dq,dr]=DIRS[b.dir];const nq=b.q+dq,nr=b.r+dr;
        if(!inBoard(nq,nr)){
          const res=wallNext(b.color,b.dir,exposedDirs(b.q,b.r));
          const contact=wallContact(b.q,b.r,dq,dr);
          waypoints.push(contact);
          events.push({t:'wall',contact,waypoint:waypoints.length-1,ball:b.id,from:b.dir,to:res.to,path:res.path,inEdge:INBOUND_EDGE[b.dir],q:b.q,r:b.r});
          b.dir=res.to;continue;
        }
        b.q=nq;b.r=nr;steps--;cellsOnPath.push([b.q,b.r]);waypoints.push([b.q,b.r]);
      }
      paths[b.id]={cells:cellsOnPath,waypoints};
      const c=cells.get(key(b.q,b.r));
      if(c.hole){b.alive=false;b.fallRound=round;b.fallPos={q:b.q,r:b.r};events.push({t:'fall',ball:b.id,q:b.q,r:b.r});continue;}
      if(!landings.has(c))landings.set(c,[]);
      landings.get(c).push(b);
    }
    for(const [c,group] of landings){
      for(const b of group){
        c.hits++;events.push({t:'hit',ball:b.id,q:b.q,r:b.r,hits:c.hits});
      }
      if(c.hits>=hits){c.hole=true;events.push({t:'break',q:c.q,r:c.r});}
    }
    const groups=new Map();
    for(const b of balls){if(!b.alive)continue;const k=key(b.q,b.r);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(b);}
    for(const g of groups.values())if(g.length>=2){
      const ds=g.map(b=>b.dir);g.forEach((b,i)=>b.dir=ds[(i+1)%g.length]);
      events.push({t:'collide',balls:g.map(b=>b.id),q:g[0].q,r:g[0].r,dirs:ds.slice()});
    }
    history.push({round,events,paths,balls:balls.map(b=>({id:b.id,q:b.q,r:b.r,dir:b.dir,alive:b.alive})),
      holes:[...cells.values()].filter(c=>c.hole).map(c=>[c.q,c.r]),
      hits:[...cells.values()].filter(c=>c.hits>0&&!c.hole).map(c=>[c.q,c.r,c.hits])});
  }
  const order=balls.slice().sort((a,b)=>(a.fallRound??Infinity)-(b.fallRound??Infinity)||a.id-b.id);
  const hitCounts=new Map([...cells].filter(([,cell])=>cell.hits).map(([k,cell])=>[k,cell.hits]));
  return {balls,initial,history,round,order,hitCounts,initialBoard};
}

// ===== 视图状态 =====
const S={level:0,sim:null,phase:'answer',round:0,answers:[],undo:[],pick:null,pending:null,verifying:false,
  anim:null, playing:false, raf:null, view:'2d'};
const $=id=>document.getElementById(id);
const ballColorIndex=id=>LEVELS[S.level].ballColors?.[id]??+id;
const ballColor=id=>COLORS[ballColorIndex(id)];
function ballLabel(id){
  const color=ballColor(id).n;
  const palette=LEVELS[S.level].ballColors;
  const sameColor=palette?.flatMap((index,i)=>index===ballColorIndex(id)?[i]:[]);
  return sameColor?.length>1?color+(sameColor.indexOf(+id)+1):color;
}
const ballHeight=id=>JUMPH[ballColorIndex(id)];
const SZ=27;
const px=(q,r)=>({x:SZ*Math.sqrt(3)*(q+r/2),y:SZ*1.5*r});
const hexPts=(x,y,s)=>{
  s=s||1;let out='';for(let i=0;i<6;i++){const a=(-90+i*60)*Math.PI/180;out+=(x+SZ*s*Math.cos(a)).toFixed(1)+','+(y+SZ*s*Math.sin(a)).toFixed(1)+' ';}
  return out.trim();
};
// 与参考视频一致的饼干裂纹：不规则多边形网格，按格子坐标固定随机，棋盘与规则图共用
function crackArt(q,r,h,x,y,rad){
  if(h<=0)return '';
  // 第 1 次撞击：三道中心放射的细裂（用户指定，回退到早期式样）
  if(h===1){
    const k=rad/27,P=p=>`${(x+p[0]*k).toFixed(1)} ${(y+p[1]*k).toFixed(1)}`;
    const ds=[
      'M'+[[-12,-7],[-5,-3],[0,1],[6,4],[12,8]].map(P).join(' L '),
      'M'+[[0,1],[3,-4],[6,-7]].map(P).join(' L '),
      'M'+[[0,1],[-3,6],[-6,9]].map(P).join(' L ')
    ];
    return ds.map(d=>`<path data-crack="1" d="${d}" fill="none" stroke="#fff8e8" stroke-width="2.1" opacity=".8" stroke-linecap="round" stroke-linejoin="round"/><path data-crack="1" d="${d}" fill="none" stroke="#b08b55" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
  }
  let seed=(((q+20)*73856093)^((r+20)*19349663))>>>0;
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const seg=(a,b,j)=>{
    const mx=(a.x+b.x)/2+(rand()-.5)*rad*j,my=(a.y+b.y)/2+(rand()-.5)*rad*j;
    return `M${a.x.toFixed(1)} ${a.y.toFixed(1)} L${mx.toFixed(1)} ${my.toFixed(1)} L${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  };
  // 三层错位散点连成不规则多边形网格，避免所有裂纹汇集到中心
  const rings=[{rr:.22,n:3},{rr:.48,n:6},{rr:.72,n:8}],pts=[];
  rings.forEach((ring,layer)=>{
    for(let i=0;i<ring.n;i++){
      const ang=(i/ring.n)*Math.PI*2+layer*.41+(rand()-.5)*.48,rr=rad*ring.rr*(.88+rand()*.2);
      pts.push({x:x+Math.cos(ang)*rr,y:y+Math.sin(ang)*rr,layer});
    }
  });
  const paths=[];
  pts.forEach((p,i)=>{
    const near=pts.map((o,j)=>({j,d:(o.x-p.x)**2+(o.y-p.y)**2,layer:o.layer})).filter(o=>o.j!==i&&o.layer>=p.layer).sort((a,b)=>a.d-b.d);
    near.slice(0,p.layer===2?2:3).forEach(o=>{if(o.j>i||o.layer>p.layer)paths.push(seg(p,pts[o.j],.2));});
  });
  if(h>=2){
    for(let k=0;k<6;k++){
      const a=pts[Math.floor(rand()*pts.length)],b=pts[Math.floor(rand()*pts.length)];
      if(a!==b&&Math.hypot(a.x-b.x,a.y-b.y)<rad*.75)paths.push(seg(a,b,.16));
    }
  }
  const hi=h===1?'#fff8e8':'#fff0d0',ink=h===1?'#b08b55':'#895827',w=h===1?1:1.9,hiw=h===1?2.1:3.3;
  let out='';
  for(const d of paths){
    out+=`<path data-crack="${h}" d="${d}" fill="none" stroke="${hi}" stroke-width="${hiw}" opacity=".8" stroke-linecap="round" stroke-linejoin="round"/>`;
    out+=`<path data-crack="${h}" d="${d}" fill="none" stroke="${ink}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  return out;
}
const crackLines=(q,r,h,x,y)=>crackArt(q,r,h,x,y,SZ);

function interp(cells,t){
  const n=cells.length-1;
  if(n<=0)return{q:cells[0][0],r:cells[0][1],seg:0};
  const f=Math.max(0,Math.min(1,t))*n;
  const i=Math.min(n-1,Math.floor(f)),u=f-i;
  return{q:cells[i][0]+(cells[i+1][0]-cells[i][0])*u,
         r:cells[i][1]+(cells[i+1][1]-cells[i][1])*u,seg:i};
}
function animT(){
  return (S.phase==='replay'&&S.anim&&S.anim.round===S.round)?S.anim.t:1;
}
function boardState(t){
  
  if(S.phase==='answer'||S.round===0)return {...S.sim.initialBoard,paths:{},balls:S.sim.initial.map(b=>({id:b.id,q:b.q,r:b.r,dir:b.dir,alive:true,speed:b.speed}))};
  const h=S.sim.history[S.round-1];
  if(t>=1)return h;
  const prev=S.round>1?S.sim.history[S.round-2]:S.sim.initialBoard;
  const balls=h.balls.map(b=>{
    const p=h.paths[b.id];
    if(!p)return{...b};
    const ip=interp(p.waypoints,t);
    const fall=h.events.find(e=>e.t==='fall'&&e.ball===b.id);
    const alive=fall?t<1:b.alive;
    const p2=p.waypoints[Math.min(p.waypoints.length-1,ip.seg+1)];
    const dq=Math.sign(p2[0]-p.waypoints[ip.seg][0]),dr=Math.sign(p2[1]-p.waypoints[ip.seg][1]);
    let dir=DIRS.findIndex(v=>v[0]===dq&&v[1]===dr);if(dir<0)dir=b.dir;
    return{...b,q:ip.q,r:ip.r,dir,alive};
  });
  return{holes:prev.holes,hits:prev.hits,paths:h.paths,balls};
}

function pathSvg(h,t){
  if(!$('pathChk').checked||!h||!h.paths||t<=0)return '';
  let out='';
  for(const bid in h.paths){
    const p=h.paths[bid],col=ballColor(bid).c,n=p.waypoints.length-1;
    if(n<1)continue;
    const cut=Math.min(n,t*n),i=Math.floor(cut),u=cut-i;
    const pts=p.waypoints.slice(0,i+1).map(([q,r])=>{const {x,y}=px(q,r);return x.toFixed(1)+','+y.toFixed(1);});
    if(u>0&&i<n){
      const a=px(p.waypoints[i][0],p.waypoints[i][1]),b=px(p.waypoints[i+1][0],p.waypoints[i+1][1]);
      pts.push((a.x+(b.x-a.x)*u).toFixed(1)+','+(a.y+(b.y-a.y)*u).toFixed(1));
    }
    if(pts.length>1)out+=`<polyline class="path" stroke="${col}" points="${pts.join(' ')}"/>`;
    const sp=px(p.waypoints[0][0],p.waypoints[0][1]);
    out+=`<circle class="pathstart" cx="${sp.x.toFixed(1)}" cy="${sp.y.toFixed(1)}" r="4.5" stroke="${col}"/>`;
    for(let k=1;k<=Math.min(n-1,i);k++){
      const {x,y}=px(p.waypoints[k][0],p.waypoints[k][1]);
      out+=`<circle class="pathdot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6" fill="${col}" opacity=".6"/>`;
    }
    for(const ti of h.events.filter(e=>e.t==='wall'&&e.ball===+bid).map(e=>e.waypoint)){
      if(ti/n>t+0.02)continue;
      const {x,y}=px(p.waypoints[ti][0],p.waypoints[ti][1]);
      out+=`<circle class="turnring" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7"/>`;
    }
  }
  return out;
}

function svgPoints(points){
  return points.map(([q,r])=>{const {x,y}=px(q,r);return `${x},${y}`;}).join(' ');
}

function previewSvg(){
  return S.sim.initial.map(({id})=>{
    const points=S.sim.history.flatMap(h=>h.paths[id]?.waypoints??[]);
    return `<polyline class="preview-path" stroke="${ballColor(id).c}" points="${svgPoints(points)}"/>`;
  }).join('');
}

function directionPicker(){
  const {q,r,id}=S.pending;
  const {x,y}=px(q,r),color=ballColor(id).c;
  const buttons=DIRS.map(([dq,dr],dir)=>{
    const p=px(dq,dr), angle=Math.atan2(p.y,p.x)*180/Math.PI;
    return `<g class="dir-choice" data-dir="${dir}" role="button" tabindex="0" aria-label="${DNAME[dir]}" transform="translate(${x+p.x*.72} ${y+p.y*.72})">
      <title>${DNAME[dir]}</title><circle r="14"/><path d="M-7 0H7 M2 -5L7 0L2 5" transform="rotate(${angle})"/></g>`;
  }).join('');
  return `<circle class="ball" cx="${x}" cy="${y}" r="11.5" fill="${color}"/>${buttons}`;
}


function renderTiles(st){
  const holeSet=new Set(st.holes.map(([q,r])=>key(q,r)));
  const hitMap=new Map(st.hits.map(([q,r,h])=>[key(q,r),h]));
  let svg='';
  for(let q=-N;q<=N;q++)for(let r=-N;r<=N;r++){
    if(!inBoard(q,r))continue;
    const {x,y}=px(q,r),k=key(q,r),hole=holeSet.has(k),h=hitMap.get(k)||0;
    const pick=S.phase==='answer'?' pick':'',deg=!hole&&h?` h${Math.min(h,2)}`:'';
    svg+=`<polygon class="tile${hole?' hole':deg}${pick}" data-q="${q}" data-r="${r}" points="${hexPts(x,y)}"/>`;
    if(hole){
      svg+=`<polygon points="${hexPts(x,y,.72)}" fill="#262523" stroke="#6a6154" stroke-width=".8" pointer-events="none"/>`;
      svg+=`<circle cx="${x-SZ*.3}" cy="${y-SZ*.22}" r="1.8" fill="#6a6154" opacity=".8" pointer-events="none"/>`;
      svg+=`<circle cx="${x+SZ*.34}" cy="${y+SZ*.14}" r="1.4" fill="#6a6154" opacity=".8" pointer-events="none"/>`;
    }else svg+=crackLines(q,r,h,x,y);
    if(S.phase==='answer')svg+=`<text class="coord" x="${x}" y="${y+3}">${q},${r}</text>`;
    const count=S.phase==='answer'?S.sim.hitCounts.get(k):0;
    if(count)svg+=`<text class="hit-count" x="${x+13}" y="${y+14}" aria-label="敲击 ${count} 次">×${count}</text>`;
  }
  svg+=`<polygon class="outer-wall" points="${svgPoints(WALL_CORNERS)}"/>`;
  return svg;
}

let tileLayerState;
function renderBoard(){
  const t=animT(),st=boardState(t);
  const round=S.phase==='answer'?0:Math.max(0,S.round-(t<1?1:0));
  if(tileLayerState?.sim!==S.sim||tileLayerState.phase!==S.phase||tileLayerState.round!==round){
    $('boardTiles').innerHTML=renderTiles(st);
    tileLayerState={sim:S.sim,phase:S.phase,round};
  }
  let svg='';
  if(S.phase==='answer'&&$('pathChk').checked)svg+=previewSvg();
  if(S.phase==='replay'||S.phase==='done')svg+=pathSvg({...st,events:S.sim.history[S.round-1]?.events??[]},t);
  for(const b of st.balls){
    if(S.pending?.id===b.id)continue;
    const {x,y}=px(b.q,b.r),col=ballColor(b.id).c;
    if(!b.alive){svg+=`<text class="mark" x="${x}" y="${y+6}">✕</text>`;continue;}
    const [dq,dr]=DIRS[b.dir],tip=px(b.q+dq*0.68,b.r+dr*0.68);
    svg+=`<line class="arrow" stroke="${col}" x1="${x}" y1="${y}" x2="${tip.x.toFixed(1)}" y2="${tip.y.toFixed(1)}"/>`;
    svg+=`<circle class="ballglow" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="16" fill="${col}"/>`;
    svg+=`<circle class="ball" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="11.5" fill="${col}"/>`;
    svg+=`<text class="blabel" x="${x.toFixed(1)}" y="${y+4}">${ballLabel(b.id)}</text>`;
    if(S.phase==='answer')svg+=`<text class="spd" x="${x.toFixed(1)}" y="${y+23}">${b.speed}格</text>`;
  }
  if(S.pending)svg+=directionPicker();
  $('boardMotion').innerHTML=svg;
}

// ===== 3D 演示视图：内嵌 Canvas 立体渲染（纯程序化，无外部资源） =====
// 饼干格与裂纹沿用原始样式；只强化"第 3 次撞击 → 碎裂成洞"的过程。
// 每回合球只跳一次：起点 →（撞墙折返）→ 落点，空过的格子不落地、不留裂痕。
const P3={CX:480,CY:375,SZ:38,TILT:.55,SHEAR:.10,ZS:.90,TILE_H:16,WALL_H:62};
const JUMPH=[30,58,92,38,70]; // 蓝/红/黄/绿/紫：互不相同的弹跳高度
const LAND=.82;               // 一回合中 t≤LAND 为飞行，之后为落点反应
const px3=(q,r)=>({x:P3.CX+P3.SZ*Math.sqrt(3)*(q+r/2),y:P3.CY+P3.SZ*1.5*r});
function proj(x,y,z){const dx=x-P3.CX,dy=y-P3.CY;return{x:P3.CX+dx*.96+dy*P3.SHEAR,y:P3.CY+dy*P3.TILT-(z||0)*P3.ZS};}
function hexPts3(x,y,s,z){const a=[];for(let i=0;i<6;i++){const ang=(-90+60*i)*Math.PI/180;a.push(proj(x+s*Math.cos(ang),y+s*Math.sin(ang),z));}return a;}
function shade(hex,f){const c=hex.replace('#','');const v=[0,2,4].map(i=>Math.max(0,Math.min(255,Math.round(parseInt(c.slice(i,i+2),16)*f))));return`rgb(${v.join(',')})`;}
function poly3(g,pts){g.beginPath();pts.forEach((p,i)=>i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y));g.closePath();g.fill();}
function ell3(g,x,y,rx,ry){g.beginPath();g.ellipse(x,y,Math.max(.2,rx),Math.max(.2,ry),0,0,Math.PI*2);}
function hs(q,r,k){let x=(Math.round(q)*374761393+Math.round(r)*668265263+Math.round(k)*2246822519)|0;x=Math.imul(x^(x>>>13),1274126177);return((x^(x>>>16))>>>0)/4294967296;}
const cl3=v=>Math.max(0,Math.min(1,v));

// ---------- 原始饼干地格样式（未改动） ----------
function tile3(g,q,r,h,hole){
  const {x,y}=px3(q,r),s=P3.SZ-1.4;
  const top=hexPts3(x,y,s,P3.TILE_H),bot=hexPts3(x,y,s,0);
  const base=hole?'#3a3936':(h>=2?'#e0b47a':h===1?'#f4e6c8':'#f3f0e8');
  const cyp=proj(x,y,P3.TILE_H).y;
  g.fillStyle=shade(base,.60);poly3(g,bot);
  for(let i=0;i<6;i++){
    const j=(i+1)%6;
    if((top[i].y+top[j].y)/2>cyp-0.5){
      g.fillStyle=shade(base,.72);
      g.beginPath();g.moveTo(top[i].x,top[i].y);g.lineTo(top[j].x,top[j].y);g.lineTo(bot[j].x,bot[j].y);g.lineTo(bot[i].x,bot[i].y);g.closePath();g.fill();
      g.strokeStyle='rgba(90,80,70,.22)';g.lineWidth=.7;g.stroke();
    }
  }
  g.fillStyle=base;poly3(g,top);g.strokeStyle=hole?'#2d2c29':'rgba(150,140,125,.5)';g.lineWidth=1;g.stroke();
  if(hole){
    const c=proj(x,y,P3.TILE_H+.5);
    g.beginPath();g.ellipse(c.x,c.y,12,6.5,0,0,Math.PI*2);g.fillStyle='#1e1d1b';g.fill();
    g.strokeStyle='#5c5a55';g.lineWidth=1.5;g.stroke();
    g.fillStyle='#6b6861';[[-8,-4,1.7],[9,3,1.4],[2,6,1.1]].forEach(([a,b,rr])=>{g.beginPath();g.ellipse(c.x+a,c.y+b,rr,rr*.7,0,0,Math.PI*2);g.fill();});
  }else if(h>0)crack3(g,h,x,y);
}
// 原始裂纹样式：1 次三道中心放射细裂，2 次琥珀网裂。静态显示，不做生长/闪烁。
function crack3(g,h,x,y){
  const segs=(h===1
    ? [[[-12,-7],[0,0],[6,4],[12,8]],[[0,0],[3,-4],[6,-7]],[[0,0],[-3,6],[-6,9]]]
    : [[[-12,-8],[-5,-3],[0,1],[6,5],[12,9]],[[11,-9],[5,-4],[0,1],[-6,6],[-11,10]],[[0,1],[3,-6],[7,-10]],[[5,-4],[9,2],[11,6]]]);
  for(const pts of segs){
    const p=pts.map(([a,b])=>proj(x+a,y+b,P3.TILE_H+.4));
    g.beginPath();p.forEach((v,i)=>i?g.lineTo(v.x,v.y):g.moveTo(v.x,v.y));
    g.strokeStyle=h===1?'#fff6e4':'#fff0d0';g.lineWidth=h===1?2.4:3.4;g.lineJoin='round';g.lineCap='round';g.stroke();
    g.strokeStyle=h===1?'#a9824f':'#895827';g.lineWidth=h===1?1.1:1.9;g.stroke();
  }
}

// ---------- 唯一新增的动画：第 3 次撞击后饼干碎裂成洞 ----------
// p=0 完整裂格 → 裂痕发亮 → 顶面裂成六瓣向外剥落 → 洞口由中心扩大 → 碎屑飞溅 → p=1 落定成原样洞格
function tile3Break(g,q,r,p){
  p=cl3(p);
  const {x,y}=px3(q,r),s=P3.SZ-1.4;
  const top=hexPts3(x,y,s,P3.TILE_H),bot=hexPts3(x,y,s,0);
  const cyp=proj(x,y,P3.TILE_H).y;
  const base='#e0b47a'; // 碎裂前是 2 次裂痕的琥珀色
  g.fillStyle=shade(base,.60);poly3(g,bot);
  for(let i=0;i<6;i++){
    const j=(i+1)%6;
    if((top[i].y+top[j].y)/2>cyp-0.5){
      g.fillStyle=shade(base,.72);
      g.beginPath();g.moveTo(top[i].x,top[i].y);g.lineTo(top[j].x,top[j].y);g.lineTo(bot[j].x,bot[j].y);g.lineTo(bot[i].x,bot[i].y);g.closePath();g.fill();
      g.strokeStyle='rgba(90,80,70,.22)';g.lineWidth=.7;g.stroke();
    }
  }
  g.fillStyle=base;poly3(g,top);g.strokeStyle='rgba(150,140,125,.5)';g.lineWidth=1;g.stroke();
  // 原有裂纹短暂发亮后随碎裂淡出（不是反复闪烁）
  g.save();g.globalAlpha=Math.max(0,1-p*2.1);poly3(g,top);g.clip();crack3(g,2,x,y);g.restore();
  const ctr=proj(x,y,P3.TILE_H+.4),c=proj(x,y,P3.TILE_H+.5);
  // 六瓣顶面剥落：先裂开，再向外飞出并旋转、淡出
  const ease=p*p*(3-2*p);
  for(let i=0;i<6;i++){
    const j=(i+1)%6,a=top[i],b=top[j];
    const mx=(a.x+b.x+ctr.x)/3,my=(a.y+b.y+ctr.y)/3;
    const dx=mx-ctr.x,dy=my-ctr.y,len=Math.hypot(dx,dy)||1;
    const alpha=p<.55?1:Math.max(0,1-(p-.55)/.45);
    g.save();g.globalAlpha=alpha;
    g.translate(dx/len*17*ease,dy/len*17*ease+24*p*p);
    g.rotate((hs(q,r,i)-.5)*1.5*ease);g.translate(-mx,-my);
    g.beginPath();g.moveTo(ctr.x,ctr.y);g.lineTo(a.x,a.y);g.lineTo(b.x,b.y);g.closePath();
    g.fillStyle=shade(base,.96);g.fill();
    g.strokeStyle='rgba(92,58,26,.72)';g.lineWidth=1.3;g.stroke();
    g.restore();
  }
  // 洞口：从中心扩大，边缘一圈碎渣
  const eg=cl3((p-.10)/.72),er=s*.66*eg;
  if(er>0){
    g.save();poly3(g,top);g.clip();
    g.fillStyle='#1e1d1b';ell3(g,c.x,c.y,er,er*.56);g.fill();
    g.strokeStyle='#5c5a55';g.lineWidth=1.2;g.stroke();
    g.restore();
  }
  // 饼干碎屑飞溅（带重力与旋转）
  for(let k=0;k<20;k++){
    const ang=hs(q,r,k)*Math.PI*2,sp=.4+hs(q,r,k+6)*.95;
    const px=c.x+Math.cos(ang)*sp*48*p,py=c.y+Math.sin(ang)*sp*24*p-Math.sin(Math.PI*p)*sp*28+38*p*p;
    g.save();g.globalAlpha=Math.max(0,1-p*.8);g.fillStyle=k%3===0?'#f8e2b8':(k%3===1?'#b67b38':'#e0b47a');
    g.translate(px,py);g.rotate(ang+p*4);g.fillRect(-2.8,-1.8,5.6,3.6);g.restore();
  }
  // 落定后与原始洞格完全一致
  if(p>.965)tile3(g,q,r,0,true);
}

// ---------- 完整玻璃墙：远侧清晰、近侧通透 ----------
function walls3(g,near){
  for(let i=0;i<WALL_CORNERS.length;i++){
    const a=px3(...WALL_CORNERS[i]),b=px3(...WALL_CORNERS[(i+1)%WALL_CORNERS.length]);
    if(((a.y+b.y)/2>P3.CY)!==near)continue;
    const floor=P3.TILE_H,top=floor+P3.WALL_H;
    const pa=proj(a.x,a.y,top),pb=proj(b.x,b.y,top);
    g.fillStyle=near?'rgba(180,212,220,.12)':'rgba(172,206,214,.23)';
    poly3(g,[proj(a.x,a.y,floor),proj(b.x,b.y,floor),pb,pa]);
    g.beginPath();g.moveTo(pa.x,pa.y);g.lineTo(pb.x,pb.y);
    g.lineWidth=2;g.strokeStyle=near?'rgba(120,168,178,.55)':'rgba(100,148,162,.8)';g.stroke();
  }
}

// ---------- 跳跃航点：起点 → 撞墙点 → 落点 ----------
function jumpPos(wp,t){
  const n=wp.length-1;if(n<=0)return{q:wp[0][0],r:wp[0][1]};
  const seg=[];for(let i=0;i<n;i++)seg.push(Math.max(1,Math.hypot(wp[i+1][0]-wp[i][0],wp[i+1][1]-wp[i][1])));
  const total=seg.reduce((a,b)=>a+b,0);let d=cl3(t)*total,i=0;
  while(i<n-1&&d>seg[i]){d-=seg[i];i++;}
  const u=cl3(d/seg[i]);
  return{q:wp[i][0]+(wp[i+1][0]-wp[i][0])*u,r:wp[i][1]+(wp[i+1][1]-wp[i][1])*u};
}

// ---------- QQ 软糖球：半透明果冻质感，无白高光点、无描边 ----------
function ghost3(g,bid,q,r,z,a){
  const f=px3(q,r),gp=proj(f.x,f.y,P3.TILE_H),cx=gp.x,cy=gp.y-z*P3.ZS-14,R=12.5,col=ballColor(bid).c;
  const gr=g.createRadialGradient(cx-R*.2,cy-R*.24,R*.05,cx,cy,R);
  gr.addColorStop(0,shade(col,1.22));gr.addColorStop(.5,shade(col,1.02));gr.addColorStop(1,shade(col,.72));
  g.save();g.globalAlpha=a;g.fillStyle=gr;ell3(g,cx,cy,R,R);g.fill();g.restore();
}
function ball3(g,bid,q,r,z,sx,sy,a){
  const f=px3(q,r),gp=proj(f.x,f.y,P3.TILE_H),col=ballColor(bid).c;
  const sh=1+z/150;
  g.save();g.globalAlpha=a*Math.max(.09,.28-z/320);g.fillStyle='rgba(82,74,62,.6)';ell3(g,gp.x,gp.y+3,12*sh,5.2*sh);g.fill();g.restore();
  const cx=gp.x,cy=gp.y-z*P3.ZS-14*sy,R=14;
  g.save();g.globalAlpha=a*.95;g.translate(cx,cy);g.scale(sx,sy);
  // 果冻主体：柔和渐变，中心透光，边缘加深，不出现纯白高光
  const gr=g.createRadialGradient(-R*.22,-R*.26,R*.05,0,0,R*1.05);
  gr.addColorStop(0,shade(col,1.28));gr.addColorStop(.46,shade(col,1.05));
  gr.addColorStop(.82,col);gr.addColorStop(1,shade(col,.64));
  g.fillStyle=gr;ell3(g,0,0,R,R);g.fill();
  // 内部柔光：模拟软糖的次表面透光，无硬边
  const inn=g.createRadialGradient(-R*.18,-R*.20,1,-R*.18,-R*.20,R*.74);
  inn.addColorStop(0,'rgba(255,255,255,.26)');inn.addColorStop(1,'rgba(255,255,255,0)');
  g.fillStyle=inn;ell3(g,0,0,R*.94,R*.94);g.fill();
  // 底部透光，做出软糖厚度
  g.save();g.globalAlpha=.26;g.fillStyle=shade(col,1.32);
  g.beginPath();g.ellipse(0,R*.52,R*.50,R*.22,0,0,Math.PI*2);g.fill();g.restore();
  g.fillStyle='#fff';g.font='bold 10px sans-serif';g.textAlign='center';g.textBaseline='middle';
  g.fillText(ballLabel(bid),0,0);
  g.restore();
}
function ballDead3(g,bid,q,r){
  const f=px3(q,r),gp=proj(f.x,f.y,P3.TILE_H);
  g.save();g.globalAlpha=.5;g.strokeStyle=shade(ballColor(bid).c,.7);g.lineWidth=2;
  g.beginPath();g.arc(gp.x,gp.y-11,8.5,0,Math.PI*2);g.stroke();
  g.beginPath();g.moveTo(gp.x-4,gp.y-15);g.lineTo(gp.x+4,gp.y-7);g.moveTo(gp.x+4,gp.y-15);g.lineTo(gp.x-4,gp.y-7);g.stroke();g.restore();
}

function renderBoard3D(){
  const c=$('board3d'),g=c.getContext('2d'),W=960,H=720;
  const sc=c.width/960;g.setTransform(sc,0,0,sc,0,0);g.clearRect(0,0,W,H);
  g.fillStyle='#faf9f6';g.fillRect(0,0,W,H); // 与程序页面背景一致，不加渐变底纹
  g.textAlign='left';g.textBaseline='alphabetic';
  g.fillStyle='#31414a';g.font='600 17px "Microsoft YaHei",sans-serif';
  const rnd=(S.phase==='replay'||S.phase==='done')?` · 回合 ${S.round}/${S.sim.round}`:' · 初始布局';
  g.fillText(`第${S.level+1}关${rnd}`,26,32);

  const t=animT(),replay=(S.phase==='replay'||S.phase==='done')&&S.round>0;
  const landed=t>=LAND,settle=cl3((t-LAND)/(1-LAND));
  const st=boardState(landed?1:0);
  const h=replay?S.sim.history[S.round-1]:null;

  walls3(g,false);
  const holeSet=new Set(st.holes.map(v=>key(v[0],v[1])));
  const hitMap=new Map(st.hits.map(v=>[key(v[0],v[1]),v[2]]));
  const breaking=new Set(landed&&h?h.events.filter(e=>e.t==='break').map(e=>key(e.q,e.r)):[]);
  const cells=[];for(let q=-N;q<=N;q++)for(let r=-N;r<=N;r++)if(inBoard(q,r))cells.push([q,r]);
  cells.sort((A,B)=>px3(...A).y-px3(...B).y);
  const brks=[];
  for(const [q,r] of cells){
    const k=key(q,r);
    if(breaking.has(k))brks.push([q,r]);
    else tile3(g,q,r,hitMap.get(k)||0,holeSet.has(k));
  }
  for(const [q,r] of brks)tile3Break(g,q,r,settle); // 碎裂格最后画，碎瓣不会被邻格盖住
  walls3(g,true);

  if(h&&$('pathChk').checked&&t>0){
    const fly=cl3(t/LAND);
    for(const bid in h.paths){
      const p=h.paths[bid],wp=p.waypoints,col=ballColor(bid).c,H0=ballHeight(bid);
      g.save();g.strokeStyle=col;g.globalAlpha=.26;g.lineWidth=1.8;g.setLineDash([4,5]);g.beginPath();
      for(let k=0;k<=28;k++){
        const u=fly*k/28,ip=jumpPos(wp,u),f=px3(ip.q,ip.r),z=H0*Math.sin(Math.PI*u);
        const pt=proj(f.x,f.y,P3.TILE_H+z+1);k?g.lineTo(pt.x,pt.y):g.moveTo(pt.x,pt.y);
      }
      g.stroke();g.restore();
      const sf=px3(wp[0][0],wp[0][1]),sp=proj(sf.x,sf.y,P3.TILE_H+.5);
      g.beginPath();g.arc(sp.x,sp.y,4,0,Math.PI*2);g.strokeStyle=col;g.globalAlpha=.5;g.lineWidth=1.4;g.stroke();g.globalAlpha=1;
    }
  }
  if(h){
    const fly=cl3(t/LAND);
    for(const e of h.events)if(e.t==='wall'){
      const p=h.paths[e.ball];if(!p)continue;
      const wp=p.waypoints;
      const u=waypointTime(wp,e.waypoint,true);
      if(Math.abs(fly-u)<.05){
        const f=px3(...e.contact),pt=proj(f.x,f.y,P3.TILE_H+ballHeight(e.ball)*Math.sin(Math.PI*u));
        const gr=g.createRadialGradient(pt.x,pt.y,1,pt.x,pt.y,24);
        gr.addColorStop(0,'rgba(255,216,154,.88)');gr.addColorStop(1,'rgba(255,216,154,0)');
        g.fillStyle=gr;ell3(g,pt.x,pt.y,24,24);g.fill();
      }
    }
  }

  const bs=st.balls.map(b=>{
    const p=h&&h.paths[b.id],wp=p?p.waypoints:null;
    let q=b.q,r=b.r,z=0,sx=1,sy=1,fly=0;
    if(replay&&!landed&&wp){
      fly=cl3(t/LAND);const ip=jumpPos(wp,fly);q=ip.q;r=ip.r;
      const v=Math.cos(Math.PI*fly);z=ballHeight(b.id)*Math.sin(Math.PI*fly);sx=1-.10*v;sy=1+.14*v;
    }else if(replay&&landed&&b.alive){
      const d=Math.exp(-5.5*settle)*Math.cos(2*Math.PI*1.2*settle);
      z=ballHeight(b.id)*.07*Math.max(0,Math.sin(Math.PI*Math.min(1,settle*1.6)))*Math.exp(-3*settle);
      sx=1+.13*d;sy=1-.18*d;
    }
    return{...b,q,r,z,sx,sy,fly,wp,dead:!b.alive};
  });
  if(replay&&!landed)for(const b of bs){
    if(!b.wp||b.dead)continue;
    for(const [back,a] of [[.05,.13],[.10,.08],[.15,.04]]){
      const u=b.fly-back;if(u<=0)continue;
      const ip=jumpPos(b.wp,u);ghost3(g,b.id,ip.q,ip.r,ballHeight(b.id)*Math.sin(Math.PI*u),a);
    }
  }
  bs.sort((A,B)=>{const a=px3(A.q,A.r),b=px3(B.q,B.r);return(a.y-A.z*.3)-(b.y-B.z*.3);});
  for(const b of bs){if(b.dead)ballDead3(g,b.id,b.q,b.r);else ball3(g,b.id,b.q,b.r,b.z,b.sx,b.sy,1);}

}

function renderActive(){if(S.view==='3d')renderBoard3D();else renderBoard();}

function renderForm(){
  const target=LEVELS[S.level].targetOrder;
  $('targetOrder').innerHTML=target.map(id=>`<span class="tag" style="background:${ballColor(id).c}">${ballLabel(id)}</span>`).join(' <span aria-hidden="true">→</span> ');
  $('answerForm').innerHTML=S.answers.map((ball,id)=>{
    const color=ballColor(id);
    const label=ball?`(${ball.q}, ${ball.r}) · ${DNAME[ball.dir]}`:'未放置';
    return `<div class="row"><button data-pick="${id}" aria-pressed="${S.pick===id}" ${S.phase!=='answer'||S.pending?'disabled':''}>
      <span class="tag" style="background:${color.c}">${ballLabel(id)}</span> ${label}</button>
      <span>每回合 ${SPEED[color.n]} 格</span></div>`;
  }).join('');
  $('placementHint').textContent=S.phase!=='answer'?'':S.pending?'选择棋盘上小球周围的箭头。':S.pick!==null?`点击棋盘放置${ballLabel(S.pick)}球。`:'选择一颗球开始放置，已放置的球也可以重新设置。';
}

function simulatePlacement(){
  S.sim=simulate({...LEVELS[S.level],balls:S.answers.filter(Boolean)});
}

function chooseDirection(dir){
  if(!S.pending)return;
  const {id,q,r}=S.pending;
  const color=ballColor(id).n;
  S.undo.push({id,previous:S.answers[id]});
  S.answers[id]={id,q,r,dir,color,speed:SPEED[color]};
  S.pending=null;S.pick=null;
  simulatePlacement();
  render();
  $('answerForm').querySelector(`[data-pick="${id}"]`)?.focus();
}

function undoPlacement(){
  if(S.phase!=='answer')return;
  if(S.pending){
    S.pending=null;
  }else{
    const last=S.undo.pop();
    if(!last)return;
    S.answers[last.id]=last.previous;
    S.pick=null;
    simulatePlacement();
  }
  render();
}

function renderLog(){
  if(S.phase==='answer'||S.round===0){$('log').innerHTML='<div>尚未开始推演。</div>';return;}
  const ev=S.sim.history[S.round-1].events;
  const txt=ev.map(e=>{
    if(e.t==='wall')return `R${S.round} ${ballLabel(e.ball)}从${EDGE_CN[e.inEdge]}飞来 → ${DNAME[e.to]}（${e.path.split('/')[0]}路径）`;
    if(e.t==='hit')return `R${S.round} ${ballLabel(e.ball)}踩(${e.q},${e.r}) 裂痕${e.hits}`;
    if(e.t==='break')return `R${S.round} (${e.q},${e.r}) 碎裂成洞`;
    if(e.t==='fall')return `R${S.round} ${ballLabel(e.ball)}落入(${e.q},${e.r}) 出局`;
    if(e.t==='collide')return `R${S.round} ${e.balls.map(i=>ballLabel(i)).join('+')}同格相撞 → 交换方向`;
  });
  $('log').innerHTML=txt.map(t=>'<div>'+t+'</div>').join('');
  $('log').scrollTop=$('log').scrollHeight;
}

function renderLegend(){
  if(S.phase==='answer'){
    $('legend').textContent='虚线预览当前布置的联合轨迹，格内 ×数字为累计敲击次数，包含开局已有的裂痕。';
    return;
  }
  const bh=LEVELS[S.level].hits||HITS;
  $('legend').textContent=`格子状态：1–${bh-1} 次撞击显示裂痕，第 ${bh} 次直接碎裂成洞；成洞后再有球落入才出局。自动播放时球逐格连续移动，淡色轨迹同步生长：空心圈=起点，小圆点=途经格，红色虚线圈=撞墙改向。`;
}
function render(){
  renderActive();renderForm();renderLog();renderLegend();
  $('phase').textContent=({answer:'放置',replay:S.verifying?'验证中':'回放',done:'验证完成'})[S.phase];
  $('roundInfo').textContent=S.phase==='answer'?`已放置 ${S.answers.filter(Boolean).length} / ${S.answers.length}`:`回合 ${S.round} / ${S.sim.round}`;
  $('editBtn').disabled=S.phase==='answer'||S.verifying;
  $('prevBtn').disabled=S.phase==='answer'||S.round<=0||S.playing;
  $('nextBtn').disabled=S.phase==='answer'||S.round>=S.sim.round||S.playing;
  $('playBtn').disabled=S.phase==='answer'||S.verifying;
  $('submitBtn').disabled=S.phase!=='answer'||!!S.pending||S.answers.some(b=>!b);
  $('view3d').disabled=S.phase==='answer';
  $('cancelVerifyBtn').hidden=!S.verifying;
  renderDropProgress(S.phase==='done'?S.sim.round:Math.max(0,S.round-(S.anim?.landed?0:1)));
  $('resetAnswerBtn').disabled=S.phase!=='answer'||(S.pick===null&&!S.answers.some(Boolean));
  $('undoAnswerBtn').disabled=S.phase!=='answer'||(!S.pending&&!S.undo.length);
}

// ===== 音效：Web Audio 合成，柔和钟琴音色，无外部资源 =====
let audioCtx=null,soundOn=true;
function ensureAudio(){
  try{
    if(!audioCtx)audioCtx=new (window.AudioContext||window.webkitAudioContext)();
    if(audioCtx.state==='suspended')audioCtx.resume();
    return audioCtx;
  }catch(e){return null;}
}
// 钟琴：基频 + 两个轻微泛音，快速衰减，避免锯齿波/方波的刺耳感
function chime(freq,dur,vol,delay){
  const ctx=ensureAudio();if(!ctx)return;
  const t=ctx.currentTime+(delay||0),g=ctx.createGain();
  g.gain.setValueAtTime(.0001,t);
  g.gain.exponentialRampToValueAtTime(vol||.025,t+.008);
  g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  g.connect(ctx.destination);
  [[1,1],[2.01,.22],[3.02,.08]].forEach(([mul,amp])=>{
    const o=ctx.createOscillator(),pg=ctx.createGain();
    o.type='sine';o.frequency.setValueAtTime(freq*mul,t);
    pg.gain.value=amp;o.connect(pg);pg.connect(g);
    o.start(t);o.stop(t+dur+.02);
  });
}
// 掉落：柔和下滑音
function glide(from,to,dur,vol,delay){
  const ctx=ensureAudio();if(!ctx)return;
  const t=ctx.currentTime+(delay||0),o=ctx.createOscillator(),g=ctx.createGain();
  o.type='sine';o.frequency.setValueAtTime(from,t);
  o.frequency.exponentialRampToValueAtTime(to,t+dur);
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol||.025,t+.02);
  g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  o.connect(g);g.connect(ctx.destination);o.start(t);o.stop(t+dur+.02);
}
const PENTA=[523.25,587.33,659.25,783.99,880,1046.5]; // C5 D5 E5 G5 A5 C6
function playSfx(kind,e,delay){
  if(!soundOn)return;
  switch(kind){
    case 'wall':    chime(392,.09,.012,delay); break;                       // 轻"嗒"
    case 'hit':     chime(PENTA[Math.min(Math.max(e.hits-1,0),5)],.17,.020,delay); break;
    case 'break':   chime(196,.32,.028,delay);chime(293.66,.28,.016,delay+.03); break;
    case 'fall':    glide(440,196,.34,.028,delay); break;
    case 'collide': chime(659.25,.15,.018,delay);chime(783.99,.15,.015,delay+.035); break;
  }
}
// 手动翻回合（无动画）：一次性播放，轻微错开
function sfxBurst(events){
  if(!soundOn||!events)return;
  let d=0;
  for(const e of events){
    playSfx(e.t,e,d);
    d+=e.t==='wall'?.05:.07;
  }
}
// 自动播放：把每个事件映射到动画时间轴。撞墙在球走到墙格那一刻响，
// 落点类事件在回合末球真正落地时才响，不再在回合开头一股脑播完。
function waypointTime(points,index,weighted){
  if(!weighted)return index/Math.max(1,points.length-1);
  const lengths=points.slice(1).map(([q,r],i)=>Math.max(1,Math.hypot(q-points[i][0],r-points[i][1])));
  return lengths.slice(0,index).reduce((a,b)=>a+b,0)/lengths.reduce((a,b)=>a+b,0);
}

function buildSfxQueue(h){
  const is3d=S.view==='3d';
  return h.events.map(e=>({
    at:e.t==='wall'?waypointTime(h.paths[e.ball].waypoints,e.waypoint,is3d)*(is3d?LAND:1):is3d?LAND:1,
    kind:e.t,ev:e
  })).sort((a,b)=>a.at-b.at);
}

// ===== 动画控制 =====
function maxSteps(h){
  let n=0;for(const bid in h.paths)n=Math.max(n,h.paths[bid].cells.length-1);return n;
}
function stopPlay(){
  if(S.raf)cancelAnimationFrame(S.raf);
  S.raf=null;S.playing=false;S.anim=null;
  $('playBtn').textContent='自动播放';
}
function startRoundAnim(ts){
  const h=S.sim.history[S.round-1];
  const per=+$('speedSel').value;

  S.anim={round:S.round,startTs:ts,duration:Math.max(520,maxSteps(h)*per),t:0,
    sfxQueue:buildSfxQueue(h),sfxIdx:0};
}
function playLoop(ts){
  if(!S.playing)return;
  const cur=S.anim;
  cur.t=Math.min(1,(ts-cur.startTs)/cur.duration);
  renderActive();
  if(S.verifying&&cur.t>=(S.view==='3d'?LAND:1)&&!cur.landed){
    cur.landed=true;
    renderDropProgress(S.round);
  }
  let endDelay=0;
  while(cur.sfxIdx<cur.sfxQueue.length&&cur.sfxQueue[cur.sfxIdx].at<=cur.t){
    const item=cur.sfxQueue[cur.sfxIdx++];
    playSfx(item.kind,item.ev,item.at>=1?endDelay:0);
    if(item.at>=1)endDelay+=.055;
  }
  if(cur.t===1){
    if(S.round>=S.sim.round){
      stopPlay();
      if(S.verifying)finishVerification();
      render();
      return;
    }
    S.round++;
    startRoundAnim(ts);
    renderLog();
    $('roundInfo').textContent=`回合 ${S.round} / ${S.sim.round}`;
  }
  S.raf=requestAnimationFrame(playLoop);
}
function setLevel(i){
  stopPlay();
  S.level=i;S.phase='answer';S.round=0;S.verifying=false;
  S.answers=LEVELS[i].targetOrder.map(()=>null);S.undo=[];S.pick=null;S.pending=null;
  simulatePlacement();
  $('resultCard').style.display='none';
  setView('2d');
  render();
}

function submit(){
  if(S.phase!=='answer'||S.pending||S.answers.some(b=>!b))return;
  $('resultCard').style.display='none';
  S.verifying=true;
  S.round=0;
  startPlayback();
}

function renderDropProgress(completedRound=0){
  const line=$('dropProgress');
  line.hidden=!S.verifying&&S.phase!=='done';
  if(line.hidden)return;
  const groups=[];
  for(const b of S.sim.order){
    if(b.fallRound===null||b.fallRound>completedRound)break;
    const last=groups.at(-1);
    if(last?.round===b.fallRound)last.labels.push(ballLabel(b.id));
    else groups.push({round:b.fallRound,labels:[ballLabel(b.id)]});
  }
  const order=groups.map(({labels})=>labels.length>1?labels.join('、')+'（并列）':labels[0]).join(' → ')||'暂无';
  const caption='已落球顺序  '+order;
  if(line.textContent!==caption)line.textContent=caption;
}
function finishVerification(){
  S.verifying=false;S.phase='done';
  const target=LEVELS[S.level].targetOrder;
  const fallen=S.sim.order.filter(b=>b.fallRound!==null);
  const correct=fallen.length===target.length&&fallen.every((b,i)=>b.id===target[i]&&(!i||b.fallRound>fallen[i-1].fallRound));
  const groups=[];
  for(const b of fallen){
    const last=groups.at(-1);
    const label=`${ballLabel(b.id)}球`;
    if(last?.round===b.fallRound)last.labels.push(label);
    else groups.push({round:b.fallRound,labels:[label]});
  }
  const actual=groups.map(({round,labels})=>`${labels.join('、')}（第 ${round} 回合）`).join(' → ')||'无';
  const remaining=S.sim.balls.filter(b=>b.alive).map(b=>ballLabel(b.id)+'球');
  $('result').innerHTML=`<strong class="${correct?'ok':'bad'}">${correct?'作答成功':'未达到目标顺序'}</strong>
    <p>实际掉落顺序　${actual}</p>${remaining.length?`<p>到达回合上限时仍未落洞　${remaining.join('、')}</p>`:''}`;
  $('resultCard').style.display='block';
}

// ===== 规则弹窗（图文并茂） =====
const PC={粉:'#d4537e',黄:'#e0a02c',蓝:'#2f7fd0',橙:'#d85a30',紫:'#7f77dd',绿:'#4f9e57'};
function ruleHex(cx,cy,opt){
  opt=opt||{};const R=opt.r||30,pts=[];
  for(let i=0;i<6;i++){const a=(-90+i*60)*Math.PI/180;pts.push((cx+R*Math.cos(a)).toFixed(1)+','+(cy+R*Math.sin(a)).toFixed(1));}
  // 与游戏画面共用同一套裂纹与底色；成洞后不再画裂纹（第 3 次撞击直接变洞）
  const h=opt.hole?0:(opt.hits||0);
  const fill=opt.hole?'#3a3936':(h===1?'#f7ecd4':h>=2?'#eac48c':(opt.fill||'#f2f0ea'));
  let s=`<polygon points="${pts.join(' ')}" fill="${fill}" stroke="#c9c7bf" stroke-width="1.4"/>`;
  if(opt.hole){
    const ir=R*.72,ipts=[];
    for(let i=0;i<6;i++){const a=(-90+i*60)*Math.PI/180;ipts.push((cx+ir*Math.cos(a)).toFixed(1)+','+(cy+ir*Math.sin(a)).toFixed(1));}
    s+=`<polygon points="${ipts.join(' ')}" fill="#262523" stroke="#6a6154" stroke-width=".8"/>`;
    s+=`<circle cx="${(cx-R*.3).toFixed(1)}" cy="${(cy-R*.22).toFixed(1)}" r="1.8" fill="#6a6154" opacity=".8"/>`;
    s+=`<circle cx="${(cx+R*.34).toFixed(1)}" cy="${(cy+R*.14).toFixed(1)}" r="1.4" fill="#6a6154" opacity=".8"/>`;
  }else if(h>0){
    s+=crackArt(opt.q||0,opt.seedR||0,h,cx,cy,R);
  }
  return s;
}
const RV=32,RVX={},RVY={};
['A','B','C','D','E','F'].forEach((n,i)=>{const a=(90+i*60)*Math.PI/180;RVX[n]=RV*Math.cos(a);RVY[n]=RV*Math.sin(a);});
const REDGE={AB:['A','B'],BC:['B','C'],CD:['C','D'],DE:['D','E'],EF:['E','F'],FA:['F','A']};
function remid(e){if(e==='AF')e='FA';const p=REDGE[e];return{x:(RVX[p[0]]+RVX[p[1]])/2,y:(RVY[p[0]]+RVY[p[1]])/2};}
function rarrow(x1,y1,x2,y2,color,w){
  w=w||2.6;const ang=Math.atan2(y2-y1,x2-x1),L=8;
  const ax=x2+L*Math.cos(ang+Math.PI-0.48),ay=y2+L*Math.sin(ang+Math.PI-0.48);
  const bx=x2+L*Math.cos(ang+Math.PI+0.48),by=y2+L*Math.sin(ang+Math.PI+0.48);
  return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/><polygon points="${x2.toFixed(1)},${y2.toFixed(1)} ${ax.toFixed(1)},${ay.toFixed(1)} ${bx.toFixed(1)},${by.toFixed(1)}" fill="${color}"/>`;
}
function rpath(fromE,toE,color,off){
  const a=remid(fromE),b=remid(toE);
  // 同一来向有多条路径时，沿边方向微调起点，避免两条来向箭头重叠成一条
  let ox=0,oy=0;
  if(off){
    const p=REDGE[fromE],ex=RVX[p[1]]-RVX[p[0]],ey=RVY[p[1]]-RVY[p[0]],L=Math.hypot(ex,ey)||1;
    ox=ex/L*off;oy=ey/L*off;
  }
  const sx=a.x*1.75+ox,sy=a.y*1.75+oy,mx=a.x*0.22+ox*0.35,my=a.y*0.22+oy*0.35;
  let s=rarrow(sx,sy,mx,my,color);
  s+=`<line x1="${mx.toFixed(1)}" y1="${my.toFixed(1)}" x2="${(b.x*0.22).toFixed(1)}" y2="${(b.y*0.22).toFixed(1)}" stroke="${color}" stroke-width="2" opacity=".7"/>`;
  s+=rarrow(b.x*0.22,b.y*0.22,b.x*1.75,b.y*1.75,color);
  return s;
}
function wallFig(walls,paths,label){
  let s='<svg viewBox="-66 -66 132 134" width="150" height="152">';
  s+=ruleHex(0,0,{r:RV});
  for(const w of walls){const p=REDGE[w];s+=`<line x1="${RVX[p[0]]}" y1="${RVY[p[0]]}" x2="${RVX[p[1]]}" y2="${RVY[p[1]]}" stroke="#d85a30" stroke-width="5" stroke-linecap="round" opacity=".85"/>`;}
  for(const p of paths)s+=rpath(p.from,p.to,p.color,p.off);
  if(label)s+=`<text x="0" y="61" text-anchor="middle" font-size="11" fill="#6b6a65">${label}</text>`;
  return s+'</svg>';
}
function collideFig(in1,out1,in2,out2,label){
  let s='<svg viewBox="-72 -66 144 134" width="160" height="150">';
  s+=ruleHex(0,0,{r:RV})+rpath(in1,out1,'#2f7fd0')+rpath(in2,out2,'#d8483f');
  s+=`<text x="0" y="61" text-anchor="middle" font-size="11" fill="#6b6a65">${label}</text>`;
  return s+'</svg>';
}
function speedFig(){
  const R=20,gap=35,rows=[
    {n:'蓝',c:'#2f7fd0',step:1,d:'每格一跳'},
    {n:'绿',c:'#4f9e57',step:1,d:'每格一跳'},
    {n:'红',c:'#d8483f',step:2,d:'空一格跳'},
    {n:'紫',c:'#7f77dd',step:2,d:'空一格跳'},
    {n:'黄',c:'#e0a02c',step:3,d:'空两格跳'}
  ];
  let s='<svg viewBox="0 0 480 338" width="100%" height="338">';
  rows.forEach((row,ri)=>{
    const y=30+ri*66;
    s+=`<text x="4" y="${y+4}" font-size="12" font-weight="600" fill="#2c2c2a">${row.n}</text>`;
    for(let k=0;k<5;k++){
      const cx=88+k*gap;s+=ruleHex(cx,y,{r:R});
      if(k%row.step===0){
        s+=`<circle cx="${cx}" cy="${y}" r="10" fill="${row.c}" stroke="#fff" stroke-width="2.4"/>`;
        s+=`<text x="${cx}" y="${y+3}" text-anchor="middle" font-size="9" fill="#fff">${k+1}</text>`;
      }else{
        s+=`<circle cx="${cx}" cy="${y}" r="9" fill="none" stroke="${row.c}" stroke-width="1.4" stroke-dasharray="3 2" opacity=".6"/>`;
        s+=`<text x="${cx}" y="${y+3}" text-anchor="middle" font-size="8" fill="${row.c}">跳过</text>`;
      }
    }
    s+=`<text x="${88+5*gap+6}" y="${y+4}" font-size="12" fill="#6b6a65">${row.d}</text>`;
  });
  return s+'</svg>';
}
function crackFig(hits){
  // 与游戏一致：前 hits-1 次显示裂痕，第 hits 次直接碎裂成洞（深色无裂纹）
  hits=hits||4;
  const steps=[{h:0,t:'完整'}];
  for(let i=1;i<hits;i++)steps.push({h:i,t:i+' 次'});
  steps.push({hole:1,t:hits+' 次→洞'},{hole:1,t:'下一球掉'});
  let s=`<svg viewBox="0 0 ${steps.length*94+20} 150" width="100%" height="150">`;
  steps.forEach((st,i)=>{
    const cx=48+i*94;
    s+=ruleHex(cx,52,{r:26,hits:st.h,hole:st.hole,q:i,seedR:0});
    s+=`<text x="${cx}" y="106" text-anchor="middle" font-size="11" fill="#6b6a65">${st.t}</text>`;
    if(i<steps.length-1)s+=`<text x="${cx+47}" y="57" text-anchor="middle" font-size="15" fill="#a5a39c">→</text>`;
  });
  s+=`<circle cx="${48+(steps.length-1)*94}" cy="22" r="9" fill="#4f9e57" class="rbouncer"/>`;
  return s+'</svg>';
}
function figRow(cards){
  return '<div style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start">'+cards.map(c=>`<div style="flex:1;min-width:180px;background:#fbfaf7;border:1px solid var(--line);border-radius:10px;padding:8px;text-align:center"><div>${c.svg}</div><div style="font-size:12px;color:var(--mut);padding:4px 2px 2px">${c.cap}</div></div>`).join('')+'</div>';
}
function renderRules(){
  let h='';
  h+=`<section class="rsec"><h3>① 这是什么游戏</h3>
  <p class="lead">按题目给出的顺序，让所有糖球依次落洞。</p>
  <div class="steps">
    <div class="step"><b>1 · 选球</b><span>从右侧选择一颗糖球</span></div>
    <div class="step"><b>2 · 放置</b><span>点一个格子，再点球周围的方向箭头</span></div>
    <div class="step"><b>3 · 看轨迹</b><span>每放好一球，已放置的球一起重新模拟</span></div>
    <div class="step"><b>4 · 验证</b><span>全部放好后播放，按指定顺序逐个落洞即成功</span></div>
  </div>
  <div class="rtip">同回合掉落的球视为并列。三颗或更多球同时落到一个未成洞的格子时，按球的固定编号轮换方向。</div></section>`;
  h+=`<section class="rsec"><h3>② 五种球的速度：每回合跳几格</h3>
  <p class="lead">蓝、绿<b>每格一跳</b>；红、紫<b>空一格跳</b>（一次走 2 格）；黄<b>空两格跳</b>（一次走 3 格）。彩色实心球是落点，虚线圈是被飞过去的格子。紫球只出现在 5 球的第 5、6 关。</p>
  <div class="rfig">${speedFig()}</div>
  <div class="rtip">关键：只有<b>落点</b>那一格会裂。红球、紫球空过的 1 格，黄球空过的 2 格都不产生裂缝；飞过洞也不会掉下去。</div></section>`;
  const bh=LEVELS[S.level].hits||HITS;
  h+=`<section class="rsec"><h3>③ 碎裂与掉落：第几次掉</h3>
  <p class="lead">每格饼干累计被砸 <b>${bh} 次</b>：1–${bh-1} 次只出现裂痕，<b>第 ${bh} 次直接完全碎裂成洞</b>。<b>砸碎它的那颗球不会掉</b>，之后有球落到这个洞上才出局，也就是<b>第 ${bh+1} 次撞击才掉落</b>。</p>
  <div class="rfig">${crackFig(bh)}</div>
  <div class="rtip">开局已有裂痕的格子会把初始敲击次数计入成洞门槛。第一关有 8 颗蓝、红、黄球，同色球用编号区分。</div></section>`;
  h+=`<section class="rsec"><h3>④ 球碰球：三种相撞</h3>
  <p class="lead">两球在同一格相遇就改变方向。下面三种情形，本质都是<b>交换两球的方向</b>——记住这一句就够了。</p>
  <p class="lead"><b>怎么判定相撞：</b>必须是两球在<b>同一回合结束时落在同一格</b>，才算相撞。如果只是两球路径中途有重合的部分、甚至同时经过同一格，但<b>最终落点不是同一格，就不算相撞</b>。</p>
  ${figRow([
    {svg:collideFig('AB','AB','DE','DE','① 对向'),cap:'两球正面对撞 → 各自原路弹回'},
    {svg:collideFig('AB','EF','BC','DE','② 相邻'),cap:'两球从相邻方向来 → 各自向侧后方弹开'},
    {svg:collideFig('AB','AF','CD','DE','③ 隔边'),cap:'两球从隔一个方向来 → 向另一侧弹开'}
  ])}
  <div class="rtip">只在回合末比对最终落点：路径交叉但落点不同 → 不相撞；只有落点同格 → 交换方向。</div></section>`;
  h+=`<section class="rsec"><h3>⑤ 撞墙：按颜色路径拐弯</h3>
  <p class="lead">球撞到棋盘外边框（图中<b style="color:#d85a30">橙色粗线</b>）会按既定路径拐弯，不消耗步数，改向后继续走完剩余格数。左列是三面角墙，右列是两面边墙。</p>
  <div class="rcallout"><b>⚠ 最容易看漏：三面角墙“情形一”会分成两个方向！</b><br>
  <b style="color:#2f7fd0">蓝球、红球 → 右拐</b>（蓝路径）　　<b style="color:#4f9e57">绿球、黄球、紫球 → 左拐</b>（橙路径）</div>
  ${figRow([
    {svg:wallFig(['EF','DE','CD'],[{from:'AB',to:'AF',color:PC.蓝,off:-6},{from:'AB',to:'BC',color:PC.橙,off:6}],'情形一 · 三墙'),cap:'从左下方来：蓝红走蓝路径向右下，绿黄紫走橙路径向左'},
    {svg:wallFig(['EF','DE','CD'],[{from:'AF',to:'AB',color:PC.黄}],'情形二 · 三墙'),cap:'从右下方来 → 往左下方弹开（黄路径）'},
    {svg:wallFig(['EF','DE','CD'],[{from:'BC',to:'AB',color:PC.粉}],'情形三 · 三墙'),cap:'从左侧来 → 往左下方弹开（粉路径）'}
  ])}
  <div style="height:12px"></div>
  ${figRow([
    {svg:wallFig(['EF','DE'],[{from:'AF',to:'CD',color:'#888780'},{from:'CD',to:'AF',color:'#888780'}],'情形四 · 两墙'),cap:'从右下、左上两个方向来 → 不撞，继续原方向'},
    {svg:wallFig(['EF','DE'],[{from:'BC',to:'AB',color:PC.紫}],'情形五 · 两墙'),cap:'从左侧来 → 往左下方弹开（紫路径）'},
    {svg:wallFig(['EF','DE'],[{from:'AB',to:'BC',color:PC.绿}],'情形六 · 两墙'),cap:'从左下方来 → 往左侧弹开（绿路径）'}
  ])}
  <div class="rtip">其余边界形态（单边、四边）图中未定义，暂按默认转 60° 处理。橙色粗线代表墙，箭头颜色对应路径名：粉 / 黄 / 蓝 / 橙 / 紫 / 绿。</div></section>`;
  $('rulesBody').innerHTML=h;
}
$('rulesBtn').onclick=()=>{renderRules();$('rulesModal').hidden=false;};
$('rulesClose').onclick=()=>{$('rulesModal').hidden=true;};
$('rulesModal').addEventListener('click',e=>{if(e.target===$('rulesModal'))$('rulesModal').hidden=true;});
document.addEventListener('keydown',e=>{if(e.key==='Escape')$('rulesModal').hidden=true;});
renderRules();

// ===== 初始化 =====
const sel=$('levelSel');
LEVELS.forEach((_,i)=>{const o=document.createElement('option');o.value=i;o.textContent='关卡 '+(i+1);sel.appendChild(o);});
sel.onchange=e=>setLevel(+e.target.value);
$('resetBtn').onclick=()=>setLevel(S.level);
$('resetAnswerBtn').onclick=()=>{if(S.phase==='answer')setLevel(S.level);};
$('undoAnswerBtn').onclick=undoPlacement;
function returnToPlacement(){
  stopPlay();S.phase='answer';S.round=0;S.verifying=false;
  $('resultCard').style.display='none';setView('2d');render();
}
$('editBtn').onclick=returnToPlacement;
$('cancelVerifyBtn').onclick=returnToPlacement;
$('prevBtn').onclick=()=>{stopPlay();if(S.round>0){S.phase='replay';S.round--;render();}};
$('nextBtn').onclick=()=>{stopPlay();if(S.round<S.sim.round){S.phase='replay';S.round++;render();sfxBurst(S.sim.history[S.round-1].events);}};
function startPlayback(){
  if(S.round===0||S.round>=S.sim.round)S.round=1;
  S.phase='replay';S.playing=true;
  startRoundAnim(performance.now());
  $('playBtn').textContent='暂停';
  render();
  S.raf=requestAnimationFrame(playLoop);
}
$('playBtn').onclick=()=>{
  if(S.playing){stopPlay();render();return;}
  startPlayback();
};

$('submitBtn').onclick=submit;
$('soundBtn').onclick=()=>{soundOn=!soundOn;$('soundBtn').textContent=soundOn?'🔊 音效：开':'🔇 音效：关';if(soundOn)ensureAudio();};
$('pathChk').onchange=renderActive;
function setView(v){
  S.view=v;
  $('view2d').classList.toggle('on',v==='2d');$('view3d').classList.toggle('on',v==='3d');
  $('board').style.display=v==='2d'?'block':'none';
  $('board3d').hidden=v!=='3d';
  $('legend').style.display=v==='2d'?'block':'none';
  $('legend3d').style.display=v==='3d'?'block':'none';
  renderActive();
}
$('view2d').onclick=()=>setView('2d');
$('view3d').onclick=()=>setView('3d');
$('speedSel').onchange=()=>{if(S.playing&&S.anim)startRoundAnim(performance.now());};
$('answerForm').addEventListener('click',e=>{
  const button=e.target.closest('[data-pick]');
  if(!button||S.phase!=='answer'||S.pending)return;
  S.pick=+button.dataset.pick;render();
  $('answerForm').querySelector(`[data-pick="${S.pick}"]`)?.focus();
});
$('board').addEventListener('click',e=>{
  const direction=e.target.closest('[data-dir]');
  if(direction){chooseDirection(+direction.dataset.dir);return;}
  const tile=e.target.closest('[data-q]');
  if(!tile||S.phase!=='answer'||S.pick===null||S.pending)return;
  const q=+tile.dataset.q,r=+tile.dataset.r;
  if(S.answers.some(b=>b&&b.id!==S.pick&&b.q===q&&b.r===r)){
    $('placementHint').textContent='这一格已经有球，请选择其他格子。';return;
  }
  S.pending={id:S.pick,q,r};render();
  $('board').querySelector('[data-dir]')?.focus();
});
$('board').addEventListener('keydown',e=>{
  const direction=e.target.closest('[data-dir]');
  if(direction&&(e.key==='Enter'||e.key===' ')){e.preventDefault();chooseDirection(+direction.dataset.dir);}
  if(e.key==='Escape'&&S.pending){S.pending=null;render();$('answerForm').querySelector(`[data-pick="${S.pick}"]`)?.focus();}
});

setLevel(0);
