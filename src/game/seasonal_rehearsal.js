// Admin-only, disposable in-memory rehearsal. Never opens the production DB.
const Database=require('better-sqlite3');
const {randomBytes}=require('node:crypto');
const {ActionRowBuilder,ButtonBuilder,ButtonStyle,EmbedBuilder}=require('discord.js');
const events=require('./seasonal_events');
const {preview,journey}=require('./seasonal_ui');
const {renderAppearance}=require('./seasonal_display');
const DAY=86400000,TTL=30*60000,LIMIT=20;
const SEASON='lunar_2027';
const isAdmin=user=>(process.env.ADMIN_IDS||'').split(',').map(s=>s.trim()).includes(user);
function createManager({clock=Date.now,authorize=isAdmin}={}){
 const sessions=new Map();
 function remove(id){const session=sessions.get(id);if(session){session.db.close();sessions.delete(id);}}
 function sweep(){for(const [id,s] of sessions)if(clock()>=s.expires)remove(id);}
 function check(user){if(!authorize(user))throw Error('Chỉ admin bot ADMIN_IDS được diễn tập.');}
 function get(user,id){check(user);sweep();const s=sessions.get(id);if(!s||s.owner!==user)throw Error('Phiên thử không tồn tại, đã hết hạn hoặc thuộc admin khác. Mở event admin demo để tạo phiên mới.');return s;}
 function create(user){
  check(user);sweep();for(const [id,s] of sessions)if(s.owner===user)remove(id);
  if(sessions.size>=LIMIT)throw Error('Đã có quá nhiều phiên thử. Chờ phiên cũ hết hạn.');
  const db=new Database(':memory:');
  try{
   events.migrate(db);db.exec('CREATE TABLE players(user_id TEXT PRIMARY KEY)');db.prepare('INSERT INTO players VALUES(?)').run(user);
   const base=clock(),s={id:randomBytes(6).toString('hex'),owner:user,db,now:base,expires:base+TTL,seq:0,primaryClass:'melee'};
   s.service=events.createService(db,()=>s.now);
   const a=base+1,start=a+DAY,end=start+14*DAY,close=end+2*DAY;
   s.service.schedule(SEASON,[a,start,end,close]);s.now=a;s.run=s.service.get(SEASON);
   sessions.set(s.id,s);return s;
  }catch(e){db.close();throw e;}
 }
 function controls(s,items){return items.reduce((out,[action,label],i)=>{
  if(i%5===0)out.push(new ActionRowBuilder());out.at(-1).addComponents(new ButtonBuilder().setCustomId(`seasonDemo:${s.owner}:${s.id}:${action}`).setLabel(label).setStyle(action==='stop'?ButtonStyle.Danger:ButtonStyle.Secondary));return out;
 },[]);}
 function render(s,view='info',note=''){
  const service=s.service,state=service.status(s.owner),phase=service.phase(service.get(SEASON));
  const wallet=s.db.prepare('SELECT coins FROM seasonal_wallets WHERE run=? AND user=?').get(SEASON,s.owner)?.coins||0;
  let payload,extra=[];
  if(view==='journey'){
   payload=journey(s.owner,state);payload.embeds[0].setFields({name:'Chỉ thao tác trong RAM',value:'Dùng các nút lựa chọn bên dưới; tiến độ và thưởng chỉ thuộc phiên THỬ.'});extra=payload.components.flatMap(row=>row.toJSON().components).filter(button=>button.custom_id.split(':').at(-1).startsWith('journey_')).map(button=>[button.custom_id.split(':').at(-1),button.label]);
  }else if(view.startsWith('preview_')){
   const reward=view.slice(8);payload=preview(s.owner,state,reward);extra=[[`confirm_${reward}`,'Xác nhận đổi THỬ'],['shop','Về shop thử']];
  }else if(view==='profile'){
   const embed=new EmbedBuilder().setTitle('Hồ sơ nhân vật THỬ').setDescription(`Class thử: ${s.primaryClass} · cầm vũ khí phù hợp. Không dùng dữ liệu nhân vật thật.`);
   const files=renderAppearance(embed,service.appearance(s.owner),{primaryClass:s.primaryClass,weaponType:{melee:'sword',magic:'wand',ranged:'bow'}[s.primaryClass]});
   payload={embeds:[embed],files};extra=[['class','Đổi class THỬ'],['collection','Trang bị kỷ vật thử']];
  }else if(view==='collection'){
   const owned=service.collection(s.owner);
   payload={content:owned.length?owned.map(r=>`**${r.name}** — chỉ sở hữu trong phiên thử`).join('\n'):'Chưa có quà thử.'};
   extra=owned.map(r=>[`equip_${r.reward}`,`Trưng bày ${r.reward}`]);extra.push(['off','Cất đồ thử'],['profile','Xem hồ sơ thử']);
  }else if(view==='shop'){
   if(!['active','exchange'].includes(phase))throw Error('Shop thử chưa mở, tạm dừng hoặc đã đóng.');
   payload={content:`**Shop THỬ · ${wallet} xu giả**\n`+Object.entries(state.content.rewards).map(([id,r])=>`${r.name}: ${r.cost} xu${r.challenge?' · cần 3 đèn tế':''}${state.claims.includes(id)?' · ĐÃ ĐỔI THỬ':''}`).join('\n')};
   extra=Object.keys(state.content.rewards).map(id=>[`preview_${id}`,`Xem ${id}`]);
  }else{
   payload={content:`**Nguyệt Đăng — ${phase}**\nĐồng hồ giả: ${new Date(s.now).toISOString()}\nXu giả: **${wallet}** · Đèn tế: ${state?.rituals??s.db.prepare('SELECT COUNT(*) n FROM seasonal_rituals WHERE run=? AND user=?').get(SEASON,s.owner).n}/3\n${state?Object.entries(state.content.quests).map(([k,n])=>`${k}: ${state.progress.find(p=>p.kind===k)?.amount||0}/${n}`).join(' · '):'Nhiệm vụ/shop không khả dụng ở giai đoạn này.'}\nDaily hôm nay: ${state?.daily?'đã nhận':'chưa nhận hoặc không khả dụng'}.\nNút Mô phỏng 2 mục ghi nhận đủ hunt + fishing trong DB RAM; sau đó tự bấm nhận xu và thắp đèn. Qua ngày để lặp lại, 10 daily + 3 đèn đủ 260 xu giả.`};
  }
  const common=[['info','Bảng thử'],['active','Mở hoạt động thử'],['complete','Mô phỏng 2 mục'],['daily','Nhận xu thử'],['ritual','Dẫn Đăng Hồ thử'],['nextday','Qua 1 ngày giả'],['exchange','Chỉ đổi quà thử'],['closed','Đóng mùa thử'],['pause','Tạm dừng thử'],['resume','Tiếp tục thử'],['shop','Shop thử'],['collection','Bộ sưu tập thử'],['profile','Hồ sơ thử'],['stop','Kết thúc phiên']];
  const items=[...new Map([...extra,...common].map(x=>[x[0],x])).values()];
  const banner='🧪 **DIỄN TẬP — KHÔNG PHẢI EVENT THẬT**\nXu/quà/hồ sơ chỉ trong RAM, không chuyển sang tài khoản thật, không gửi thông báo. Phiên mất khi restart hoặc sau 30 phút.\n';
  return {...payload,content:banner+(note?`${note}\n`:'')+(payload.content||''),components:controls(s,items),allowedMentions:{parse:[]}};
 }
 function act(user,id,action){
  const s=get(user,id),service=s.service;let view='info',note='';
  const phase=()=>service.phase(service.get(SEASON));
  if(action==='stop'){remove(id);return {content:'🧪 Đã hủy phiên diễn tập và đóng DB RAM. Không thay đổi dữ liệu thật.',components:[],allowedMentions:{parse:[]}};}
  try{
   if(['active','exchange','closed'].includes(action)){
    const target={active:s.run.starts,exchange:s.run.ends,closed:s.run.closes}[action];
    if(s.now>=target)throw Error('Đồng hồ thử chỉ đi tới, không mở lại mùa đã đóng. Tạo phiên mới để bắt đầu lại.');s.now=target;
   }else if(action==='nextday')s.now=Math.min(s.now+DAY,s.run.closes);
   else if(action==='complete'){
    if(phase()!=='active')throw Error('Chỉ mô phỏng mục tiêu khi đang active.');
    for(const kind of ['hunt','fishing'])for(let i=0;i<events.CONTENT[SEASON].quests[kind];i++)service.record(user,`demo:${++s.seq}`,kind);
   }else if(action==='daily'){service.act(user,action);note='✅ Đã nhận phần thưởng THỬ.';}
   else if(action==='ritual'){const state=service.status(user);if(!state?.ritualToday||!state.journey)service.act(user,'ritual');view='journey';}
   else if(action.startsWith('journey_')){
    const match=/^journey_([a-f0-9]{16})_([0-3])_([01])$/.exec(action);if(!match)throw Error('Nút chuyến đi thử không hợp lệ.');
    service.choose(user,SEASON,match[1],Number(match[2]),Number(match[3]));view='journey';
   }
   else if(['pause','resume'].includes(action))service.pause(SEASON,action==='pause');
   else if(action.startsWith('confirm_')){service.act(user,'buy',action.slice(8));view='collection';note='✅ Đã đổi quà THỬ, không nhận quà thật.';}
   else if(action.startsWith('equip_')){service.equip(user,SEASON,action.slice(6));view='profile';}
   else if(action==='off'){service.equip(user,'off');view='profile';}
   else if(action==='class'){const classes=['melee','magic','ranged'];s.primaryClass=classes[(classes.indexOf(s.primaryClass)+1)%3];view='profile';}
   else if(['info','shop','collection','profile'].includes(action)||action.startsWith('preview_'))view=action;
   else throw Error('Nút thử không hợp lệ.');
   return render(s,view,note);
  }catch(e){if(e.code)console.error('[seasonal rehearsal]',e);return render(s,'info',`❌ ${e.code?'Lỗi phiên thử; tạo phiên mới để thử lại.':e.message}`);}
 }
 function close(){for(const id of sessions.keys())remove(id);}
 return {create,act,sweep,close};
}
let manager,timer;
function getManager(){if(!manager){manager=createManager();timer=setInterval(()=>manager.sweep(),60000);timer.unref();}return manager;}
async function handle(i){
 const [,owner,id,action]=i.customId.split(':');
 if(i.user.id!==owner||!isAdmin(i.user.id))return i.reply({content:'🔒 Chỉ admin bot đã tạo phiên thử được dùng bảng này.',ephemeral:true});
 await i.deferReply({ephemeral:true});
 try{return i.editReply(getManager().act(i.user.id,id,action));}
 catch(e){return i.editReply({content:`🧪 ${e.message}`,components:[],allowedMentions:{parse:[]}});}
}
function stop(){clearInterval(timer);timer=null;manager?.close();manager=null;}
module.exports={createManager,getManager,handle,stop};
