import { newGame, step, won, retry, alive } from '../src/rules.js';
import { bot } from './bot.js';
const src={}, md={}; for (let i=0;i<30;i++){ let G; G=newGame((k,d)=>{ if(k==='hurt'){ const key='z'+G.zone+(G.M.guard>0.5?' guard':' open')+' d'+d.d.toFixed(0); src[key]=(src[key]||0)+d.d; } if(k==='manDown'){ const key='z'+G.zone+' '+d.st+(G.M.guard>0.5?' guard':' open'); md[key]=(md[key]||0)+1; } }); const st={right:i%2}; for(let t=0;t<400&&G.gun.st!=='done'&&G.deaths<6;t+=1/60){ step(G,bot(G,st,0.8),1/60); if(G.phase==='won')won(G,1/60); if(G.phase==='lost')retry(G);} }
console.log(Object.entries(src).sort((a,b)=>b[1]-a[1]).slice(0,14).map(([k,v])=>k+': '+(v/30).toFixed(0)).join('\n')); console.log(md);
