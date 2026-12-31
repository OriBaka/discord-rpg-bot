// Durable best-effort delivery: one scheduler per DB. Never replay obsolete phases.
const events=require('./seasonal_events');
function migrate(){require('../db/database').exec(`CREATE TABLE IF NOT EXISTS seasonal_channels(guild_id TEXT PRIMARY KEY,channel_id TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS seasonal_notices(guild_id TEXT NOT NULL,run TEXT NOT NULL,phase TEXT NOT NULL,sent INTEGER NOT NULL,PRIMARY KEY(guild_id,run,phase));`);}
function createNotifier(db,clock=Date.now){
 // Accept a clock function for deterministic boundary/restart tests.
 const now=typeof clock==='function'?clock:Date.now;
 let inflight;
 async function deliver(client){
  const s=events.createService(db,now);
  for(const run of db.prepare('SELECT * FROM seasonal_runs').all()){
   const phase=s.phase(run);if(['hidden','paused'].includes(phase)||!events.CONTENT[run.id])continue;
   for(const sub of db.prepare('SELECT * FROM seasonal_channels').all()){
    if(db.prepare('SELECT 1 FROM seasonal_notices WHERE guild_id=? AND run=? AND phase=?').get(sub.guild_id,run.id,phase))continue;
    // Do not send a historical closure to a newly subscribed server.
    if(phase==='closed'&&!db.prepare('SELECT 1 FROM seasonal_notices WHERE guild_id=? AND run=?').get(sub.guild_id,run.id))continue;
    try{
     const channel=await client.channels.fetch(sub.channel_id);
     if(!channel||channel.guildId!==sub.guild_id||!channel.isTextBased()||typeof channel.send!=='function')continue;
     if(s.phase(s.get(run.id))!==phase||!db.prepare('SELECT 1 FROM seasonal_channels WHERE guild_id=? AND channel_id=?').get(sub.guild_id,sub.channel_id))continue;
     const label={announced:'Sắp diễn ra',active:'Đã mở hoạt động',exchange:'Đã dừng kiếm xu — chỉ còn đổi quà',closed:'Đã kết thúc'}[phase];
     const nonce=require('node:crypto').createHash('sha256').update(`${sub.guild_id}:${sub.channel_id}:${run.id}:${phase}`).digest('hex').slice(0,24);
     await channel.send({content:`🏮 **${events.CONTENT[run.id].name}**\n**${label}**\nMở <t:${Math.floor(run.starts/1000)}:F> · dừng kiếm xu <t:${Math.floor(run.ends/1000)}:F> · đóng shop <t:${Math.floor(run.closes/1000)}:F>.\n${phase==='closed'?'Quà đã nhận vẫn trưng bày được. Dùng /event collection.':'Dùng /event để xem nhiệm vụ và quà limited.'}`,allowedMentions:{parse:[]},nonce,enforceNonce:true});
     db.prepare('INSERT OR IGNORE INTO seasonal_notices VALUES(?,?,?,?)').run(sub.guild_id,run.id,phase,now());
    }catch(e){console.error('[seasonal notice]',sub.guild_id,e.message);}
   }
  }
 }
 function tick(client){return inflight ||= deliver(client).finally(()=>{inflight=null;});}
 return {tick};
}
let timer,pending,notifier;
function start(client){if(timer)return;notifier ||= createNotifier(require('../db/database'));const poll=()=>{pending=notifier.tick(client).catch(e=>console.error('[seasonal notices]',e));};poll();timer=setInterval(poll,30000);timer.unref();}
async function stop(){clearInterval(timer);timer=null;await pending;}
module.exports={migrate,createNotifier,start,stop};
