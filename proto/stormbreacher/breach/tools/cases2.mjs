let s=7; Math.random=()=>{s=(s+0x6d2b79f5)>>>0;let t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296};
const {newGame,step,won,retry,alive,aimPoint,spawn}=await import('../src/rules.js'); const {bot}=await import('../tools/bot.js');
const dt=1/90, f=x=>+x.toFixed(2);
const mk=(zone,gaps=[0,0,0])=>{const ev=[];const G=newGame((k,d)=>ev.push([k,d,G?.t]));for(let i=0;i<zone;i++){const w=G.walls[i],p=w.parts[gaps[i]];p.alive=false;w.gap=p;}G.zone=zone;const zs=[4,-45,-89,-172];G.M.x=zone?G.walls[zone-1].gap.cx:0;G.M.z=zs[zone];G.men.forEach((m,i)=>{m.x=G.M.x+(i%3-1)*1.3;m.z=G.M.z+4+Math.floor(i/3)*1.4});G.cp={x:G.M.x,z:G.M.z,zone,press:0,men:12,flags:{}};G.ev=ev;return G};
const run=(G,sec,I,god=true)=>{for(let t=0;t<sec;t+=dt){if(god){G.M.hp=100;G.men.forEach(m=>{if(!m.dead)m.hp=46})}step(G,typeof I==='function'?I(G,t):I,dt)}return G};
const N0={mx:0,mz:0,yaw:0};
const shootNest=(G)=>{const n=G.en.find(e=>e.kind==='nest');if(!n)return N0;const o={x:G.M.x+2,y:6,z:G.M.z+13},dx=n.x-o.x,dy=n.y+n.h*.6-o.y,dz=n.z-o.z,l=Math.hypot(dx,dy,dz);return{...N0,yaw:Math.atan2(-(n.x-G.M.x),-(n.z-G.M.z)),fire:true,aim:aimPoint(G,o,{x:dx/l,y:dy/l,z:dz/l})}};
console.log('--A');for(const z of[4,-10,-20,-34]){let ok=0,T=[],hp=[],dead=0;for(let i=0;i<20;i++){const G=mk(0);G.M.z=z;run(G,.05,N0);let t=0;while(t<120&&G.phase==='play'&&G.en.some(e=>e.kind==='nest')){step(G,shootNest(G),dt);t+=dt}if(G.phase!=='play')dead++;else if(t<120){ok++;T.push(t);hp.push(G.M.hp)}}console.log('stand z',z,'no guard, no god: killed both',ok,'/20 died',dead,'avg time',f(T.reduce((a,b)=>a+b,0)/T.length||0),'hp',f(hp.reduce((a,b)=>a+b,0)/hp.length||0))}
// zone1 same: nests dead & does zone supply pressure
{const G=mk(1);let tm=null;run(G,240,(G,t)=>{if(tm===null&&G.M.press>=60)tm=t;if(tm)G.M.press=Math.min(G.M.press,60);const e=G.en.filter(e=>e.kind==='nest');if(t>1)e.forEach(n=>n.hp=0);return{...N0,guard:true}});console.log('zone1 no nests: press>=60 at',tm&&f(tm))}
console.log('--H finale');
const fin=(name,setup,I,sec=40,god=false)=>{const G=mk(3,[0,0,1]);G.M.z=-205;G.tz=6;G.flags={d0:1};setup&&setup(G);let log=[];try{for(let t=0;t<sec&&G.gun.st!=='done';t+=dt){const st=G.gun.st,z=G.zone,ph=G.phase;if(god)G.M.hp=100;step(G,I(G,t),dt);if(G.phase==='won')won(G,dt);if(G.gun.st!==st||ph!==G.phase)log.push(`${t.toFixed(1)}:${G.gun.st}/${G.phase}@${f(G.M.x)},${f(G.M.z)}`);if(!Number.isFinite(G.M.x+G.M.z)){log.push('NaN');break}if(G.phase==='lost')break}}catch(e){log.push('EXC '+e.message)}console.log(name,log.join(' '),'men',alive(G).length,'hp',f(G.M.hp),'slowT',f(G.slowT));return G};
fin('normal',0,(G,t)=>({...N0,guard:true}));
fin('retreat to zone1',0,(G,t)=>({mx:G.M.z>-168&&G.M.z<-160?0:(Math.abs(G.M.x-13)>1&&G.M.z<-168?1:0),mz:-1,yaw:0,guard:t>5}));
fin('far behind wall1 z=-60',G=>{G.gun={st:'aim',t:0,x:0,z:0};G.M.z=-60;G.M.x=20},(G,t)=>({...N0,yaw:Math.atan2(G.M.x,(G.M.z+236)),guard:true}));
fin('side edge x=23 z=-230',G=>{G.M.x=23;G.M.z=-230},(G,t)=>({...N0,yaw:Math.atan2(G.M.x,(G.M.z+236)),guard:true}));
fin('hugging gate',G=>{G.M.x=0;G.M.z=-233.4},(G,t)=>({...N0,guard:true}));
fin('press during catch',0,(G,t)=>({...N0,guard:true,fire:G.gun.st==='catch'}));
fin('mash all along',0,(G,t)=>({...N0,guard:true,fire:(t*10|0)%2===0}));
fin('shatter in aim (press 99)',G=>{},(G,t)=>{if(G.gun.st==='aim'&&G.gun.t>2.9&&G.gun.t<3)G.M.press=100;return{...N0,guard:true}});
fin('no guard, no god',0,(G,t)=>N0,40);
fin('no guard, god',0,(G,t)=>N0,40,true);
fin('breach at the shot',G=>{G.M.press=50},(G,t)=>({...N0,guard:true,fire:G.gun.st==='aim'&&G.gun.t>5.59}));
{let c={};for(let i=0;i<60;i++){const G=mk(3,[0,0,1]);G.M.z=-205;G.tz=6;G.flags={d0:1};let t=0;const off=i/60*.3;while(t<9&&G.gun.st!=='catch'){step(G,{...N0,guard:true,fire:G.gun.st==='aim'&&G.gun.t>5.3+off},dt);if(G.gun.st==='aim'&&G.gun.t<5.3)G.M.press=60;t+=dt}c[G.gun.st+(G.M.br?'+br':'')]=(c[G.gun.st+(G.M.br?'+br':'')]||0)+1}console.log('breach started just before shot',JSON.stringify(c))}
{const G=mk(3,[0,0,1]);G.M.z=-205;G.tz=6;run(G,7,{...N0,guard:true});G.men.slice(0,11).forEach(m=>m.dead=true);console.log('st',G.gun.st)}
fin('all men die during catch',G=>{},(G,t)=>{if(G.gun.st==='hold')G.men.forEach(m=>{if(!m.dead){m.hp=1}});return{...N0,guard:true}});
console.log('gate bounce');{const G=mk(3,[0,0,1]);G.M.z=-215;G.flags={d0:1};G.M.press=99;G.M.guard=1;run(G,1,(G,t)=>({...N0,guard:true,fire:t>.03&&t<.1}));console.log(G.ev.filter(e=>e[0]==='bounce').map(e=>JSON.stringify(e[1])))}
console.log('--K cut');{const G=mk(2);G.M.press=50;G.M.guard=1;let p=0;run(G,5.35,N0);G.M.press=50;let c0=null,c1=null;run(G,8,(G)=>{if(G.cut&&c0===null)c0=G.M.press;if(!G.cut&&c0!==null&&c1===null)c1=[G.M.press,G.M.guard];return{...N0,guard:true}});console.log('press at cut start',f(c0),'end',c1.map(f))}
{ // fast through zone 2 to break wall2 around the cut
 const G=mk(2);G.M.z=-138;G.M.x=-14;G.M.press=60;G.tz=5.35;G.M.guard=1;const log=[];run(G,12,(G,t)=>{return{...N0,guard:true,fire:t>.02&&t<.08}});console.log('breach across wall2 at cut:',G.ev.filter(e=>['cut','wall','breach','radio'].includes(e[0])).map(e=>e[0]+(e[1]?.s?.slice(0,8)||'')).join(' '),'zone',G.zone,'z',f(G.M.z),'en behind',G.en.filter(e=>e.z>-160).length)}
{const G=mk(2);G.M.z=-160;G.M.press=60;G.M.x=-14;G.M.guard=1;run(G,.6,(G,t)=>({...N0,guard:true,fire:t>.02&&t<.08}));console.log('break wall2 before cut (tz<5.4): zone',G.zone,'flags',JSON.stringify(G.flags));run(G,20,N0);console.log(' cut shown',G.ev.some(e=>e[0]==='cut'),'tank',G.en.some(e=>e.kind==='tank'))}
console.log('--L both inner walls');for(const o of[[0,1],[1,0]]){const G=mk(2);G.flags={c0:1,c1:1,c2:1,c3:1,c4:1,c5:1};for(const pi of o){const p=G.walls[2].parts[pi];G.M.x=p.cx;G.M.z=-158;G.M.press=99;G.M.guard=1;run(G,.03,{...N0,guard:true});run(G,1.5,(G,t)=>({...N0,guard:true,fire:t>.02&&t<.08}));}run(G,25,N0);const M=G.M;console.log(o,'zone',G.zone,'broke',G.broke,'z',f(M.z),'secure',G.ev.filter(e=>e[0]==='secure').length,'men far',alive(G).filter(m=>Math.hypot(m.x-M.x,m.z-M.z)>14).length,'cp',f(G.cp.x))}
console.log('--M long sit');for(const zone of[0,1,2,3]){const G=mk(zone);let mx=0;run(G,600,(G,t)=>{mx=Math.max(mx,G.en.length);if(G.gun.st==='aim'&&G.gun.t>5)G.gun.t=0;return{...N0,guard:t%6<4,yaw:0}});console.log('zone',zone,'600s maxEn',mx,'en',G.en.length,JSON.stringify(G.en.reduce((a,e)=>(a[e.kind]=(a[e.kind]||0)+1,a),{})),'bul',G.bul.length,'men',alive(G).length,G.men.length,'phase',G.phase)}
console.log('--dash loss');for(const hz of[60,75,90,120,144,240]){let acc=0,lost=0,n=0;const h=1/90;for(let i=0;i<hz*60;i++){acc+=1/hz;let k=0;while(acc>=h&&k++<8)acc-=h;n++;if(!k)lost++}console.log(hz,'Hz frames without a step',(lost/n*100).toFixed(0)+'%')}
console.log('--click eaten');for(const d of[0,.03,.06,.09,.1,.12,.2]){const G=mk(1);G.M.press=70;run(G,.3,N0);G.M.press=70;run(G,1,(G,t)=>({...N0,guard:true,fire:t>=d&&t<d+.12}));console.log('left',d,'s after right, held .12s: breach',G.ev.some(e=>e[0]==='breach'))}
{const G=mk(0);run(G,1,N0);G.M.y=0;const o={x:2,y:9,z:17};console.log('look down aim',JSON.stringify(aimPoint(G,o,{x:0,y:-Math.sin(.9),z:-Math.cos(.9)})))}
