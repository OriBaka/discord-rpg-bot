const {test,before}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {EmbedBuilder}=require('discord.js');
const h=require('./harness');
let db,commands,art;
before(()=>{h.quiet();db=require('../src/db/database');commands=h.loadCommands();art=require('../src/game/item_art');h.loud();});
test('bundled item images exist, are PNGs, and refer to real shop items without modifying economy',()=>{
 assert.equal(art.IDS.length,21);
 for(const id of art.IDS){
  assert.ok(db.prepare('SELECT 1 FROM items JOIN shop ON shop.item_id=items.id WHERE items.id=?').get(id),id);
  const e=new EmbedBuilder();const files=art.applyItemArt(e,{id});assert.equal(files.length,1);
  assert.equal(e.data.thumbnail.url,`attachment://item-${id}.png`);
  assert.equal(fs.readFileSync(files[0].attachment).subarray(1,4).toString(),'PNG');
 }
});
test('external art overrides bundled fallback; unknown IDs never create unsafe attachments',()=>{
 const e=new EmbedBuilder();assert.deepEqual(art.applyItemArt(e,{id:'short_bow',image_url:'https://example.com/bow.png'}),[]);assert.equal(e.data.thumbnail.url,'https://example.com/bow.png');
 for(const id of ['../../secret','hammer_master','unknown_item'])assert.deepEqual(art.applyItemArt(new EmbedBuilder(),{id}),[]);
});
test('info item sends selected wooden bow and tools as Discord attachments',async()=>{
 for(const id of art.IDS){
  const m=h.fakeMessage('ART_VIEW');let payload;m.reply=async p=>{payload=p;};
  await commands.get('info').execute(m,['item',id]);
  assert.equal(payload.files[0].name,`item-${id}.png`);assert.equal(payload.embeds[0].data.thumbnail.url,`attachment://item-${id}.png`);
 }
});

test('shop tool coverage is complete except the explicitly pending master hammer',()=>{
 const rows=db.prepare("SELECT i.id FROM items i JOIN shop s ON s.item_id=i.id WHERE i.type='tool' OR i.weapon_type IN ('pickaxe','fishing_rod') ORDER BY i.id").all();
 assert.equal(rows.length,21);
 assert.deepEqual(rows.filter(r=>!art.IDS.includes(r.id)).map(r=>r.id),['hammer_master']);
 assert.equal(new Set(art.IDS).size,art.IDS.length);
});
