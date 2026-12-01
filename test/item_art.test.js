const {test,before}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {EmbedBuilder}=require('discord.js');
const h=require('./harness');
let db,commands,art;
before(()=>{h.quiet();db=require('../src/db/database');commands=h.loadCommands();art=require('../src/game/item_art');h.loud();});
test('bundled item images exist, are PNGs, and refer to real shop items without modifying economy',()=>{
 assert.equal(art.IDS.length,11);
 for(const id of art.IDS){
  assert.ok(db.prepare('SELECT 1 FROM items JOIN shop ON shop.item_id=items.id WHERE items.id=?').get(id),id);
  const e=new EmbedBuilder();const files=art.applyItemArt(e,{id});assert.equal(files.length,1);
  assert.equal(e.data.thumbnail.url,`attachment://item-${id}.png`);
  assert.equal(fs.readFileSync(files[0].attachment).subarray(1,4).toString(),'PNG');
 }
});
test('external art overrides bundled fallback; unknown IDs never create unsafe attachments',()=>{
 const e=new EmbedBuilder();assert.deepEqual(art.applyItemArt(e,{id:'short_bow',image_url:'https://example.com/bow.png'}),[]);assert.equal(e.data.thumbnail.url,'https://example.com/bow.png');
 for(const id of ['../../secret','rod_gold','basket_reed'])assert.deepEqual(art.applyItemArt(new EmbedBuilder(),{id}),[]);
});
test('info item sends selected wooden bow and tools as Discord attachments',async()=>{
 for(const id of ['short_bow','pick_mithril','rod_silver']){
  const m=h.fakeMessage('ART_VIEW');let payload;m.reply=async p=>{payload=p;};
  await commands.get('info').execute(m,['item',id]);
  assert.equal(payload.files[0].name,`item-${id}.png`);assert.equal(payload.embeds[0].data.thumbnail.url,`attachment://item-${id}.png`);
 }
});
