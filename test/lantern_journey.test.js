const {test}=require('node:test');
const assert=require('node:assert/strict');
const Database=require('better-sqlite3');
const events=require('../src/game/seasonal_events');
const story=require('../src/game/lantern_journey');
const h=require('./harness');
const DAY=86400000,RUN='lunar_2027';
function fixture(file=':memory:'){
 const db=new Database(file);db.pragma('journal_mode=WAL');events.migrate(db);db.exec("CREATE TABLE players(user_id TEXT PRIMARY KEY); INSERT INTO players VALUES('A'),('B')");
 let now=Date.UTC(2027,0,1),start=now+2*DAY,end=start+14*DAY,close=end+2*DAY;
 const clock=()=>now,s=events.createService(db,clock);s.schedule(RUN,[now+1,start,end,close]);now=start;
 function daily(user='A',tag=String(now)){for(const kind of ['hunt','fishing'])for(let i=0;i<3;i++)s.record(user,`${user}:${tag}:${kind}:${i}`,kind);s.act(user,'daily');}
 return {db,s,start,end,close,clock,time:n=>now=n,daily};
}
function choose(s,u='A',value=0){const state=s.status(u),j=state.journey;return s.choose(u,RUN,j.token,j.step,value);}
function complete(s,u='A',path=[0,0,0,0]){s.act(u,'ritual');for(const value of path)choose(s,u,value);return s.status(u);}
test('all 16 choice paths award equally only on fourth choice, with three endings and no other rewards',()=>{
 const endings=new Set(),nights=new Set();
 for(let mask=0;mask<16;mask++){
  const f=fixture();try{
   f.daily();let state=f.s.act('A','ritual');assert.equal(state.coins,20);assert.equal(state.rituals,0);
   const token=state.journey.token;assert.equal(f.s.act('A','ritual').journey.token,token);
   for(let step=0;step<4;step++){
    const scene=story.view(state.journey);assert.equal(scene.options.length,2);assert.ok(scene.text.length>60);
    state=f.s.choose('A',RUN,token,step,(mask>>step)&1);assert.equal(state.coins,step===3?40:20);
   }
   endings.add(story.view(state.journey).title);assert.equal(state.rituals,1);assert.equal(state.journey.step,4);assert.deepEqual(f.s.collection('A'),[]);
   assert.throws(()=>f.s.act('A','ritual'),/đã thắp/);assert.equal(f.s.status('A').coins,40);
   assert.deepEqual(f.db.prepare('PRAGMA table_info(players)').all().map(r=>r.name),['user_id']);
   for(let i=0;i<3;i++)nights.add(story.view({...state.journey,step:0,path:'[]',day:i}).night);
  }finally{f.db.close();}
 }
 assert.equal(endings.size,3);assert.equal(nights.size,3);
 assert.notEqual(story.view({day:1,step:1,path:'[0]'}).text,story.view({day:1,step:1,path:'[1]'}).text);
});
test('foreign/invalid/out-of-order/duplicate choices never advance and cannot skip daily or replay payout',()=>{
 const f=fixture();try{
  assert.throws(()=>f.s.act('A','ritual'),/nhiệm vụ ngày trước/);f.daily();f.daily('B');f.s.act('A','ritual');f.s.act('B','ritual');
  const j=f.s.status('A').journey;
  for(const args of [['B',RUN,j.token,0,0],['A','old',j.token,0,0],['A',RUN,'fake',0,0],['A',RUN,j.token,1,0],['A',RUN,j.token,0,2],['A',RUN,j.token,0,-1],['A',RUN,j.token,'0',0],['A',RUN,j.token,0,NaN]])assert.throws(()=>f.s.choose(...args));
  assert.equal(f.s.status('A').journey.step,0);assert.equal(f.s.status('B').journey.step,0);
  choose(f.s);assert.throws(()=>f.s.choose('A',RUN,j.token,0,0),/Lựa chọn cũ/);assert.equal(f.s.status('A').journey.step,1);
  f.db.prepare("DELETE FROM players WHERE user_id='A'").run();assert.throws(()=>choose(f.s),/nhân vật/);f.db.prepare("INSERT INTO players VALUES('A')").run();
  while(f.s.status('A').journey.step<4)choose(f.s);
  assert.throws(()=>f.s.choose('A',RUN,j.token,3,1),/Đã thắp/);assert.equal(f.s.status('A').coins,40);
 }finally{f.db.close();}
});
test('unfinished path survives service restart but VN day rollover expires old choices; only three nonconsecutive completions',()=>{
 const f=fixture();try{
  f.daily();f.s.act('A','ritual');choose(f.s, 'A',1);
  const before=f.s.status('A').journey,restarted=events.createService(f.db,f.clock);assert.deepEqual(restarted.status('A').journey,before);assert.equal(restarted.act('A','ritual').journey.token,before.token);
  // Exact midnight UTC+7 after the start, not merely +24h.
  const midnight=(Math.floor((f.start+7*3600000)/DAY)+1)*DAY-7*3600000;f.time(midnight);
  assert.equal(f.s.status('A').journey,null);assert.throws(()=>f.s.choose('A',RUN,before.token,1,0));
  f.daily('A','new');f.s.act('A','ritual');assert.notEqual(f.s.status('A').journey.token,before.token);assert.throws(()=>f.s.choose('A',RUN,before.token,1,0),/Lựa chọn cũ/);
  for(let i=0;i<4;i++)choose(f.s);assert.equal(f.s.status('A').rituals,1);
  for(const offset of [3,7]){f.time(f.start+offset*DAY);f.daily('A',String(offset));complete(f.s);}
  assert.equal(f.s.status('A').rituals,3);assert.equal(f.s.status('A').coins,140); // four daily (one unfinished) + three rituals
  f.time(f.start+9*DAY);f.daily('A','fourth');assert.throws(()=>f.s.act('A','ritual'),/hoàn thành/);assert.equal(f.s.status('A').coins,160);
 }finally{f.db.close();}
});
test('pause, exchange, close and final-payout rollback protect in-progress journeys',()=>{
 const f=fixture();try{
  f.daily();f.s.act('A','ritual');for(let i=0;i<3;i++)choose(f.s);
  f.s.pause(RUN,true);assert.throws(()=>choose(f.s),/tạm dừng/);f.s.pause(RUN,false);
  f.db.exec("CREATE TRIGGER fail_credit BEFORE UPDATE OF coins ON seasonal_wallets BEGIN SELECT RAISE(ABORT,'simulated storage failure'); END");
  assert.throws(()=>choose(f.s),/storage failure/);assert.equal(f.s.status('A').journey.step,3);assert.equal(f.s.status('A').rituals,0);assert.equal(f.s.status('A').coins,20);
  f.db.exec('DROP TRIGGER fail_credit');choose(f.s);assert.equal(f.s.status('A').coins,40);
  f.time(f.start+DAY);f.daily('A','d2');f.s.act('A','ritual');for(let i=0;i<3;i++)choose(f.s);
  const j=f.s.status('A').journey;f.time(f.end);assert.throws(()=>f.s.choose('A',RUN,j.token,3,0),/đã dừng/);assert.equal(f.s.status('A').coins,60);
  f.time(f.close);assert.throws(()=>f.s.choose('A',RUN,j.token,3,0));assert.equal(f.db.prepare('SELECT COUNT(*) n FROM seasonal_rituals').get().n,1);
 }finally{f.db.close();}
});
test('journey migration is additive and never backfills, resets or reissues preexisting rituals',()=>{
 const f=fixture();try{
  f.daily();f.db.prepare('INSERT INTO seasonal_rituals VALUES(?,?,?)').run(RUN,'A',f.s.status('A').day);f.db.prepare('UPDATE seasonal_wallets SET coins=40').run();
  f.db.exec('DROP TABLE seasonal_journeys');events.migrate(f.db);events.migrate(f.db);
  assert.equal(f.s.status('A').journey,null);assert.equal(f.s.status('A').rituals,1);assert.equal(f.s.status('A').coins,40);assert.throws(()=>f.s.act('A','ritual'),/đã thắp/);
 }finally{f.db.close();}
});
test('two processes choosing the final step concurrently issue exactly one ritual credit across DB reopen',async()=>{
 const file=require('node:path').join(h.TMP_DIR,'journey.sqlite'),f=fixture(file);
 try{
  f.daily();f.s.act('A','ritual');for(let i=0;i<3;i++)choose(f.s);const j=f.s.status('A').journey;
  const script=`const DB=require('better-sqlite3'),events=require('./src/game/seasonal_events');const db=new DB(process.argv[1]);const s=events.createService(db,()=>Number(process.argv[3]));try{s.choose('A','lunar_2027',process.argv[2],3,0);console.log('credited');}catch(e){if(!/Đã thắp/.test(e.message))throw e;console.log('already');}finally{db.close();}`;
  const {execFile}=require('node:child_process');const child=()=>new Promise((resolve,reject)=>execFile(process.execPath,['-e',script,file,j.token,String(f.clock())],{cwd:h.ROOT},(e,out)=>e?reject(e):resolve(out.trim())));
  assert.deepEqual((await Promise.all([child(),child()])).sort(),['already','credited']);
  assert.equal(f.s.status('A').coins,40);assert.equal(f.s.status('A').rituals,1);assert.equal(f.s.status('A').journey.step,4);
  const reopened=new Database(file);try{assert.equal(events.createService(reopened,f.clock).status('A').journey.step,4);}finally{reopened.close();}
 }finally{f.db.close();}
});
test('buttons and prefix choices show/resume stories without stale-step or old-season bypass',async()=>{
 const f=fixture(),original=events.getService;events.getService=()=>f.s;
 try{
  f.daily();const command=require('../src/commands/event'),ui=require('../src/game/seasonal_ui');let payload;const msg={author:{id:'A'},reply:async p=>payload=p};
  await command.execute(msg,['ritual']);assert.ok(payload.embeds[0].data.title.includes('đèn lạc'));const initial=f.s.status('A').journey;
  const getChoice=p=>p.components.flatMap(r=>r.toJSON().components).find(b=>b.custom_id.includes(':journey_')).custom_id;
  const firstId=getChoice(payload),out=[];const i={customId:firstId,user:{id:'A'},deferReply:async p=>out.push(p),editReply:async p=>out.push(p),reply:async p=>out.push(p)};
  await ui.handle(i);assert.equal(out[0].ephemeral,true);assert.equal(f.s.status('A').journey.step,1);
  out.length=0;await ui.handle(i);assert.match(out[1].content,/Lựa chọn cũ/);assert.equal(f.s.status('A').journey.step,1);
  await command.execute(msg,['ritual']);assert.match(payload.embeds[0].data.title,/Cầu sương/);
  await command.execute(msg,['choose',RUN,initial.token,'1','2']);assert.equal(f.s.status('A').journey.step,2);
  await command.execute(msg,['choose','old_season',initial.token,'2','1']);assert.equal(f.s.status('A').journey.step,2);
  await command.execute(msg,['choose',RUN,initial.token,'3','2']);assert.equal(f.s.status('A').journey.step,2);
  await command.execute(msg,['choose',RUN,initial.token,'2','0']);assert.equal(f.s.status('A').journey.step,2);
  i.user.id='B';out.length=0;await ui.handle(i);assert.match(out[0].content,/người khác/);
  choose(f.s);choose(f.s);await command.execute(msg,['ritual']);assert.match(payload.embeds[0].data.description,/\+20/);assert.equal(f.s.status('A').coins,40);
  for(const row of payload.components)for(const b of row.toJSON().components){assert.ok(b.custom_id.length<=100);assert.ok(b.label.length<=80);}
 }finally{events.getService=original;f.db.close();}
});
