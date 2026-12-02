const {test,before}=require('node:test');const assert=require('node:assert/strict');const h=require('./harness');let db,t,commands;
before(()=>{h.quiet();db=require('../src/db/database');t=require('../src/game/training');commands=h.loadCommands();h.loud();});
test('all six branches and three targets start with standardized borrowed skill snapshots',()=>{
 const trees=require('../src/game/evolution').TREES.class;
 for(const [cls,tree]of Object.entries(trees))for(const branch of Object.values(tree.branches))for(const target of Object.keys(t.TARGETS)){
  const s=t.start('TRAIN_ALL',cls,branch.id,target);assert.equal(s.battle.atk_a,100);assert.equal(s.battle.hp_a,1200);assert.ok(JSON.parse(s.battle.skills_a).includes(branch.skill));assert.equal(JSON.parse(s.battle.skills_a).length,4);
 }
 assert.ok(t.start('U','__proto__','x').error);assert.ok(t.start('U','magic','hexer','unknown').error);
});
test('shared turn engine enforces cooldown/energy/skills and processes combo, DoT and enemy reply',()=>{
 let s=t.start('TRAIN_TURNS','magic','elementalist');s=t.step('TRAIN_TURNS','fireball');assert.equal(s.turns,1);assert.ok(s.battle.hp_b<1800);assert.ok(s.battle.hp_a<1200);assert.ok(JSON.parse(s.battle.buffs_b).burn);
 s=t.step('TRAIN_TURNS','elemental_weave');assert.equal(s.turns,2);assert.equal(JSON.parse(s.battle.buffs_b).burn,undefined);
 const version=s.version;assert.ok(t.step('TRAIN_TURNS','elemental_weave').error);assert.equal(t.read('TRAIN_TURNS').version,version);
 assert.ok(t.step('TRAIN_TURNS','meteor').error);assert.ok(t.step('TRAIN_TURNS','roar').error);assert.ok(t.step('TRAIN_TURNS','flee').error);
});
test('sandbox remains isolated from all real player/progression/loadout/battle state',()=>{
 const player=require('../src/game/player'),u='TRAIN_REAL';player.createPlayer(u,u);player.updatePlayer(u,{primary_class:'melee'});
 const tables=['players','inventory','battles','skill_loadouts','evolution_choices','evolution_progress','evolution_trials','coop_rewards','player_stats'];
 const snap=()=>tables.map(table=>JSON.stringify(db.prepare(`SELECT * FROM ${table}`).all()));const before=snap();
 t.start(u,'magic','hexer','striker');for(let i=0;i<40&&t.read(u).status==='active';i++)t.step(u,'attack');assert.notEqual(t.read(u).status,'active');assert.deepEqual(snap(),before);
 assert.equal(require('../src/game/evolution').choice(u,'class','magic'),null);
});
test('stale token/version and expired sessions cannot advance; stop/start replace safely',()=>{
 const s=t.start('TRAIN_STALE','melee','guardian','armor',1000);
 const next=t.step('TRAIN_STALE','attack',s.token,s.version,2000);assert.equal(next.version,1);
 assert.ok(t.step('TRAIN_STALE','attack',s.token,s.version,2000).error);
 assert.ok(t.step('TRAIN_STALE','attack',next.token,next.version,1801000).error);assert.equal(t.read('TRAIN_STALE',1801000).status,'expired');
 const fresh=t.start('TRAIN_STALE','ranged','hunter','armor',2000);assert.notEqual(fresh.token,s.token);assert.ok(t.step('TRAIN_STALE','attack',s.token,0,2001).error);
 assert.equal(t.step('TRAIN_STALE','stop',fresh.token,0,2001).status,'stopped');assert.ok(t.step('TRAIN_STALE','attack',undefined,undefined,2002).error);
});
test('30-turn cap and victory summaries are terminal and cannot be replayed',()=>{
 let s=t.start('TRAIN_LIMIT','magic','hexer','endurance');
 // defensive turns keep actor alive; choose heal when useful/available.
 for(let i=0;i<30&&s.status==='active';i++){const cd=JSON.parse(s.battle.cooldowns_a);s=t.step('TRAIN_LIMIT',s.battle.hp_a<1000&&!cd.heal&&s.battle.energy_a>=25?'heal':'defend');}
 assert.equal(s.status,'limit');assert.equal(s.turns,30);assert.ok(s.healed>0);assert.ok(t.step('TRAIN_LIMIT','attack').error);
 s=t.start('TRAIN_WIN','ranged','sharpshooter','striker');for(let i=0;i<30&&s.status==='active';i++)s=t.step('TRAIN_WIN','attack');assert.notEqual(s.status,'active');assert.ok(s.damage>0);assert.ok(s.taken>0);
});
test('buttons owner-check, reject repeated clicks and command/slash display session',async()=>{
 const u='TRAIN_UI';let out;const m=h.fakeMessage(u);m.reply=async p=>out=p;await commands.get('train').execute(m,['start','magic','hexer','armor']);assert.ok(out.components.length);
 const customId=out.components[0].components[0].data.custom_id;const replies=[];
 const i={customId,user:{id:'OTHER'},reply:async p=>replies.push(p),deferUpdate:async()=>{},editReply:async p=>replies.push(p),followUp:async p=>replies.push(p)};
 await require('../src/buttons').handle(i);assert.equal(replies[0].ephemeral,true);assert.equal(t.read(u).turns,0);
 i.user.id=u;await require('../src/buttons').handle(i);assert.equal(t.read(u).turns,1);await require('../src/buttons').handle(i);assert.equal(t.read(u).turns,1);assert.match(replies.at(-1).content,/cũ/);
 const def=require('../src/slash/definitions').definitions.find(x=>x.data.name==='train');assert.deepEqual(def.handler.extractArgs({options:{getString:()=> 'start melee guardian'}}),['start','melee','guardian']);
});
test('training persists through actual process restart without registering a real battle',()=>{
 const s=t.start('TRAIN_RESTART','magic','hexer');const {execFileSync}=require('node:child_process');
 execFileSync(process.execPath,['-e',`const db=require('./src/db/database');const t=require('./src/game/training');if(t.read('TRAIN_RESTART').token!==process.argv[1])process.exit(2);if(t.step('TRAIN_RESTART','attack').turns!==1)process.exit(3);db.close();`,s.token],{cwd:h.ROOT,env:process.env});assert.equal(t.read('TRAIN_RESTART').turns,1);
});
test('two processes clicking same turn advance only once',async()=>{
 const s=t.start('TRAIN_RACE','melee','guardian');const {execFile}=require('node:child_process');
 const script=`const db=require('./src/db/database');const t=require('./src/game/training');const r=t.step('TRAIN_RACE','attack',process.argv[1],0);if(r.error&&!/cũ/.test(r.error))throw Error(r.error);db.close();`;
 const child=()=>new Promise((resolve,reject)=>execFile(process.execPath,['-e',script,s.token],{cwd:h.ROOT,env:process.env},e=>e?reject(e):resolve()));await Promise.all([child(),child()]);assert.equal(t.read('TRAIN_RACE').turns,1);assert.equal(t.read('TRAIN_RACE').version,1);
});
