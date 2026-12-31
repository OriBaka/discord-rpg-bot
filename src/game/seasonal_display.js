const path=require('node:path');
function renderAppearance(embed,rows,{companion=true,weaponImage=true,primaryClass,weaponType}={}){
 const files=[];
 const get=type=>rows.find(r=>r.type===type);
 const title=get('title'),frame=get('frame'),fox=get('companion'),weapon=get('weapon'),keepsake=get('keepsake');
 if(frame){embed.setColor(0xC93636);embed.setTitle(`🏮 ${embed.data.title || 'Hồ sơ'} 🏮`.slice(0,256));}
 if(title)embed.addFields({name:'🏮 Danh hiệu sự kiện',value:title.name});
 if(weapon){
  const names={melee:'Kiếm Nguyệt Đăng',magic:'Trượng Nguyệt Đăng',ranged:'Cung Nguyệt Đăng'};
  embed.addFields({name:'✨ Dấu ấn ngoại hình vũ khí',value:`${names[primaryClass]||'Ấn Nguyệt Đăng'} · Lunar 2027 (skin hiển thị khi cầm đúng sword/wand/bow, không đổi chỉ số)`});
  if(weaponImage){
   const types={melee:'sword',magic:'wand',ranged:'bow'};
   const kind=types[primaryClass];
   if(kind&&weaponType===kind){const name=`lunar-2027-${kind}.png`;embed.setThumbnail(`attachment://${name}`);files.push({attachment:path.join(__dirname,`../../assets/events/lunar_2027_${kind}.png`),name});}
  }
 }
 if(keepsake)embed.addFields({name:'🕯️ Kỷ vật trưng bày',value:keepsake.name});
 if(fox&&companion){
  embed.addFields({name:'🦊 Đồng hành lễ hội',value:'Đăng Hồ · Lunar 2027 — chỉ trang trí'});
  embed.setImage('attachment://lunar-2027-fox.png');files.push({attachment:path.join(__dirname,'../../assets/events/lunar_2027_fox.png'),name:'lunar-2027-fox.png'});
 }
 return files;
}
function apply(embed,user,options={}){
 const rows=require('./seasonal_events').getService().appearance(user);
 let primaryClass,weaponType;
 if(rows.some(r=>r.type==='weapon')){
  primaryClass=require('./player').getPlayer(user)?.primary_class;
  const itemId=require('./slots').getEquipped(user).weapon;
  weaponType=itemId&&require('./items').getItem(itemId)?.weapon_type;
 }
 return renderAppearance(embed,rows,{...options,primaryClass,weaponType});
}
module.exports={apply,renderAppearance};
