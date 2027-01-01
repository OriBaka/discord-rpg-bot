const {test,before}=require('node:test');const assert=require('node:assert/strict');const h=require('./harness');
let root,events,commands;const DAY=86400000;
before(()=>{h.quiet();root=require('../src/db/database');events=require('../src/game/seasonal_events');commands=h.loadCommands();h.loud();});
function fixture(){const Database=require('better-sqlite3'),db=new Database(':memory:');db.exec('CREATE TABLE players(user_id TEXT PRIMARY KEY); INSERT INTO players VALUES (\'A\'),(\'B\');');
 for(const r of root.prepare("SELECT sql FROM sqlite_master WHERE name LIKE 'seasonal_%' AND sql IS NOT NULL ORDER BY CASE type WHEN 'table' THEN 0 ELSE 1 END").all())db.exec(r.sql);
 let now=100000000;const s=events.createService(db,()=>now),start=now+2*DAY,end=start+14*DAY,close=end+2*DAY;
 return {db,s,start,end,close,time:n=>now=n,schedule:()=>s.schedule('lunar_2027',[100000001,start,end,close]),done:(u='A',tag='x')=>{for(const k of ['hunt','fishing'])for(let i=0;i<3;i++)s.record(u,tag+k+i,k);}};}
function finish(s,u='A'){let state=s.act(u,'ritual');for(let i=0;i<4;i++){const j=state.journey;state=s.choose(u,state.id,j.token,j.step,0);}return state;}
function earn(f,days=3){for(let i=0;i<days;i++){f.time(f.start+i*DAY);f.done('A','d'+i);f.s.act('A','daily');if(i<3)finish(f.s);}}
test('production migration seeds no live season and default command does not reveal hidden content',async()=>{
 assert.equal(root.prepare('SELECT COUNT(*) n FROM seasonal_runs').get().n,0);const m=h.fakeMessage('NO_EVENT');await commands.get('event').execute(m,['shop']);assert.match(m._text(),/chưa có sự kiện/);assert.doesNotMatch(m._text(),/fox|Nguyệt Đăng/);
});
test('immutable unique schedule has notice, overlap/duration checks and real phase boundaries',()=>{
 const f=fixture();assert.throws(()=>f.s.schedule('bad',[1,2,3,4]));assert.throws(()=>f.s.schedule('lunar_2027',[100000001,100000002,f.end,f.close]));f.schedule();assert.equal(f.s.status('A'),null);
 f.time(100000001);assert.equal(f.s.status('A').phase,'announced');assert.throws(()=>f.s.act('A','daily'));
 f.time(f.start);assert.equal(f.s.status('A').phase,'active');f.s.pause('lunar_2027',true);assert.equal(f.s.status('A').phase,'paused');assert.throws(()=>f.s.act('A','daily'));f.s.pause('lunar_2027',false);
 f.time(f.end);assert.equal(f.s.status('A').phase,'exchange');assert.throws(()=>f.s.act('A','daily'));f.time(f.close);assert.equal(f.s.status('A'),null);assert.throws(()=>f.schedule());assert.throws(()=>f.s.pause('lunar_2027',false));
 assert.throws(()=>f.db.exec('DELETE FROM seasonal_runs'),/reopened/);assert.throws(()=>f.db.exec('UPDATE seasonal_runs SET starts=1'),/immutable/);f.db.close();
});
test('successful action dedup, choice of daily goals, capped progress and VN day rollover',()=>{
 const f=fixture();f.schedule();f.time(f.start);f.s.record('A','same','hunt');f.s.record('A','same','hunt');assert.equal(f.s.status('A').progress[0].amount,1);assert.throws(()=>f.s.act('A','daily'),/2 mục tiêu/);
 f.done();assert.equal(f.s.status('A').progress.find(p=>p.kind==='hunt').amount,3);assert.equal(f.s.act('A','daily').coins,20);assert.throws(()=>f.s.act('A','daily'),/Đã nhận/);assert.equal(finish(f.s).coins,40);assert.throws(()=>f.s.act('A','ritual'),/đã thắp/);
 f.time(f.start+DAY);assert.equal(f.s.status('A').daily,false);assert.equal(f.s.status('A').progress.length,0);assert.equal(f.s.status('A').coins,40);f.db.close();
});
test('challenge and one-time shop redemption remain atomic, closed shop never redeems; rewards persist',()=>{
 const f=fixture();f.schedule();f.time(f.start);assert.throws(()=>f.s.act('A','buy','fox'),/3 đèn/);earn(f,10);assert.equal(f.s.status('A').coins,260);
 for(const id of Object.keys(events.CONTENT.lunar_2027.rewards))f.s.act('A','buy',id);assert.equal(f.s.status('A').coins,0);assert.equal(f.s.collection('A').length,5);assert.throws(()=>f.s.act('A','buy','title'),/Đã nhận/);
 f.s.equip('A','lunar_2027','fox');f.time(f.close);assert.throws(()=>f.s.act('A','buy','lantern'));assert.equal(f.s.appearance('A')[0].name,'Đăng Hồ · 2027');
 f.db.exec("DELETE FROM players WHERE user_id='A'");assert.equal(f.s.collection('A').length,5);assert.throws(()=>f.db.exec('DELETE FROM seasonal_claims'),/permanent/);assert.throws(()=>f.s.equip('B','lunar_2027','fox'));f.db.close();
});
test('exchange-only window allows existing coins, no new quests/rituals; paused earning blocked',()=>{
 const f=fixture();f.schedule();earn(f,1);f.s.pause('lunar_2027',true);f.s.record('A','paused','crafting');assert.equal(f.s.status('A').progress.some(r=>r.kind==='crafting'),false);f.s.pause('lunar_2027',false);f.time(f.end);
 assert.equal(f.s.act('A','buy','title').coins,0);assert.throws(()=>f.s.act('A','ritual'));f.s.record('A','late','hunt');assert.equal(f.s.status('A').coins,0);f.db.close();
});
test('redemption failure rolls back currency and claim so safe retry works',()=>{
 const f=fixture();f.schedule();earn(f,1);f.db.exec("CREATE TRIGGER fail_test BEFORE INSERT ON seasonal_claims BEGIN SELECT RAISE(ABORT,'storage error'); END");assert.throws(()=>f.s.act('A','buy','title'),/storage error/);assert.equal(f.s.status('A').coins,40);assert.equal(f.s.collection('A').length,0);f.db.exec('DROP TRIGGER fail_test');f.s.act('A','buy','title');assert.equal(f.s.status('A').coins,0);f.db.close();
});
test('admin commands require bot admin, not Discord server permission; slash routes shared handler',async()=>{
 const m=h.fakeMessage('GUILD_ADMIN');await commands.get('event').execute(m,['admin','preview','lunar_2027']);assert.match(m._text(),/Chỉ admin bot/);
 const before=process.env.ADMIN_IDS;process.env.ADMIN_IDS='EVENT_OWNER';try{const a=h.fakeMessage('EVENT_OWNER');await commands.get('event').execute(a,['admin','preview','lunar_2027']);assert.match(a._text(),/Đăng Hồ/);}finally{if(before===undefined)delete process.env.ADMIN_IDS;else process.env.ADMIN_IDS=before;}
 const d=require('../src/slash/definitions').definitions.find(d=>d.data.name==='event');assert.deepEqual(d.handler.extractArgs({options:{getString:()=> 'shop'}}),['shop']);
});
test('paused event still closes on schedule instead of staying publicly visible forever',()=>{
 const f=fixture();f.schedule();f.time(f.start);f.s.pause('lunar_2027',true);f.time(f.close);assert.equal(f.s.status('A'),null);f.db.close();
});
test('real gameplay hooks, concurrent claim, persistent limited cosmetics and hidden end state',async()=>{
 // Synthetic live run in this file's temporary test database only; production migration seeds none.
 const now=Date.now();root.prepare('INSERT INTO seasonal_runs(id,announces,starts,ends,closes) VALUES(?,?,?,?,?)').run('lunar_2027',now-2*DAY,now-DAY,now+13*DAY,now+15*DAY);
 const player=require('../src/game/player'),u='LUNAR_LIVE';player.createPlayer(u,u);player.updatePlayer(u,{atk:99999,def:99999,hp:99999,max_hp:99999});
 const svc=events.getService(),old=Math.random;Math.random=()=>0;
 try{
  for(const [cmd,kind] of [['hunt','hunt'],['gather','foraging']]){
   for(let i=0;i<3;i++){
    if(cmd==='hunt')player.updatePlayer(u,{last_hunt:0});else require('../src/game/jobs').updateJob(u,'foraging',{last_action:0});
    const m=h.fakeMessage(u);m.id=`LUNAR_${cmd}_${i}`;await commands.get(cmd).execute(m,cmd==='hunt'?['slime']:[]);
   }
   assert.equal(svc.status(u).progress.find(p=>p.kind===kind)?.amount,3);
   const m=h.fakeMessage(u);m.id='BLOCKED_'+cmd;await commands.get(cmd).execute(m,cmd==='hunt'?['slime']:[]);assert.equal(svc.status(u).progress.find(p=>p.kind===kind)?.amount,3);
  }
 }finally{Math.random=old;}
 const {execFile}=require('node:child_process');const script=`const db=require('./src/db/database');const s=require('./src/game/seasonal_events').getService();try{s.act('LUNAR_LIVE','daily');}catch(e){if(!/Đã nhận/.test(e.message))throw e;}db.close();`;
 const child=()=>new Promise((resolve,reject)=>execFile(process.execPath,['-e',script],{cwd:h.ROOT,env:process.env},e=>e?reject(e):resolve()));await Promise.all([child(),child()]);assert.equal(svc.status(u).coins,20);
 assert.equal(finish(svc,u).coins,40);svc.act(u,'buy','title');assert.equal(svc.status(u).coins,0);svc.equip(u,'lunar_2027','title');
 // Cosmetic fixtures to test all rendering types without adding acquisition bypasses.
 for(const id of ['fox','frame','weapon','lantern'])root.prepare('INSERT INTO seasonal_claims VALUES(?,?,?,?)').run('lunar_2027',u,id,now);
 for(const id of ['fox','frame','weapon','lantern'])svc.equip(u,'lunar_2027',id);
 const before=player.getPlayer(u),gear=require('../src/game/slots').getEquipped(u);const m=h.fakeMessage(u);let payload;m.reply=async p=>{payload=p;};await commands.get('me').execute(m,[]);
 assert.match(payload.embeds[0].data.title,/🏮/);assert.equal(payload.files[0].name,'lunar-2027-fox.png');assert.ok(payload.embeds[0].data.fields.some(f=>f.name==='🏮 Danh hiệu sự kiện'));assert.deepEqual(player.getPlayer(u),before);assert.deepEqual(require('../src/game/slots').getEquipped(u),gear);
 const reset=h.fakeMessage('LUNAR_ADMIN',{mention:{id:u,username:u}});await commands.get('admin').execute(reset,['reset',u]);assert.equal(svc.collection(u).length,5);assert.equal(svc.appearance(u).length,5);
});
test('equipped weapon skin changes only gallery/profile thumbnail for matching class and weapon',()=>{
 const svc=events.getService(),u='LUNAR_SKIN',player=require('../src/game/player'),slots=require('../src/game/slots');player.createPlayer(u,u);player.updatePlayer(u,{primary_class:'melee'});slots.setEquipped(u,'weapon','wood_sword');
 root.prepare('INSERT INTO seasonal_claims VALUES(?,?,?,?)').run('lunar_2027',u,'weapon',Date.now());svc.equip(u,'lunar_2027','weapon');
 const before=player.getPlayer(u),gear=slots.getEquipped(u),gallery=require('../src/game/gear_preview');const view=gallery.render(u);
 assert.equal(view.embeds[0].data.thumbnail.url,'attachment://lunar-2027-sword.png');assert.equal(view.files.length,1);assert.equal(view.files[0].name,'lunar-2027-sword.png');
 assert.deepEqual(player.getPlayer(u),before);assert.deepEqual(slots.getEquipped(u),gear);
 svc.equip(u,'off');assert.equal(gallery.render(u).embeds[0].data.thumbnail.url,'attachment://item-wood_sword.png');
 svc.equip(u,'lunar_2027','weapon');player.updatePlayer(u,{primary_class:'magic'});assert.equal(gallery.render(u).embeds[0].data.thumbnail.url,'attachment://item-wood_sword.png');
});
function interaction(owner,run,action,user=owner){const out=[];return {customId:`season:${owner}:${run}:${action}`,user:{id:user},out,deferReply:async p=>out.push({deferred:p}),reply:async p=>out.push(p),editReply:async p=>out.push(p)};}
test('event UI navigation respects phases, preview does not debit, confirmation is atomic and owner bound',async()=>{
 const f=fixture();f.schedule();earn(f,1);const ui=require('../src/game/seasonal_ui'),original=events.getService;events.getService=()=>f.s;
 try{
  const m=h.fakeMessage('A');let payload;m.reply=async p=>payload=p;await commands.get('event').execute(m,['shop']);
  const buttons=payload.components.flatMap(r=>r.toJSON().components);assert.ok(buttons.some(b=>b.custom_id.endsWith(':preview_fox')));assert.ok(buttons.some(b=>b.custom_id.endsWith(':daily')));
  const wrong=interaction('A','lunar_2027','confirm_title','B');await require('../src/buttons').handle(wrong);assert.equal(wrong.out[0].ephemeral,true);assert.equal(f.s.status('A').coins,40);
  const preview=interaction('A','lunar_2027','preview_title');await ui.handle(preview);assert.match(preview.out[1].embeds[0].data.description,/chưa trừ xu/);assert.equal(f.s.status('A').coins,40);
  const confirm=interaction('A','lunar_2027','confirm_title');await ui.handle(confirm);assert.equal(f.s.status('A').coins,0);assert.equal(f.s.collection('A').length,1);
  await ui.handle(interaction('A','lunar_2027','confirm_title'));assert.equal(f.s.collection('A').length,1);
  const image=ui.preview('A',f.s.status('A'),'fox');assert.equal(image.files.length,1);assert.ok(require('node:fs').existsSync(image.files[0].attachment));
  f.time(f.end);assert.ok(!ui.navigation('A',f.s.status('A')).flatMap(r=>r.toJSON().components).some(b=>b.custom_id.endsWith(':daily')));
  const late=interaction('A','lunar_2027','daily');await ui.handle(late);assert.match(late.out[1].content,/ngừng hoạt động/);
  f.time(f.close);const expired=interaction('A','lunar_2027','confirm_lantern');await ui.handle(expired);assert.match(expired.out[1].content,/hết hạn/);
  const collection=interaction('A','lunar_2027','collection');await ui.handle(collection);assert.match(collection.out[1].content,/Người Thắp/);
 }finally{events.getService=original;f.db.close();}
});
test('old season buttons cannot mutate the current season and paused previews reject',async()=>{
 const f=fixture();f.schedule();earn(f,1);const original=events.getService;events.getService=()=>f.s;
 try{const ui=require('../src/game/seasonal_ui'),old=interaction('A','old_season','daily');await ui.handle(old);assert.match(old.out[1].content,/hết hạn/);f.s.pause('lunar_2027',true);const paused=interaction('A','lunar_2027','preview_title');await ui.handle(paused);assert.match(paused.out[1].content,/không còn mở/);assert.equal(f.s.status('A').coins,40);}finally{events.getService=original;f.db.close();}
});
function noticeClient(sent,{fail=false,foreign=false}={}){return {channels:{fetch:async()=>({guildId:foreign?'other':'G',isTextBased:()=>true,send:async p=>{if(fail)throw Error('test send denied');sent.push(p);}})}};}
test('seasonal notices send each current phase once, survive service restart, never ping or replay obsolete phases',async()=>{
 const f=fixture();f.schedule();f.db.prepare('INSERT INTO seasonal_channels VALUES(?,?)').run('G','C');const notices=require('../src/game/seasonal_notifications'),sent=[];
 let clock=100000000;let notifier=notices.createNotifier(f.db,()=>clock);
 await notifier.tick(noticeClient(sent));assert.equal(sent.length,0);
 clock=100000001;await notifier.tick(noticeClient(sent));assert.equal(sent.length,1);assert.match(sent[0].content,/Sắp diễn ra/);assert.deepEqual(sent[0].allowedMentions,{parse:[]});assert.equal(sent[0].enforceNonce,true);
 notifier=notices.createNotifier(f.db,()=>clock);await notifier.tick(noticeClient(sent));assert.equal(sent.length,1);
 clock=f.start;await Promise.all([notifier.tick(noticeClient(sent)),notifier.tick(noticeClient(sent))]);assert.equal(sent.length,2);
 clock=f.end;await notifier.tick(noticeClient(sent));assert.equal(sent.length,3);assert.match(sent[2].content,/chỉ còn đổi quà/);
 clock=f.close;await notifier.tick(noticeClient(sent));await notifier.tick(noticeClient(sent));assert.equal(sent.length,4);assert.match(sent[3].content,/Đã kết thúc/);
 assert.equal(new Set(sent.map(p=>p.nonce)).size,4);f.db.close();
});
test('notification failures retry, foreign channels skipped, pause silent and downtime coalesces to current phase',async()=>{
 const f=fixture();f.schedule();f.db.prepare('INSERT INTO seasonal_channels VALUES(?,?)').run('G','C');const sent=[],n=require('../src/game/seasonal_notifications').createNotifier(f.db,()=>clock);let clock=f.start;
 await n.tick(noticeClient(sent,{foreign:true}));assert.equal(f.db.prepare('SELECT COUNT(*) n FROM seasonal_notices').get().n,0);
 const error=console.error;console.error=()=>{};try{await n.tick(noticeClient(sent,{fail:true}));}finally{console.error=error;}
 assert.equal(f.db.prepare('SELECT COUNT(*) n FROM seasonal_notices').get().n,0);
 f.time(f.start);f.s.pause('lunar_2027',true);await n.tick(noticeClient(sent));assert.equal(sent.length,0);f.s.pause('lunar_2027',false);
 clock=f.end;await n.tick(noticeClient(sent));assert.equal(sent.length,1);assert.match(sent[0].content,/chỉ còn đổi quà/);assert.doesNotMatch(sent[0].content,/Sắp diễn ra/);
 f.db.prepare('DELETE FROM seasonal_channels').run();clock=f.close;await n.tick(noticeClient(sent));assert.equal(sent.length,1);f.db.close();
});
test('admin channel configuration checks bot admin, guild, channel and permissions without activating event',async()=>{
 const before=process.env.ADMIN_IDS;process.env.ADMIN_IDS='NOTICE_ADMIN';
 try{
  const m=h.fakeMessage('NOTICE_ADMIN');m.client.channels={fetch:async()=>({guildId:'GUILD1',isTextBased:()=>true,send:async()=>{},permissionsFor:()=>({has:()=>true})})};m.guild.members={me:{}};
  const runs=root.prepare('SELECT COUNT(*) n FROM seasonal_runs').get().n;
  await commands.get('event').execute(m,['admin','channel','123']);assert.equal(root.prepare('SELECT channel_id FROM seasonal_channels WHERE guild_id=?').get('GUILD1').channel_id,'123');
  await commands.get('event').execute(m,['admin','channel','off']);assert.equal(root.prepare('SELECT * FROM seasonal_channels WHERE guild_id=?').get('GUILD1'),undefined);
  m.client.channels.fetch=async()=>({guildId:'other',isTextBased:()=>true,send:async()=>{}});await commands.get('event').execute(m,['admin','channel','123']);assert.equal(root.prepare('SELECT COUNT(*) n FROM seasonal_channels').get().n,0);
  assert.equal(root.prepare('SELECT COUNT(*) n FROM seasonal_runs').get().n,runs);
 }finally{if(before===undefined)delete process.env.ADMIN_IDS;else process.env.ADMIN_IDS=before;}
});

test('notification revalidates phase after channel fetch and drains a single shared in-flight send',async()=>{
 const f=fixture();f.schedule();f.db.prepare('INSERT INTO seasonal_channels VALUES(?,?)').run('G','C');let clock=f.start;const sent=[];
 const n=require('../src/game/seasonal_notifications').createNotifier(f.db,()=>clock);
 let release;const wait=new Promise(resolve=>release=resolve);
 const client={channels:{fetch:async()=>{await wait;return {guildId:'G',isTextBased:()=>true,send:async p=>sent.push(p)};}}};
 const first=n.tick(client),second=n.tick(client);assert.equal(first,second);clock=f.end;release();await first;assert.equal(sent.length,0);
 await n.tick(noticeClient(sent));assert.equal(sent.length,1);assert.match(sent[0].content,/chỉ còn đổi quà/);f.db.close();
});
