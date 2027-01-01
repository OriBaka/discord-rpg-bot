const events=require('../game/seasonal_events');
const {getPrefix}=require('../game/prefix');
module.exports={name:'event',aliases:['sukien'],description:'Sự kiện theo mùa, quà kỷ niệm và bộ sưu tập',async execute(msg,args=[]){
 const s=events.getService(),u=msg.author.id,p=getPrefix(),action=(args[0]||'info').toLowerCase();
 const ui=require('../game/seasonal_ui');
 // Decorate a local adapter, never overwrite the caller's reply method.
 const original=msg;
 msg=Object.assign(Object.create(original),{reply(payload){
  const data=typeof payload==='string'?{content:payload}:{...payload};
  if(action!=='admin'){
   const state=s.status(u);data.components ||= ui.navigation(u,state);
   if(action==='shop'&&['active','exchange'].includes(state?.phase))data.components.push(...ui.rows(u,state,Object.entries(state.content.rewards).map(([id,r])=>[`preview_${id}`,r.name.replace(' · 2027','').replace(' · Lunar 2027','')])));
  }
  data.allowedMentions ||= {parse:[]};return original.reply(data);
 }});
 try{
  if(action==='admin'){
   if(!(process.env.ADMIN_IDS||'').split(',').map(x=>x.trim()).includes(u))return msg.reply('🔒 Chỉ admin bot ADMIN_IDS quản lý lịch toàn bot.');
   const [sub,id,...rest]=args.slice(1);
   if(sub==='demo'){
    const manager=require('../game/seasonal_rehearsal').getManager();
    const session=manager.create(u);return msg.reply(manager.act(u,session.id,'info'));
   }
   if(sub==='channel'){
    if(!msg.guild)return msg.reply('Chỉ cấu hình kênh trong server Discord.');
    const db=require('../db/database');
    if(id==='off'){db.prepare('DELETE FROM seasonal_channels WHERE guild_id=?').run(msg.guild.id);return msg.reply('✅ Đã tắt thông báo event tại server này.');}
    const channelId=/^<#(\d+)>$/.exec(id||'')?.[1]||(/^\d+$/.test(id||'')?id:null);
    if(!channelId)return msg.reply('Dùng event admin channel #kênh hoặc off.');
    const channel=await msg.client.channels.fetch(channelId);
    if(!channel||channel.guildId!==msg.guild.id||!channel.isTextBased()||typeof channel.send!=='function')return msg.reply('Cần kênh văn bản trong server hiện tại.');
    const perms=channel.permissionsFor(msg.guild.members.me||await msg.guild.members.fetchMe());
    if(!perms?.has(['ViewChannel','SendMessages']))return msg.reply('Bot cần View Channel và Send Messages trong kênh này.');
    db.prepare('INSERT INTO seasonal_channels VALUES(?,?) ON CONFLICT(guild_id) DO UPDATE SET channel_id=excluded.channel_id').run(msg.guild.id,channelId);
    return msg.reply(`✅ Kênh thông báo event: <#${channelId}>. Kiểm tra mỗi 30 giây; không ping everyone/role. Không thay đổi lịch mùa.`);
   }
   if(sub==='preview')return msg.reply(JSON.stringify(events.CONTENT[id]||'Không có mùa này.',null,2));
   if(sub==='status'){const r=s.get(id);return msg.reply(r?JSON.stringify({...r,phase:s.phase(r)}):'Chưa có lịch.');}
   if(sub==='schedule'){
    if(rest.length!==4||!rest.every(x=>/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(Date.parse(x)).toISOString().replace('.000Z','Z')===x))return msg.reply('Cần 4 thời điểm UTC chuẩn YYYY-MM-DDTHH:mm:ssZ: công bố, mở, dừng hoạt động, đóng shop.');
    s.schedule(id,rest.map(Date.parse));return msg.reply('✅ Đã lưu lịch cố định. Không ghi đè hoặc mở lại mùa; dùng admin status để kiểm tra.');
   }
   if(['pause','resume'].includes(sub)){s.pause(id,sub==='pause');return msg.reply('✅ Đã '+(sub==='pause'?'tạm dừng':'tiếp tục theo lịch gốc')+'.');}
   return msg.reply(`${p}event admin demo | channel #kênh/off | preview/status lunar_2027 | schedule lunar_2027 <công-bố UTC> <mở UTC> <dừng UTC> <đóng-shop UTC> | pause/resume lunar_2027. Lịch không sửa/xóa, chơi 7–31 ngày, báo trước ít nhất 24h, shop thêm 1–7 ngày.`);
  }
  if(action==='collection'){
   const rows=s.collection(u);return msg.reply({content:'🏮 **Kỷ vật sự kiện của bạn**\n'+(rows.map(r=>`**${r.name}** · ${r.run}/${r.reward}\n${r.desc}`).join('\n')||'Chưa có kỷ vật.')+`\nDùng ${p}event equip <mùa> <quà> để trưng bày; equip off để cất hết. Quà không giao dịch/không bán, không phát lại phiên bản mùa cũ.`,allowedMentions:{parse:[]}});
  }
  if(action==='equip'){s.equip(u,args[1],args[2]);return msg.reply('✅ Đã cập nhật trưng bày hồ sơ và thư viện trang bị; không đổi chỉ số.');}
  const state=s.status(u);if(!state)return msg.reply('Hiện chưa có sự kiện. Kỷ vật đã nhận vẫn xem bằng event collection.');
  if(state.phase==='paused')return msg.reply('Sự kiện đang tạm dừng. Lịch kết thúc không tự gia hạn; vui lòng đợi thông báo quản trị.');
  const c=state.content;
  if(action==='ritual'){
   // Viewing today's ending is read-only; beginning/resuming never credits coins.
   const r=state.ritualToday&&state.journey?state:s.act(u,'ritual');return msg.reply(ui.journey(u,r));
  }
  if(action==='choose'){
   if(args.length!==5||!/^([0-3])$/.test(args[3])||!/^([12])$/.test(args[4]))return msg.reply('Dùng các nút lựa chọn, hoặc sao chép lệnh event choose dưới cảnh truyện.');
   return msg.reply(ui.journey(u,s.choose(u,args[1],args[2],Number(args[3]),Number(args[4])-1)));
  }
  if(['daily','buy'].includes(action)){const r=s.act(u,action,args[1]);return msg.reply(`✅ ${action==='buy'?'Đã nhận quà vĩnh viễn':'Nhận 20 Xu Đèn Xuân'}! Số dư ${r.coins} xu. Xem event collection hoặc event shop.`);}
  if(action==='shop'&&['active','exchange'].includes(state.phase))return msg.reply(`🏮 **Quà độc quyền ${c.name}** · ${state.coins} xu\n`+Object.entries(c.rewards).map(([id,r])=>`\`${id}\` **${r.name}** · ${r.cost} xu${r.challenge?' · cần 3 đèn tế':''}${state.claims.includes(id)?' · ĐÃ NHẬN':''}\n${r.desc}`).join('\n')+`\nMỗi quà 1 lần/tài khoản/mùa, không giao dịch. ${p}event buy <id>. Shop đóng <t:${Math.floor(state.closes/1000)}:F>.`);
  if(action==='quests'&&state.phase==='active')return msg.reply(`🏮 **Nhiệm vụ ngày (đổi ngày UTC+7)**\n`+Object.entries(c.quests).map(([k,n])=>`${k}: ${state.progress.find(r=>r.kind===k)?.amount||0}/${n} lượt thành công`).join('\n')+`\nHoàn thành 2 mục bất kỳ → ${p}event daily nhận 20 xu. Sau đó ${p}event ritual dẫn Đăng Hồ qua 4 lựa chọn để thắp đèn, +20 xu khi hoàn thành trên tối đa 3 ngày (không cần liên tiếp). Đã thắp ${state.rituals}/3.\nMột lệnh thành công +1, batch craft/cook chỉ +1. Không tính trước giờ mở, admin cấp đồ hoặc phòng tập.`);
  return msg.reply(`🏮 **${c.name}** · ${state.phase}\nLinh thú Đăng Hồ dẫn ánh nguyệt về Lurina. Hãy khôi phục ba đèn tế để giữ đường trời sáng.\nMở <t:${Math.floor(state.starts/1000)}:F> · dừng kiếm xu <t:${Math.floor(state.ends/1000)}:F> · đóng đổi quà <t:${Math.floor(state.closes/1000)}:F>.\n${state.phase==='announced'?'Nhiệm vụ và shop chưa mở.':`${p}event quests · daily · ritual · shop · buy <quà>\nXu hiện có: ${state.coins}`}\nToàn bộ quà chỉ trang trí; phiên bản Lunar 2027 không phát lại. ${p}event collection xem kỷ vật. Giá quà: 20/40/60/80/60 xu; bộ đầy đủ 260 xu. 10 ngày làm daily + 3 đèn tế đủ bộ. Không cần RNG hiếm; lịch tối thiểu 7 ngày cho phép chọn quà, không đảm bảo lấy đủ bộ nếu mùa ngắn.`);
 }catch(e){if(e.code){console.error('[seasonal]',e);return msg.reply('⚠️ Không xử lý được; kiểm tra event collection/info trước khi thử lại.');}return msg.reply(`❌ ${e.message}`);}
}};
