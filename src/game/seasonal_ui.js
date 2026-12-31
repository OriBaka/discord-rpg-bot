const {ActionRowBuilder,ButtonBuilder,ButtonStyle,EmbedBuilder}=require('discord.js');
const events=require('./seasonal_events');
function rows(user,state,items){return items.reduce((out,[action,label],i)=>{if(i%5===0)out.push(new ActionRowBuilder());out.at(-1).addComponents(new ButtonBuilder().setCustomId(`season:${user}:${state?.id||'none'}:${action}`).setLabel(label).setStyle(action.startsWith('confirm_')?ButtonStyle.Success:ButtonStyle.Secondary));return out;},[]);}
function navigation(user,state){const items=[['info','Lễ hội'],['collection','Kỷ vật của tôi']];if(state?.phase==='active')items.push(['quests','Nhiệm vụ hôm nay'],['daily','Nhận xu'],['ritual','Thắp đèn tế']);if(['active','exchange'].includes(state?.phase))items.push(['shop','Đổi quà']);return rows(user,state,items);}
function preview(user,state,reward){
 const r=state?.content.rewards[reward];if(!r||!['active','exchange'].includes(state.phase))throw Error('Shop không còn mở.');
 const embed=new EmbedBuilder().setColor(0xC93636).setTitle(r.name).setDescription(`${r.desc}\n\nGiá: **${r.cost} xu** · Có: **${state.coins} xu**\n${r.challenge?'Cần 3 đèn tế.\n':''}Mỗi mùa một lần, không giao dịch, không cộng sức mạnh.\n${state.claims.includes(reward)?'✅ Đã sở hữu.':'Bấm xác nhận để đổi; chưa trừ xu ở màn hình này.'}`);
 const files=[];if(['fox','weapon'].includes(reward)){const kind=reward==='fox'?'fox':'sword',name=`lunar-preview-${kind}.png`;embed.setImage(`attachment://${name}`);files.push({attachment:require('node:path').join(__dirname,`../../assets/events/lunar_2027_${kind}.png`),name});if(reward==='weapon')embed.setFooter({text:'Minh họa kiếm; phần thưởng gồm cả kiếm/trượng/cung.'});}
 return {embeds:[embed],files,components:rows(user,state,[[`confirm_${reward}`,'Xác nhận đổi'],['shop','Quay lại shop']]),allowedMentions:{parse:[]}};
}
async function handle(i){
 const [,owner,run,button]=i.customId.split(':');if(i.user.id!==owner)return i.reply({content:'🔒 Bảng này thuộc người khác. Dùng /event để mở bảng riêng.',ephemeral:true});
 await i.deferReply({ephemeral:true});
 const service=events.getService(),state=service.status(owner);
 if(!['collection','info'].includes(button)&&(!state||state.id!==run))return i.editReply({content:'Mùa trên nút này đã hết hạn. Mở /event để xem hiện tại.',components:[]});
 try{
  if(button.startsWith('preview_'))return i.editReply(preview(owner,state,button.slice(8)));
  const args=button.startsWith('confirm_')?['buy',button.slice(8)]:[button];
  if(!['info','collection','quests','daily','ritual','shop','buy'].includes(args[0]))throw Error('Nút không hợp lệ.');
  return require('../commands/event').execute({author:i.user,guild:i.guild,member:i.member,client:i.client,reply:payload=>i.editReply(payload)},args);
 }catch(e){return i.editReply({content:`❌ ${e.code?'Không xử lý được. Hãy kiểm tra bộ sưu tập trước khi thử lại.':e.message}`,components:[]});}
}
module.exports={navigation,rows,preview,handle};
