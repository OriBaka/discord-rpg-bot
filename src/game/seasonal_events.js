// Seasonal instances are unique, immutable schedules. No live instance is seeded.
const DAY=86400000;
const CONTENT=Object.freeze({lunar_2027:{name:'Lễ Hội Nguyệt Đăng · Lunar 2027',quests:{hunt:3,fishing:3,mining:3,foraging:3,cooking:2,crafting:2},rewards:{
 lantern:{name:'Đèn Nguyện Ước · Lunar 2027',type:'keepsake',cost:20,desc:'Ngọn đèn ghi lời nguyện trong mùa Nguyệt Đăng 2027.'},
 title:{name:'Người Thắp Nguyệt Đăng · 2027',type:'title',cost:40,desc:'Danh hiệu độc quyền mùa, hiển thị trên hồ sơ.'},
 frame:{name:'Khung Nguyệt Đăng · 2027',type:'frame',cost:60,desc:'Viền chữ và sắc đỏ son trên hồ sơ, không phải khung avatar Discord.'},
 fox:{name:'Đăng Hồ · 2027',type:'companion',cost:80,challenge:3,desc:'Cáo linh hồn mang đèn, chỉ trang trí hồ sơ, không phải pet chiến đấu.'},
 weapon:{name:'Ấn Nguyệt Đăng · 2027',type:'weapon',cost:60,challenge:3,desc:'Bộ skin kiếm/trượng/cung trên hồ sơ và thư viện trang bị khi đang cầm đúng loại; không đổi item/chỉ số.'}
}}});
function migrate(db=require('../db/database')){db.exec(`
 CREATE TABLE IF NOT EXISTS seasonal_runs(id TEXT PRIMARY KEY,announces INTEGER NOT NULL,starts INTEGER NOT NULL,ends INTEGER NOT NULL,closes INTEGER NOT NULL,paused INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS seasonal_wallets(run TEXT NOT NULL,user TEXT NOT NULL,coins INTEGER NOT NULL DEFAULT 0 CHECK(coins>=0),PRIMARY KEY(run,user));
 CREATE TABLE IF NOT EXISTS seasonal_progress(run TEXT NOT NULL,user TEXT NOT NULL,day INTEGER NOT NULL,kind TEXT NOT NULL,amount INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(run,user,day,kind));
 CREATE TABLE IF NOT EXISTS seasonal_receipts(run TEXT NOT NULL,user TEXT NOT NULL,event TEXT NOT NULL,PRIMARY KEY(run,user,event));
 CREATE TABLE IF NOT EXISTS seasonal_daily(run TEXT NOT NULL,user TEXT NOT NULL,day INTEGER NOT NULL,PRIMARY KEY(run,user,day));
 CREATE TABLE IF NOT EXISTS seasonal_rituals(run TEXT NOT NULL,user TEXT NOT NULL,day INTEGER NOT NULL,PRIMARY KEY(run,user,day));
 CREATE TABLE IF NOT EXISTS seasonal_claims(run TEXT NOT NULL,user TEXT NOT NULL,reward TEXT NOT NULL,claimed INTEGER NOT NULL,PRIMARY KEY(run,user,reward));
 CREATE TABLE IF NOT EXISTS seasonal_journeys(run TEXT NOT NULL,user TEXT NOT NULL,day INTEGER NOT NULL,token TEXT NOT NULL UNIQUE,step INTEGER NOT NULL DEFAULT 0 CHECK(step BETWEEN 0 AND 4),path TEXT NOT NULL DEFAULT '[]',PRIMARY KEY(run,user,day));
 CREATE TABLE IF NOT EXISTS seasonal_equipped(user TEXT NOT NULL,type TEXT NOT NULL,run TEXT NOT NULL,reward TEXT NOT NULL,PRIMARY KEY(user,type));
 CREATE TRIGGER IF NOT EXISTS seasonal_schedule_lock BEFORE UPDATE OF id,announces,starts,ends,closes ON seasonal_runs BEGIN SELECT RAISE(ABORT,'Schedule is immutable'); END;
 CREATE TRIGGER IF NOT EXISTS seasonal_no_delete BEFORE DELETE ON seasonal_runs BEGIN SELECT RAISE(ABORT,'Season cannot be reopened'); END;
 CREATE TRIGGER IF NOT EXISTS seasonal_claim_lock BEFORE UPDATE ON seasonal_claims BEGIN SELECT RAISE(ABORT,'Claim is permanent'); END;
 CREATE TRIGGER IF NOT EXISTS seasonal_claim_delete BEFORE DELETE ON seasonal_claims BEGIN SELECT RAISE(ABORT,'Claim is permanent'); END;`);}
function createService(db,clock=Date.now){
 const atomic=fn=>db.transaction(fn).immediate();
 const fail=s=>{throw Error(s);};
 const day=()=>Math.floor((clock()+7*3600000)/DAY);
 function phase(r){const now=clock();return !r||now<r.announces?'hidden':now>=r.closes?'closed':r.paused?'paused':now<r.starts?'announced':now<r.ends?'active':'exchange';}
 const get=id=>db.prepare('SELECT * FROM seasonal_runs WHERE id=?').get(id);
 const visible=()=>db.prepare('SELECT * FROM seasonal_runs ORDER BY starts').all().filter(r=>!['hidden','closed'].includes(phase(r)));
 function schedule(id,times){return atomic(()=>{
  if(!Object.hasOwn(CONTENT,id))fail('Không có mùa đã chuẩn bị này.');
  if(get(id))fail('Mùa đã có lịch; không tạo lại hoặc mở lại.');
  const [a,s,e,c]=times;if(times.length!==4||!times.every(Number.isSafeInteger)||a<clock()||s-a<DAY||e-s<7*DAY||e-s>31*DAY||c-e<DAY||c-e>7*DAY)fail('Cần lịch UTC hợp lệ: công bố từ hiện tại, báo trước >=24h, chơi 7–31 ngày, đổi quà thêm 1–7 ngày.');
  if(db.prepare('SELECT 1 FROM seasonal_runs WHERE announces<? AND closes>?').get(c,a))fail('Lịch trùng mùa khác.');
  db.prepare('INSERT INTO seasonal_runs(id,announces,starts,ends,closes) VALUES(?,?,?,?,?)').run(id,a,s,e,c);return get(id);
 });}
 function status(user,id){
  const r=id?get(id):visible()[0];if(!r||['hidden','closed'].includes(phase(r)))return null;
  const wallet=db.prepare('SELECT coins FROM seasonal_wallets WHERE run=? AND user=?').get(r.id,user);
  return {...r,phase:phase(r),content:CONTENT[r.id],coins:wallet?.coins||0,day:day(),progress:db.prepare('SELECT kind,amount FROM seasonal_progress WHERE run=? AND user=? AND day=?').all(r.id,user,day()),daily:!!db.prepare('SELECT 1 FROM seasonal_daily WHERE run=? AND user=? AND day=?').get(r.id,user,day()),rituals:db.prepare('SELECT COUNT(*) n FROM seasonal_rituals WHERE run=? AND user=?').get(r.id,user).n,ritualToday:!!db.prepare('SELECT 1 FROM seasonal_rituals WHERE run=? AND user=? AND day=?').get(r.id,user,day()),journey:db.prepare('SELECT * FROM seasonal_journeys WHERE run=? AND user=? AND day=?').get(r.id,user,day())||null,claims:db.prepare('SELECT reward FROM seasonal_claims WHERE run=? AND user=?').all(r.id,user).map(x=>x.reward)};
 }
 function credit(id,u,n){db.prepare('INSERT INTO seasonal_wallets VALUES(?,?,?) ON CONFLICT(run,user) DO UPDATE SET coins=coins+excluded.coins').run(id,u,n);}
 function record(u,event,kind){return atomic(()=>{
  const r=visible().find(r=>phase(r)==='active');if(!r||!event||!Object.hasOwn(CONTENT[r.id].quests,kind))return;
  if(!db.prepare('SELECT 1 FROM players WHERE user_id=?').get(u))return;
  if(!db.prepare('INSERT OR IGNORE INTO seasonal_receipts VALUES(?,?,?)').run(r.id,u,event).changes)return;
  const cap=CONTENT[r.id].quests[kind];db.prepare('INSERT INTO seasonal_progress VALUES(?,?,?,?,1) ON CONFLICT(run,user,day,kind) DO UPDATE SET amount=MIN(?,amount+1)').run(r.id,u,day(),kind,cap);
 });}
 function act(u,action,reward){return atomic(()=>{
  const s=status(u);if(!s||!['active','exchange'].includes(s.phase))fail('Sự kiện chưa mở, đã đóng hoặc đang tạm dừng.');
  if(!db.prepare('SELECT 1 FROM players WHERE user_id=?').get(u))fail('Cần nhân vật để tham gia.');
  if(['daily','ritual'].includes(action)){
   if(s.phase!=='active')fail('Đã ngừng hoạt động; chỉ còn đổi quà.');
   const done=s.progress.filter(p=>p.amount>=s.content.quests[p.kind]).length;
   if(action==='daily'){
    if(done<2)fail('Hoàn thành 2 mục tiêu nghề/săn bất kỳ hôm nay.');
    if(s.daily)fail('Đã nhận nhiệm vụ ngày.');
    db.prepare('INSERT INTO seasonal_daily VALUES(?,?,?)').run(s.id,u,day());credit(s.id,u,20);
   }else{
    if(!s.daily)fail('Nhận nhiệm vụ ngày trước rồi thắp đèn tế.');
    if(s.ritualToday)fail('Hôm nay đã thắp đèn.');
    if(s.rituals>=3)fail('Đã hoàn thành chuỗi 3 đèn tế.');
    if(!s.journey)db.prepare('INSERT INTO seasonal_journeys(run,user,day,token) VALUES(?,?,?,?)').run(s.id,u,day(),require('node:crypto').randomBytes(8).toString('hex'));
   }
  }else if(action==='buy'){
   if(!Object.hasOwn(s.content.rewards,reward))fail('Quà không hợp lệ.');
   const item=s.content.rewards[reward];if(s.claims.includes(reward))fail('Đã nhận quà này; mỗi mùa một lần.');
   if(s.rituals<(item.challenge||0))fail('Cần thắp đủ 3 đèn tế trên 3 ngày.');
   if(!db.prepare('UPDATE seasonal_wallets SET coins=coins-? WHERE run=? AND user=? AND coins>=?').run(item.cost,s.id,u,item.cost).changes)fail('Không đủ Xu Đèn Xuân.');
   db.prepare('INSERT INTO seasonal_claims VALUES(?,?,?,?)').run(s.id,u,reward,clock());
  }else fail('Thao tác không hợp lệ.');
  return status(u,s.id);
 });}
 // Each choice is compare-and-advance inside the same IMMEDIATE transaction as payout.
 function choose(u,run,token,step,choice){return atomic(()=>{
  const s=status(u);
  if(!s||s.id!==run||s.phase!=='active')fail('Chuyến đi chưa mở, đã dừng hoặc đang tạm dừng.');
  if(!db.prepare('SELECT 1 FROM players WHERE user_id=?').get(u))fail('Cần nhân vật để tham gia.');
  if(!s.daily)fail('Nhận nhiệm vụ ngày trước rồi dẫn Đăng Hồ.');
  if(s.ritualToday||s.rituals>=3)fail('Đã thắp đèn hôm nay hoặc đã hoàn thành 3 đèn tế.');
  const j=s.journey;
  if(!j||j.token!==token||!Number.isInteger(step)||step!==j.step||step>=4||!Number.isInteger(choice)||choice<0||choice>1)fail('Lựa chọn cũ hoặc không hợp lệ. Mở event ritual để tiếp tục bước hiện tại.');
  const path=JSON.parse(j.path);path.push(choice);
  if(!db.prepare('UPDATE seasonal_journeys SET step=step+1,path=? WHERE run=? AND user=? AND day=? AND token=? AND step=?').run(JSON.stringify(path),run,u,s.day,token,step).changes)fail('Lựa chọn cũ. Mở event ritual để tiếp tục.');
  if(step+1===require('./lantern_journey').STEPS){
   db.prepare('INSERT INTO seasonal_rituals VALUES(?,?,?)').run(run,u,s.day);credit(run,u,20);
  }
  return status(u,run);
 });}
 function collection(u){return db.prepare('SELECT * FROM seasonal_claims WHERE user=? ORDER BY run,reward').all(u).map(r=>({...r,...CONTENT[r.run]?.rewards[r.reward]}));}
 function equip(u,run,reward){
  if(run==='off'){db.prepare('DELETE FROM seasonal_equipped WHERE user=?').run(u);return;}
  const item=Object.hasOwn(CONTENT,run)&&Object.hasOwn(CONTENT[run].rewards,reward)&&CONTENT[run].rewards[reward];if(!item||!collection(u).some(r=>r.run===run&&r.reward===reward))fail('Chưa sở hữu quà.');
  db.prepare('INSERT INTO seasonal_equipped VALUES(?,?,?,?) ON CONFLICT(user,type) DO UPDATE SET run=excluded.run,reward=excluded.reward').run(u,item.type,run,reward);
 }
 function appearance(u){return db.prepare('SELECT * FROM seasonal_equipped WHERE user=?').all(u).filter(r=>collection(u).some(c=>c.run===r.run&&c.reward===r.reward)).map(r=>({...r,...CONTENT[r.run].rewards[r.reward]}));}
 function pause(id,value){if(!get(id)||clock()>=get(id).closes)fail('Không có mùa hoặc mùa đã kết thúc.');db.prepare('UPDATE seasonal_runs SET paused=? WHERE id=?').run(value?1:0,id);}
 return {schedule,status,record,act,choose,collection,equip,appearance,pause,phase,get};
}
let service;const getService=()=>service ||= createService(require('../db/database'));
function recordAction(msg,kind){const id=msg._interaction?.id||msg.id;if(!id)return;try{getService().record(msg.author.id,`${kind}:${id}`,kind);}catch(e){console.error('[seasonal hook]',e);}}
module.exports={CONTENT,migrate,createService,getService,recordAction};
