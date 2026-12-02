const {test,before}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {EmbedBuilder}=require('discord.js');
const h=require('./harness');
let db,commands,art;
before(()=>{h.quiet();db=require('../src/db/database');commands=h.loadCommands();art=require('../src/game/item_art');h.loud();});
test('bundled item images exist, are PNGs, and refer to real items without modifying economy',()=>{
 assert.equal(art.IDS.length,54);
 for(const id of art.IDS){
  if (id !== 'reginarium_sword') assert.ok(db.prepare('SELECT 1 FROM items WHERE id=?').get(id),id);
  const e=new EmbedBuilder();const files=art.applyItemArt(e,{id});assert.equal(files.length,1);
  assert.equal(e.data.thumbnail.url,`attachment://item-${id}.png`);
  assert.equal(fs.readFileSync(files[0].attachment).subarray(1,4).toString(),'PNG');
 }
});
test('external art overrides bundled fallback; unknown IDs never create unsafe attachments',()=>{
 const e=new EmbedBuilder();assert.deepEqual(art.applyItemArt(e,{id:'short_bow',image_url:'https://example.com/bow.png'}),[]);assert.equal(e.data.thumbnail.url,'https://example.com/bow.png');
 for(const id of ['../../secret','unregistered_hammer','unknown_item'])assert.deepEqual(art.applyItemArt(new EmbedBuilder(),{id}),[]);
});
test('info item sends selected wooden bow and tools as Discord attachments',async()=>{
 for(const id of art.IDS.filter(id=>id!=='reginarium_sword')){
  const m=h.fakeMessage('ART_VIEW');let payload;m.reply=async p=>{payload=p;};
  await commands.get('info').execute(m,['item',id]);
  assert.equal(payload.files[0].name,`item-${id}.png`);assert.equal(payload.embeds[0].data.thumbnail.url,`attachment://item-${id}.png`);
 }
});

test('every shop tool has bundled artwork',()=>{
 const rows=db.prepare("SELECT i.id FROM items i JOIN shop s ON s.item_id=i.id WHERE i.type='tool' OR i.weapon_type IN ('pickaxe','fishing_rod') ORDER BY i.id").all();
 assert.equal(rows.length,21);
 assert.deepEqual(rows.filter(r=>!art.IDS.includes(r.id)).map(r=>r.id),[]);
 assert.equal(new Set(art.IDS).size,art.IDS.length);
});

test('custom Reginarium art does not seed the item and works with an existing admin-created item',async()=>{
 assert.equal(db.prepare('SELECT 1 FROM items WHERE id=?').get('reginarium_sword'),undefined);
 db.prepare("INSERT INTO items(id,name,type,tier,atk,min_level,class_req,weapon_type,soulbound,price) VALUES('reginarium_sword','Reginarium','weapon','legendary',10000,40,'melee','sword',1,9999999)").run();
 try {
  const before=db.prepare('SELECT * FROM items WHERE id=?').get('reginarium_sword');
  const m=h.fakeMessage('ART_VIEW');let payload;m.reply=async p=>{payload=p;};
  await commands.get('info').execute(m,['item','reginarium_sword']);
  assert.equal(payload.files[0].name,'item-reginarium_sword.png');
  assert.equal(payload.embeds[0].data.thumbnail.url,'attachment://item-reginarium_sword.png');
  assert.deepEqual(db.prepare('SELECT * FROM items WHERE id=?').get('reginarium_sword'),before);
  assert.equal(db.prepare('SELECT 1 FROM shop WHERE item_id=?').get('reginarium_sword'),undefined);
  const e=new EmbedBuilder();assert.deepEqual(art.applyItemArt(e,{...before,image_url:'https://example.com/custom.png'}),[]);assert.equal(e.data.thumbnail.url,'https://example.com/custom.png');
 } finally { db.prepare('DELETE FROM items WHERE id=?').run('reginarium_sword'); }
});

test('entire eleven-item Dawnwatch line has art without changing equipment sources',()=>{
 const ids=require('../src/game/adventurer_gear').PIECES.map(([suffix])=>'dawnwatch_'+suffix);
 assert.equal(ids.length,11);
 for(const id of ids){
  assert.ok(art.IDS.includes(id));
  assert.ok(db.prepare('SELECT 1 FROM shop WHERE item_id=?').get(id));
  assert.ok(db.prepare('SELECT 1 FROM recipes WHERE output_id=?').get(id));
 }
});

test('complete eleven-item Trailwarden art preserves craft-exclusive sources',()=>{
 const pieces=require('../src/game/adventurer_gear').PIECES;
 assert.equal(pieces.length,11);
 for(const [suffix] of pieces){
  const id='trailwarden_'+suffix;
  assert.ok(art.IDS.includes(id));
  const item=db.prepare('SELECT * FROM items WHERE id=?').get(id);
  assert.equal(item.min_level,12);
  assert.equal(db.prepare('SELECT 1 FROM shop WHERE item_id=?').get(id),undefined);
  assert.ok(db.prepare('SELECT 1 FROM recipes WHERE output_id=?').get(id));
 }
});

test('Emberguard warrior art preserves Lv25 craft-exclusive sources for seven pieces',()=>{
 for(const suffix of ['sword','helm','coat','leggings','boots','gloves','shield']){
  const id='emberguard_'+suffix;
  assert.ok(art.IDS.includes(id));
  assert.equal(db.prepare('SELECT min_level FROM items WHERE id=?').get(id).min_level,25);
  assert.equal(db.prepare('SELECT 1 FROM shop WHERE item_id=?').get(id),undefined);
  assert.ok(db.prepare('SELECT 1 FROM recipes WHERE output_id=?').get(id));
 }
});
