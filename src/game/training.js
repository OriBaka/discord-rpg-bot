// Isolated sandbox: never creates battles or calls reward/gameplay hooks.
const {randomBytes}=require('node:crypto');
const db=()=>require('../db/database');
const TARGETS={armor:{name:'Giáp dày',hp:1800,atk:100,def:300},striker:{name:'Đánh mạnh',hp:1400,atk:180,def:80},endurance:{name:'Bền bỉ',hp:2600,atk:80,def:120}};
const BASE={melee:['slash','guard_break','iron_guard'],magic:['fireball','arcane_burst','heal'],ranged:['volley','aimed_shot','evasive_step']};
function migrate(){db().exec('CREATE TABLE IF NOT EXISTS training_sessions(user_id TEXT PRIMARY KEY,token TEXT NOT NULL,version INTEGER NOT NULL,expires INTEGER NOT NULL,state TEXT NOT NULL)');}
function start(user,cls,branch,target='armor',now=Date.now()){
 const tree=require('./evolution').definition('class',cls);
 if(!tree||!Object.hasOwn(tree.branches,branch)||!Object.hasOwn(TARGETS,target))return {error:'Dùng train start <melee|magic|ranged> <nhánh> <armor|striker|endurance>.'};
 const npc=TARGETS[target],b={mode:'pve',is_elite:0,class_a:cls,class_b:'',skills_a:JSON.stringify([...BASE[cls],tree.branches[branch].skill]),skills_b:'[]',hp_a:1200,max_hp_a:1200,atk_a:100,def_a:100,hp_b:npc.hp,max_hp_b:npc.hp,atk_b:npc.atk,def_b:npc.def,energy_a:60,energy_b:60,buffs_a:'{}',buffs_b:'{}',cooldowns_a:'{}',cooldowns_b:'{}',round:0,turn:'a'};
 const s={battle:b,cls,branch,target,status:'active',turns:0,damage:0,taken:0,healed:0,log:['Ván tập mới: không thưởng, không ghi lựa chọn tiến hóa.']};
 const token=randomBytes(5).toString('hex');
 db().prepare('INSERT INTO training_sessions VALUES(?,?,0,?,?) ON CONFLICT(user_id) DO UPDATE SET token=excluded.token,version=0,expires=excluded.expires,state=excluded.state').run(user,token,now+1800000,JSON.stringify(s));
 return read(user,now);
}
function read(user,now=Date.now()){
 const r=db().prepare('SELECT * FROM training_sessions WHERE user_id=?').get(user);if(!r)return {error:'Chưa có ván tập. Dùng train help.'};
 const s=JSON.parse(r.state);if(r.expires<=now&&s.status==='active')s.status='expired';return {...s,token:r.token,version:r.version};
}
function step(user,action,token,version,now=Date.now()){
 return db().transaction(()=>{
  const s=read(user,now);if(s.error)return s;
  if(token!==undefined&&(s.token!==token||s.version!==Number(version)))return {error:'Nút thuộc lượt/ván cũ. Dùng train để xem lượt hiện tại.'};
  if(s.status!=='active')return {error:'Ván tập đã kết thúc/hết hạn. Dùng train để xem tổng kết hoặc train start để thử lại.'};
  if(action==='stop'){s.status='stopped';s.log=['Đã dừng ván tập.'];}
  else{
   if(!['attack','defend',...JSON.parse(s.battle.skills_a)].includes(action))return {error:'Chỉ dùng Attack/Defend hoặc bốn chiêu mượn trong ván này.'};
   const log=[];
   function turn(side,id){
    const b=s.battle,oldA=b.hp_a,oldB=b.hp_b;
    const r=require('./tactical_turn').evaluate(b,side,id);if(r.error)return r;
    Object.assign(b,r.updates);log.push(...r.log);
    s.damage+=Math.max(0,oldB-b.hp_b);s.taken+=Math.max(0,oldA-b.hp_a);s.healed+=Math.max(0,b.hp_a-oldA);
    if(r.winner)s.status=r.winner==='a'?'won':'lost';return r;
   }
   const r=turn('a',action);if(r.error)return r;s.turns++;
   if(s.status==='active')turn('b','attack');
   if(s.status==='active'&&s.turns>=30)s.status='limit';s.log=log;
  }
  const next=s.version+1;delete s.token;delete s.version;
  db().prepare('UPDATE training_sessions SET version=?,state=? WHERE user_id=?').run(next,JSON.stringify(s),user);
  return read(user,now);
 }).immediate();
}
module.exports={TARGETS,migrate,start,read,step};
