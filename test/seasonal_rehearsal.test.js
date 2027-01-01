const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const h=require('./harness');
let root,commands,demo;
before(()=>{h.quiet();root=require('../src/db/database');commands=h.loadCommands();demo=require('../src/game/seasonal_rehearsal');h.loud();});
after(()=>demo.stop());
const text=p=>[p.content,...(p.embeds||[]).map(e=>JSON.stringify(e.data))].join('\n');
function fixture(){let now=Date.UTC(2027,0,1);const allowed=new Set(['A','B']);const manager=demo.createManager({clock:()=>now,authorize:u=>allowed.has(u)});return {manager,allowed,time:n=>now=n,now:()=>now};}
function buttons(payload){return payload.components.flatMap(r=>r.toJSON().components);}
function finish(m,s){let payload=m.act('A',s.id,'ritual');assert.doesNotMatch(JSON.stringify(payload.embeds[0].data),/event choose/);for(let i=0;i<4;i++){const action=buttons(payload).find(b=>b.custom_id.split(':').at(-1).startsWith('journey_')).custom_id.split(':').at(-1);payload=m.act('A',s.id,action);}return payload;}
test('rehearsal exercises real seasonal rules, all rewards and cosmetic rendering without touching production',()=>{
 const f=fixture(),before=root.serialize(),m=f.manager,s=m.create('A');
 try{
  assert.equal(s.service.phase(s.run),'announced');
  assert.match(text(m.act('A',s.id,'daily')),/chưa mở/);
  m.act('A',s.id,'active');
  assert.match(text(m.act('A',s.id,'daily')),/2 mục tiêu/);
  assert.match(text(m.act('A',s.id,'ritual')),/nhiệm vụ ngày trước/);
  assert.match(text(m.act('A',s.id,'confirm_fox')),/3 đèn/);
  for(let day=0;day<10;day++){
   if(day)m.act('A',s.id,'nextday');
   m.act('A',s.id,'complete');m.act('A',s.id,'complete');
   assert.equal(s.service.status('A').progress.find(p=>p.kind==='hunt').amount,3);
   m.act('A',s.id,'daily');
   if(day<3)finish(m,s);
  }
  assert.equal(s.service.status('A').coins,260);
  assert.equal(s.service.status('A').rituals,3);
  const preview=m.act('A',s.id,'preview_fox');assert.match(text(preview),/DIỄN TẬP/);assert.equal(preview.files.length,1);assert.equal(s.service.status('A').coins,260);
  assert.ok(buttons(preview).some(b=>b.custom_id.endsWith(':confirm_fox')));
  for(const reward of ['lantern','title','frame','fox','weapon']){
   m.act('A',s.id,'confirm_'+reward);m.act('A',s.id,'equip_'+reward);
  }
  assert.equal(s.service.status('A').coins,0);assert.equal(s.service.collection('A').length,5);assert.equal(s.service.appearance('A').length,5);
  assert.match(text(m.act('A',s.id,'confirm_fox')),/Đã nhận quà/);
  for(const kind of ['sword','wand','bow']){
   const p=m.act('A',s.id,'profile');assert.equal(p.embeds[0].data.thumbnail.url,`attachment://lunar-2027-${kind}.png`);assert.ok(p.files.some(file=>file.name==='lunar-2027-fox.png'));
   assert.match(p.embeds[0].data.title,/🏮/);for(const file of p.files)assert.ok(require('node:fs').existsSync(file.attachment));m.act('A',s.id,'class');
  }
  const off=m.act('A',s.id,'off');assert.equal(off.files.length,0);assert.equal(s.service.appearance('A').length,0);
  assert.deepEqual(root.serialize(),before);
 }finally{m.close();}
});
test('rehearsal pause/exchange/close checks apply even to stale buttons; collection survives simulated close only in RAM',()=>{
 const {manager:m}=fixture(),s=m.create('A');
 try{
  m.act('A',s.id,'active');m.act('A',s.id,'complete');m.act('A',s.id,'daily');finish(m,s);
  m.act('A',s.id,'pause');assert.match(text(m.act('A',s.id,'confirm_title')),/tạm dừng/);assert.equal(s.service.status('A').coins,40);
  m.act('A',s.id,'resume');m.act('A',s.id,'exchange');assert.match(text(m.act('A',s.id,'daily')),/ngừng hoạt động/);
  m.act('A',s.id,'confirm_title');assert.equal(s.service.collection('A').length,1);
  m.act('A',s.id,'closed');assert.match(text(m.act('A',s.id,'confirm_lantern')),/đã đóng/);assert.match(text(m.act('A',s.id,'active')),/không mở lại/);
  assert.match(text(m.act('A',s.id,'collection')),/Người Thắp/);assert.equal(s.service.status('A'),null);
  m.act('A',s.id,'equip_title');assert.ok(s.service.appearance('A').some(r=>r.reward==='title'));
  assert.match(text(m.act('A',s.id,'stop')),/hủy phiên/);assert.equal(s.db.open,false);assert.throws(()=>m.act('A',s.id,'info'),/hết hạn/);
 }finally{m.close();}
});
test('sessions are owner/admin bound, one per owner, fixed TTL, bounded, disposable across restart',()=>{
 const f=fixture(),m=f.manager;assert.throws(()=>m.create('GUILD_ADMIN'),/ADMIN_IDS/);
 const a=m.create('A'),b=m.create('B');assert.throws(()=>m.act('B',a.id,'info'),/admin khác/);
 f.allowed.delete('A');assert.throws(()=>m.act('A',a.id,'info'),/ADMIN_IDS/);f.allowed.add('A');
 const replacement=m.create('A');assert.equal(a.db.open,false);assert.throws(()=>m.act('A',a.id,'info'),/hết hạn/);
 f.time(replacement.expires-1);m.act('A',replacement.id,'info');f.time(replacement.expires);assert.throws(()=>m.act('A',replacement.id,'info'),/hết hạn/);assert.equal(replacement.db.open,false);assert.equal(b.db.open,false);
 const next=m.create('A');m.close();assert.equal(next.db.open,false);
 const restarted=demo.createManager({authorize:()=>true});assert.throws(()=>restarted.act('A',next.id,'info'),/hết hạn/);restarted.close();
 const limited=demo.createManager({authorize:()=>true});try{for(let i=0;i<20;i++)limited.create(String(i));assert.throws(()=>limited.create('overflow'),/quá nhiều/);}finally{limited.close();}
});
test('rehearsal UI stays within Discord limits and never emits production event custom IDs',()=>{
 const {manager:m}=fixture(),s=m.create('A');
 try{
  m.act('A',s.id,'active');
  for(const view of ['info','profile','shop','collection','preview_weapon']){
   const p=m.act('A',s.id,view);assert.ok(p.components.length<=5);assert.ok((p.content||'').length<=2000);
   const all=buttons(p);assert.equal(new Set(all.map(b=>b.custom_id)).size,all.length);
   for(const row of p.components)assert.ok(row.toJSON().components.length<=5);
   for(const button of all){assert.ok(button.custom_id.startsWith(`seasonDemo:A:${s.id}:`));assert.ok(button.custom_id.length<=100);assert.ok(button.label.length<=80);}
  }
 }finally{m.close();}
});
test('real command and button dispatcher restrict rehearsal, respond privately and leave production untouched',async()=>{
 const old=process.env.ADMIN_IDS;process.env.ADMIN_IDS='DEMO_ADMIN';
 try{
  const before=root.serialize(),denied=h.fakeMessage('SERVER_ADMIN');await commands.get('event').execute(denied,['admin','demo']);assert.match(denied._text(),/Chỉ admin bot/);
  const admin=h.fakeMessage('DEMO_ADMIN');let payload;admin.reply=async p=>payload=p;await commands.get('event').execute(admin,['admin','demo']);assert.match(text(payload),/DIỄN TẬP/);
  const id=buttons(payload).find(b=>b.custom_id.endsWith(':active')).custom_id,out=[];
  const i={customId:id,user:{id:'DEMO_ADMIN'},deferReply:async p=>out.push(p),editReply:async p=>out.push(p),reply:async p=>out.push(p)};
  await require('../src/buttons').handle(i);assert.equal(out[0].ephemeral,true);assert.match(text(out[1]),/active/);
  out.length=0;i.user.id='OTHER_ADMIN';process.env.ADMIN_IDS='DEMO_ADMIN,OTHER_ADMIN';await require('../src/buttons').handle(i);assert.match(out[0].content,/đã tạo phiên/);
  out.length=0;i.user.id='DEMO_ADMIN';process.env.ADMIN_IDS='OTHER_ADMIN';await require('../src/buttons').handle(i);assert.match(out[0].content,/Chỉ admin/);
  assert.deepEqual(root.serialize(),before);
 }finally{demo.stop();if(old===undefined)delete process.env.ADMIN_IDS;else process.env.ADMIN_IDS=old;}
});
