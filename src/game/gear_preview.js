// Read-only preview uses the same calculation path as combat, including upgrades,
// class armor share, stance, caps and Aura. Never temporarily equips into the DB.
function preview(player, item, slotArg) {
  const slots = require('./slots');
  const equipment = slots.getEquipped(player.user_id);
  const slot = slotArg || slots.findSlotForItem(item, equipment);
  if (!slot || !slots.isItemValidForSlot(item, slot)) return { error: 'Slot không phù hợp với món đồ.' };
  const old = require('./items').getItem(equipment[slot]);
  const next = { ...equipment, [slot]: item.id };
  const stats = require('./player').getEffectiveStats;
  const warnings = [];
  if (!require('./classes').canEquipItem(player, item).ok) warnings.push('Không đáp ứng class.');
  const gate = require('./level_req').canUse(player, item);
  if (!gate.ok) warnings.push(`Cần ${gate.job ? gate.job + ' ' : ''}Lv.${gate.req}.`);
  const owned = require('../db/database').prepare('SELECT qty FROM inventory WHERE user_id=? AND item_id=?').get(player.user_id, item.id)?.qty || 0;
  const needed = Object.values(next).filter(id => id === item.id).length;
  if (owned < needed) warnings.push(`Cần sở hữu ${needed} bản, đang có ${owned}.`);
  return { slot, old, before: stats(player, equipment), after: stats(player, next), warnings };
}
function materials(userId, itemId) {
  const db = require('../db/database');
  const recipes = db.prepare('SELECT * FROM recipes WHERE output_id=? ORDER BY id').all(itemId);
  return recipes.map(r => {
    const inputs = JSON.parse(r.inputs);
    return `craft ${r.id} · ${r.job_type} Lv.${r.min_job_level}\n` + inputs.map(i => {
      const have = db.prepare('SELECT qty FROM inventory WHERE user_id=? AND item_id=?').get(userId, i.item_id)?.qty || 0;
      return `${i.item_id}: ${have}/${i.qty} (thiếu ${Math.max(0, i.qty - have)})`;
    }).join('\n');
  });
}
module.exports = { preview, materials };

// Read-only equipment gallery, no equip/purchase mutation.
const {EmbedBuilder,ActionRowBuilder,ButtonBuilder,ButtonStyle}=require('discord.js');
function detailRows(user,items,source){
 const rows=[];
 for(let i=0;i<items.length;i+=4){
  const row=new ActionRowBuilder();
  for(const item of items.slice(i,i+4)){
   const id=`inspect:item:${user}:${source}:${item.id}`;
   if(id.length>100)continue;
   row.addComponents(new ButtonBuilder().setCustomId(id).setLabel(`🔎 ${item.name}`.slice(0,80)).setStyle(ButtonStyle.Secondary));
  }
  if(row.components.length)rows.push(row);
 }
 return rows;
}
function render(user){
 const p=require('./player').getPlayer(user);if(!p)return {content:'Bạn chưa có nhân vật.',ephemeral:true};
 const slots=require('./slots'),equipped=slots.getEquipped(user),items=[];
 const lines=slots.SLOT_ORDER.map(slot=>{
  const item=equipped[slot]&&require('./items').getItem(equipped[slot]);
  if(item)items.push({id:item.id,name:item.name});
  return `${slots.SLOTS[slot].name}: ${item?`**${item.name}**`:'—'}`;
 });
 const e=new EmbedBuilder().setColor(0x5865F2).setTitle('👕 Xem trước trang bị').setDescription(lines.join('\n')).setFooter({text:'Chỉ đọc • Bấm từng món xem art/thông số • Món chưa có art vẫn hiện thông số, không dùng ảnh giả'});
 const weapon=equipped.weapon&&require('./items').getItem(equipped.weapon);
 const files=require('./item_art').applyItemArt(e,weapon);
 const eventFiles=require('./seasonal_display').apply(e,user,{companion:false});
 if(eventFiles.length)files.splice(0,files.length,...eventFiles);
 return {embeds:[e],files,components:detailRows(user,items,'gear'),allowedMentions:{parse:[]}};
}
async function handle(i){
 const [,action,owner,source,id]=i.customId.split(':');
 if(i.user.id!==owner)return i.reply({content:'Đây là bảng xem của người khác. Hãy mở shop hoặc gear preview của bạn.',ephemeral:true});
 await i.deferReply({ephemeral:true});
 if(action==='gear')return i.editReply(render(owner));
 if(action!=='item'||!['shop','gear'].includes(source)||!id)return i.editReply('Nút không hợp lệ.');
 const db=require('../db/database');
 if(source==='shop'&&!db.prepare('SELECT 1 FROM shop WHERE item_id=?').get(id))return i.editReply('Món này không còn bán trong shop.');
 if(source==='gear'&&!Object.values(require('./slots').getEquipped(owner)).includes(id))return i.editReply('Bạn không còn mặc món này. Mở lại gear preview để cập nhật.');
 const item=require('./items').getItem(id);if(!item)return i.editReply('Vật phẩm không còn tồn tại.');
 const e=require('../commands/info').itemEmbed(item,require('./prefix').getPrefix());
 const files=require('./item_art').applyItemArt(e,item);
 return i.editReply({embeds:[e],files,allowedMentions:{parse:[]}});
}
Object.assign(module.exports,{detailRows,render,handle});
