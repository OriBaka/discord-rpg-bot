const path=require('node:path');
function apply(embed,user,{companion=true,weaponImage=true}={}){
 const rows=require('./seasonal_events').getService().appearance(user),files=[];
 const get=type=>rows.find(r=>r.type===type);
 const title=get('title'),frame=get('frame'),fox=get('companion'),weapon=get('weapon'),keepsake=get('keepsake');
 if(frame){embed.setColor(0xC93636);embed.setTitle(`🏮 ${embed.data.title || 'Hồ sơ'} 🏮`.slice(0,256));}
 if(title)embed.addFields({name:'🏮 Danh hiệu sự kiện',value:title.name});
 if(weapon){
  const p=require('./player').getPlayer(user);const names={melee:'Kiếm Nguyệt Đăng',magic:'Trượng Nguyệt Đăng',ranged:'Cung Nguyệt Đăng'};
  embed.addFields({name:'✨ Dấu ấn ngoại hình vũ khí',value:`${names[p?.primary_class]||'Ấn Nguyệt Đăng'} · Lunar 2027 (skin hiển thị khi cầm đúng sword/wand/bow, không đổi chỉ số)`});
  if(weaponImage){
   const itemId=require('./slots').getEquipped(user).weapon;
   const item=itemId&&require('./items').getItem(itemId);
   const types={melee:'sword',magic:'wand',ranged:'bow'};
   const kind=types[p?.primary_class];
   if(kind&&item?.weapon_type===kind){const name=`lunar-2027-${kind}.png`;embed.setThumbnail(`attachment://${name}`);files.push({attachment:path.join(__dirname,`../../assets/events/lunar_2027_${kind}.png`),name});}
  }
 }
 if(keepsake)embed.addFields({name:'🕯️ Kỷ vật trưng bày',value:keepsake.name});
 if(fox&&companion){
  embed.addFields({name:'🦊 Đồng hành lễ hội',value:'Đăng Hồ · Lunar 2027 — chỉ trang trí'});
  embed.setImage('attachment://lunar-2027-fox.png');files.push({attachment:path.join(__dirname,'../../assets/events/lunar_2027_fox.png'),name:'lunar-2027-fox.png'});
 }
 return files;
}
module.exports={apply};
