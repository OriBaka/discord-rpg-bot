const {EmbedBuilder,ActionRowBuilder,ButtonBuilder,ButtonStyle}=require('discord.js');
const service=require('../game/training');
function render(user,s){
 if(s.error)return {content:s.error};
 const b=s.battle,skills=require('../game/skills');
 const cd=JSON.parse(b.cooldowns_a),buffText=side=>Object.entries(JSON.parse(b['buffs_'+side])).map(([k,v])=>`${k}:${v.turns}`).join(', ')||'—';
 const e=new EmbedBuilder().setColor(0x5865F2).setTitle(`🧪 Phòng tập · ${s.cls}/${s.branch} · ${service.TARGETS[s.target].name}`)
 .setDescription(`**${s.status}** · Lượt ${s.turns}/30\nBạn: ${b.hp_a}/${b.max_hp_a} HP · ${b.energy_a}/100 NL\nĐịch: ${b.hp_b}/${b.max_hp_b} HP\nHiệu ứng bạn: ${buffText('a')}\nHiệu ứng địch: ${buffText('b')}\n\n${s.log.join('\n').slice(-1800)}`)
 .addFields({name:'📊 Tổng kết hiện tại',value:`Gây thực tế: ${s.damage} · Nhận: ${s.taken} · Hồi HP ròng: ${s.healed}\nĐã hoàn tất ${s.turns} lượt người chơi; 30 phút cố định mỗi ván.`})
 .setFooter({text:'Chỉ số chuẩn • Không thưởng/tiến độ • Không thay nhánh/loadout • Địch luôn Attack'});
 const components=[];
 if(s.status==='active'){
  const ids=['attack','defend',...JSON.parse(b.skills_a),'stop'];
  for(let i=0;i<ids.length;i+=4){const row=new ActionRowBuilder();for(const id of ids.slice(i,i+4)){const sk=skills.getSkill(id);row.addComponents(new ButtonBuilder().setCustomId(`training:${user}:${s.token}:${s.version}:${id}`).setLabel((id==='stop'?'Dừng':`${sk.name}${cd[id]?` · CD${cd[id]}`:''}`).slice(0,80)).setStyle(id==='stop'?ButtonStyle.Danger:ButtonStyle.Secondary));}components.push(row);}
 }
 return {embeds:[e],components,allowedMentions:{parse:[]}};
}
module.exports={name:'train',aliases:['practice','phongtap'],description:'Thử nhánh chiến đấu trong phòng tập không thưởng',render,async execute(msg,args=[]){
 const p=require('../game/prefix').getPrefix();
 if(args[0]==='help')return msg.reply(`🧪 **Phòng tập nhánh tiến hóa**\n${p}train start <class> <nhánh> [armor|striker|endurance]\n${p}train — xem ván/lượt hiện tại\n${p}train act <skill_id> — đánh một lượt; train stop — dừng\nMỗi ván mượn 3 chiêu nền và 1 chiêu nhánh; thử mọi nhánh bất kể cấp/class/lựa chọn thật.\nmelee: guardian / berserker\nmagic: elementalist / hexer\nranged: sharpshooter / hunter\nChỉ số bạn cố định HP1200 ATK100 DEF100. Địch giáp dày / đánh mạnh / bền bỉ luôn Attack; không mô phỏng AI boss. Giới hạn 30 lượt, 30 phút, mỗi người một ván; start mới thay ván cũ. Không tiêu đồ/HP thật, không thưởng/tiến độ, không ghi nhận trial hay chọn tiến hóa. Không yêu cầu nhân vật. Đây là thử chiến thuật, không khẳng định cân bằng PvP.`);
 let s;if(args[0]==='start')s=service.start(msg.author.id,args[1],args[2],args[3]);
 else if(args[0]==='act'||args[0]==='stop')s=service.step(msg.author.id,args[0]==='stop'?'stop':args[1]);
 else if(args.length)return msg.reply(`Dùng ${p}train help.`);
 else s=service.read(msg.author.id);
 return msg.reply(render(msg.author.id,s));
}};
module.exports.handle=async i=>{
 const [,owner,token,version,action]=i.customId.split(':');
 if(i.user.id!==owner)return i.reply({content:'Đây là ván tập của người khác.',ephemeral:true});
 await i.deferUpdate();const s=service.step(owner,action,token,version);
 if(s.error)return i.followUp({content:s.error,ephemeral:true});
 return i.editReply(render(owner,s));
};
