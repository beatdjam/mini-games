import {open,W} from './lib.mjs';const headful=process.argv[2]==='headful';
{const {br,p}=await open({headful});await p.click('#go');await W(p,500);await p.say('after go');await p.evaluate(()=>__sb.skipIntro());await W(p,400);await p.say('play');
 await p.mouse.move(700,400);await p.mouse.move(760,400);await W(p,100);await p.say('mouse moved');
 await p.mouse.down({button:'right'});await W(p,400);await p.say('right held');
 await p.keyboard.press('Escape');await W(p,200);await p.say('Esc w/ right held');
 await p.keyboard.press('Escape');await W(p,300);await p.say('Esc again (resume by key)');await p.mouse.up({button:'right'});
 if((await p.st()).mode==='pause'){await p.click('#resume');}await W(p,300);await p.say('resumed');
 // immediate resume
 await p.evaluate(()=>{window.errs=[];document.addEventListener('pointerlockerror',()=>errs.push('lockerror'))});
 await p.keyboard.press('Escape');await W(p,150);await p.click('#resume');await W(p,300);await p.say('Esc then resume 150ms');console.log(await p.evaluate(()=>errs));
 const y0=(await p.st()).yaw;await p.mouse.move(300,300);await p.mouse.move(400,300);await W(p,100);console.log('yaw changes',y0!==(await p.st()).yaw);
 await p.evaluate(()=>document.exitPointerLock());await W(p,200);await p.say('lock lost');if((await p.st()).mode==='pause')await p.click('#resume');await W(p,1500);await p.say('resume');console.log(p.logs);await br.close();}
{const {br,p}=await open({headful});await p.click('#go');await W(p,300);await p.evaluate(()=>__sb.skipIntro());await W(p,2500);await p.say('before Space');await p.keyboard.press('Space');await W(p,300);await p.say('Space in play');await p.keyboard.press('Enter');await W(p,300);await p.say('ENTER in play');
 await p.evaluate(()=>__sb.skipIntro());await W(p,1500);await p.keyboard.press('KeyP');await W(p,200);await p.say('P pause');await p.keyboard.press('Enter');await W(p,300);await p.say('Enter while paused');await p.screenshot({path:new URL('../shots/enter-paused.png',import.meta.url).pathname});await br.close();}
{// lock refused
 const {br,p}=await open({headful,init:()=>{Element.prototype.requestPointerLock=()=>Promise.reject(new Error('denied'))}});await p.click('#go');await p.evaluate(()=>__sb.skipIntro());await W(p,800);await p.say('lock denied');await p.mouse.move(300,300);await p.mouse.move(600,300);await W(p,100);await p.say(' mouse move, denied');await p.screenshot({path:new URL('../shots/denied.png',import.meta.url).pathname});await br.close();}
{// death states
 const {br,p}=await open({headful});await p.click('#go');await p.evaluate(()=>__sb.skipIntro());await W(p,600);await p.keyboard.down('KeyW');await p.mouse.down({button:'right'});await W(p,300);await p.evaluate(()=>{__sb.G.M.hp=.01;__sb.G.phase='play';__sb.G.bul.push({x:__sb.G.M.x,y:2,z:__sb.G.M.z,vx:0,vy:0,vz:0,own:2,dmg:50,pw:0,l:1})});await W(p,300);await p.say('dead');
 await W(p,1700);await p.say('lost shown');const t0=(await p.st()).t;await W(p,3000);console.log('G.t grew on lost screen by',(await p.st()).t-t0);await p.keyboard.press('Escape');await W(p,100);await p.say('Esc on lost');await p.click('#retry');await W(p,400);await p.say('retry; W still held, right still held physically');await p.mouse.up({button:'right'});await p.keyboard.up('KeyW');
 // blur
 await p.evaluate(()=>window.dispatchEvent(new Event('blur')));await W(p,150);await p.say('blur');console.log(p.logs);await br.close();}
