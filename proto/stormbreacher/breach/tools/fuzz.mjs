let s=1; Math.random=()=>{s=(s+0x6d2b79f5)>>>0;let t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296};
const {newGame,step,won,retry,alive}=await import('../src/rules.js'); const {bot}=await import('../tools/bot.js');
const N=+process.argv[2]||40, SEC=+process.argv[3]||400, dt=1/90; const rep={};
const note=(k,o)=>{const r=rep[k]??={n:0,ex:[]};r.n++;if(r.ex.length<3)r.ex.push(o)};
const pol={
 random:(G,m)=>{if(m.t<=0){m.t=.1+Math.random()*1.5;m.I={mx:Math.random()*2-1,mz:Math.random()*2-.6,yaw:Math.random()<.3?Math.random()*6.28:(Math.random()-.5)*1.5,guard:Math.random()<.6}}m.t-=dt;return{...m.I,fire:Math.random()<.3,dash:Math.random()<.02,aim:{x:G.M.x,y:1,z:G.M.z-20}}},
 guardFwd:(G,m)=>({mx:0,mz:1,yaw:0,guard:true,fire:false}), fwd:(G)=>({mx:0,mz:1,yaw:0,guard:false,fire:false}), idle:()=>({mx:0,mz:0,yaw:0}), guardIdle:()=>({mx:0,mz:0,yaw:0,guard:true}),
 mash:(G,m)=>({mx:0,mz:1,yaw:0,guard:true,fire:(m.n=(m.n||0)+1)%6<3,dash:m.n%90==0}),
 left:(G,m)=>({mx:-1,mz:.6,yaw:0,guard:true,fire:G.M.press>=(G.obj?.need||25)&&(m.n=(m.n||0)+1)%2==0}), right:(G,m)=>({mx:1,mz:.6,yaw:0,guard:true,fire:G.M.press>=(G.obj?.need||25)&&(m.n=(m.n||0)+1)%2==0}),
 rush:(G,m)=>{const I=bot(G,m,.95);I.dash=true;return I},
 botNoise:(G,m)=>{const I=bot(G,m,.7);if(m.r>0){m.r-=dt;return{...m.J,fire:I.fire}}if(Math.random()<.004){m.r=Math.random()*2.5;m.J={mx:Math.random()*2-1,mz:Math.random()*2-1,yaw:Math.random()*6.28,guard:Math.random()<.5,dash:Math.random()<.5}}return I},
 botBack:(G,m)=>{const I=bot(G,m,.8);const k=Math.floor(G.t/20)%3;if(k==2)return{...I,mz:-1,mx:0,yaw:0,fire:false};return I},
};
for(const [name,f] of Object.entries(pol)) {let z=[0,0,0,0,0],w=0,maxZ=0,D=0,shat=0,tt=[];
 for(let i=0;i<N;i++){s=i*7919+1;const ev={};let tl=null;const G=newGame((k,d)=>{ev[k]=(ev[k]||0)+1;tl?.push(k);}),m={t:0,right:i%2};let zt=0,lz=0,px=0,pz=4,stuck=new Map(),emb=0,t=0,seenPast=false;
  try{for(;t<SEC&&G.gun.st!=='done';t+=dt){const ph=G.phase,br=!!G.M.br; const I=f(G,m);step(G,I,dt);if(G.phase==='won')won(G,dt);let rt=false;if(G.phase==='lost'){retry(G);rt=true;seenPast=false}
   const M=G.M,where=()=>({i,t:+t.toFixed(1),zone:G.zone,x:+M.x.toFixed(2),z:+M.z.toFixed(2),px:+px.toFixed(2),pz:+pz.toFixed(2),br});
   for(const k of['x','z','y','hp','press','yaw','vx','vz','guard'])if(!Number.isFinite(M[k])){note(name+' NaN M.'+k,where());throw 'nan'}
   for(const a of[...G.men,...G.en,...G.bul])if(!Number.isFinite(a.x+a.z+a.y)){note(name+' NaN ent',where());throw 'nan'}
   if(!rt&&G.phase==='play'){const j=Math.hypot(M.x-px,M.z-pz);if(j>1.2)note(name+' teleport',{...where(),j:+j.toFixed(1)});
    if(M.z>7.01)note(name+' z>7',where()); if(Math.abs(M.x)>24)note(name+' |x|>24',where());
    let e=false;for(const w of G.walls){if(Math.abs(M.z-w.z)<2.55&&!w.parts.some(p=>!p.alive&&M.x>p.x0+.6&&M.x<p.x1-.6))e=w; if(!w.gap&&M.z<w.z-1&&!seenPast){seenPast=true;note(name+' PAST UNBROKEN wall'+w.id,where())}}
    if(e){emb+=dt;if(emb>.5&&emb-dt<=.5)note(name+' embedded wall'+e.id,where())}else emb=0;
    for(const a of alive(G)){let bad=false;for(const w of G.walls)if(Math.abs(a.z-w.z)<1.3&&!w.parts.some(p=>!p.alive&&a.x>p.x0+.6&&a.x<p.x1-.6))bad='inwall'+w.id;for(const w of G.walls)if((a.z-w.z)*(M.z-w.z)<0&&Math.hypot(a.x-M.x,a.z-M.z)>14)bad=bad||'behind'+w.id+(w.gap?'gap':'nogap');
      if(bad&&a.st==='follow'){const q=(stuck.get(a.id)||0)+dt;stuck.set(a.id,q);if(q>15&&q-dt<=15)note(name+' man stuck '+bad,{...where(),mx:+a.x.toFixed(2),mz:+a.z.toFixed(2)})}else stuck.set(a.id,0)}
    for(const a of G.en){if(a.kind!=='nest'&&!(a.drop>0))for(const w of G.walls)if(Math.abs(a.z-w.z)<.9&&!w.parts.some(p=>!p.alive&&a.x>p.x0&&a.x<p.x1))if(!a.nn){a.nn=1;note(name+' enemy in wall '+a.kind+w.id,{...where(),ex:a.x,ez:a.z})}}
    if(G.cut&&(M.br))note(name+' br during cut',where()); if(G.en.length>31)note(name+' en>31',G.en.length)}
   px=M.x;pz=M.z; if(G.zone<5)z[G.zone]+=dt;}}catch(e){note(name+' EXC '+(e.stack||e).toString().slice(0,300),i)}
  if(G.gun.st==='done'){w++;tt.push(t|0)}maxZ=Math.max(maxZ,G.zone);D+=G.deaths;shat+=ev.shatter||0}
 console.log(name.padEnd(9),`clear ${w}/${N} maxZone ${maxZ} deaths ${(D/N).toFixed(1)} shat ${(shat/N).toFixed(1)} zones ${z.map(v=>(v/N)|0)} t ${tt.sort((a,b)=>a-b)[0]}..${tt.at(-1)}`)}
for(const k in rep)console.log(k,rep[k].n,JSON.stringify(rep[k].ex));
