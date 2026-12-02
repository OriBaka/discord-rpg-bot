const {test,before}=require('node:test');const assert=require('node:assert/strict');const h=require('./harness');let db,player,cmds,preview;
before(()=>{h.quiet();db=require('../src/db/database');player=require('../src/game/player');cmds=h.loadCommands();preview=require('../src/game/gear_preview');h.loud();});
function user(id){player.createPlayer(id,id);return id;}
function interaction(id,customId){const replies=[];return {user:{id},customId,replies,deferReply:async()=>{},reply:async p=>replies.push(p),editReply:async p=>replies.push(p)};}
test('shop pages include only visible item detail buttons, preserving pagination/filter controls',async()=>{
 const id=user('VIS_SHOP'),m=h.fakeMessage(id);let out;m.reply=async p=>out=p;await cmds.get('shop').execute(m,['tool']);
 const buttons=out.components.flatMap(r=>r.components).map(b=>b.data);const details=buttons.filter(b=>b.custom_id?.startsWith('inspect:item:'));
 assert.equal(details.length,8);assert.ok(out.components.length<=5);
 for(const b of details){const item=b.custom_id.split(':')[4];assert.match(out.embeds[0].data.description,new RegExp(item));const i=interaction(id,b.custom_id);await require('../src/buttons').handle(i);assert.ok(i.replies[0].embeds);}
 assert.ok(buttons.some(b=>b.custom_id?.startsWith('page:')));
});
test('inspection is owner checked and revalidates shop membership without purchasing',async()=>{
 const id=user('VIS_OWNER'),before=player.getPlayer(id);const i=interaction('OTHER',`inspect:item:${id}:shop:wood_sword`);await preview.handle(i);assert.equal(i.replies[0].ephemeral,true);
 const stale=interaction(id,`inspect:item:${id}:shop:not_for_sale`);await preview.handle(stale);assert.match(stale.replies[0],/không còn bán/);
 assert.deepEqual(player.getPlayer(id),before);
});
test('gear gallery handles empty slots and renders current equipment art without mutation',async()=>{
 const id=user('VIS_GEAR');assert.equal(preview.render(id).components.length,0);
 const slots=require('../src/game/slots');slots.setEquipped(id,'weapon','wood_sword');const before=slots.getEquipped(id),p=player.getPlayer(id);
 const payload=preview.render(id);assert.equal(payload.files[0].name,'item-wood_sword.png');assert.match(payload.embeds[0].data.description,/Wood/);
 const button=payload.components[0].components[0].data.custom_id;const i=interaction(id,button);await preview.handle(i);assert.equal(i.replies[0].files[0].name,'item-wood_sword.png');
 assert.deepEqual(slots.getEquipped(id),before);assert.deepEqual(player.getPlayer(id),p);
 slots.setEquipped(id,'weapon',null);const stale=interaction(id,button);await preview.handle(stale);assert.match(stale.replies[0],/không còn mặc/);
});
test('me displays permanent branches and cooperation summary and opens owner-only gallery',async()=>{
 const id=user('VIS_PROFILE');db.prepare('INSERT INTO evolution_choices VALUES(?,?,?,?,?)').run(id,'class','magic','hexer',Date.now());
 const m=h.fakeMessage(id);let out;m.reply=async p=>out=p;await cmds.get('me').execute(m,[]);
 assert.ok(out.embeds[0].data.fields.some(f=>f.name==='🌿 Tiến hóa'&&f.value.includes('Chú Thuật Sư')));
 assert.ok(out.embeds[0].data.fields.some(f=>f.name==='🤝 Thành tích hợp tác'));
 const i=interaction(id,out.components[0].components[0].data.custom_id);await preview.handle(i);assert.match(i.replies[0].embeds[0].data.title,/Xem trước/);
 const gear=h.fakeMessage(id);gear.reply=async p=>out=p;await cmds.get('gear').execute(gear,['preview']);assert.ok(out.embeds);
 const def=require('../src/slash/definitions').definitions.find(d=>d.data.name==='gear');assert.deepEqual(def.handler.extractArgs({options:{getBoolean:()=>true}}),['preview']);
});
