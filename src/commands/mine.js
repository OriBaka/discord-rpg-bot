const { EmbedBuilder } = require('discord.js');
const { getPlayer, addItem } = require('../game/player');
const { getItem } = require('../game/items');
const jobs = require('../game/jobs');
const gz = require('../game/gather_zones');
const { tierInfo } = require('../game/tiers');
const settings = require('../game/settings');
const farmEvents = require('../game/farm_events');
const jobTools = require('../game/job_tools');
const jobBuffs = require('../game/job_buffs');

const JOB = 'mining';

// Resolve cooldown: override cd_mining_<zone> > cd_mining > zone.cooldown_ms
function resolveMineCd(zone) {
  const override = settings.getCdOverride('mining', zone.id) ?? settings.getCdOverride('mining');
  return override ?? zone.cooldown_ms;
}

// Check tool: player phải có ít nhất 1 pickaxe trong inventory
function hasTool(userId, weaponType) {
  const db = require('../db/database');
  return db.prepare(`
    SELECT i.id, i.name, i.tier, i.min_level FROM inventory inv
    JOIN items i ON i.id = inv.item_id
    WHERE inv.user_id=? AND i.weapon_type=? AND inv.qty > 0
  `).all(userId, weaponType);
}

function formatTime(ms) {
  const s = Math.ceil(ms / 1000);
  if (s < 60) return `${s}s`;
  return `${Math.floor(s/60)}m ${s%60}s`;
}

module.exports = {
  name: 'mine',
  aliases: ['mining', 'dao'],
  description: 'Đào mỏ. !mine, !mine list, !mine <zone>',
  async execute(msg, args) {
    const prefix = require('../game/prefix').getPrefix();
    const p = getPlayer(msg.author.id);
    if (!p) return msg.reply(`❌ Gõ \`${prefix}start\` để tạo nhân vật trước.`);

    const sub = (args[0] || '').toLowerCase();
    const job = jobs.getJob(msg.author.id, JOB);

    // ===== list zones =====
    if (sub === 'list' || sub === 'zones' || sub === 'l') {
      const zones = gz.getZonesByJob(JOB);
      const lines = zones.map(z => {
        const locked = job.level < z.min_job_level ? ' 🔒' : '';
        const drops = gz.getDrops(z.id);
        const dropList = drops.map(d => {
          const it = getItem(d.item_id);
          return `${it?.name || d.item_id} (${Math.round(d.chance*100)}%)`;
        }).slice(0, 4).join(', ');
        return `${z.icon} **${z.name}** \`${z.id}\` — Lv.${z.min_job_level}+${locked}\n   *${z.desc}*\n   📦 ${dropList}${drops.length > 4 ? '...' : ''}`;
      });
      const embed = new EmbedBuilder().setColor(0x95A5A6)
        .setTitle(`⛏️ Mining Zones (Lv.${job.level})`)
        .setDescription(lines.join('\n\n'))
        .setFooter({ text: `${prefix}mine <zone_id> để đào • XP: ${job.xp}/${jobs.xpToNext(job.level)}` });
      return msg.reply({ embeds: [embed] });
    }

    // ===== mine (action) =====
    // Default zone = lowest available
    let zoneId = sub;
    if (!zoneId) {
      const zones = gz.getZonesByJob(JOB).filter(z => job.level >= z.min_job_level);
      if (zones.length === 0) {
        return msg.reply(`❌ Không có mỏ nào phù hợp với Lv.${job.level}.`);
      }
      // Pick highest available zone
      zoneId = zones[zones.length - 1].id;
    }

    const zone = gz.getZone(zoneId);
    if (!zone || zone.job_type !== JOB) return msg.reply(`❌ Zone \`${zoneId}\` không tồn tại.`);
    if (job.level < zone.min_job_level) {
      return msg.reply(`🔒 Khu vực **${zone.name}** yêu cầu Mining Lv.${zone.min_job_level} (bạn Lv.${job.level}).`);
    }

    // Check tool: cần pickaxe
    const picks = hasTool(msg.author.id, 'pickaxe');
    if (picks.length === 0) {
      return msg.reply(`⛏️ Bạn cần **Pickaxe** để đào! Mua ở shop (\`${require('../game/prefix').getPrefix()}shop\`).`);
    }
    // Chỉ dùng pickaxe mà player đủ LV
    const usable = picks.filter(pk => (pk.min_level || 0) <= job.level);
    if (usable.length === 0) {
      // Có pickaxe nhưng thiếu lv → báo pickaxe thấp nhất cần
      const lowest = picks.sort((a, b) => (a.min_level || 0) - (b.min_level || 0))[0];
      return msg.reply(`🔒 Pickaxe của bạn (**${lowest.name}**) cần Mining Lv.**${lowest.min_level}** để dùng (nghề Lv.${job.level}). Mua pickaxe thấp hơn ở shop.`);
    }
    // Display the exact tool used by the shared bonus calculation. Tier alone
    // cannot distinguish wooden/copper, iron/silver, or gold/mithril tools.
    const tb = jobBuffs.bonus(msg.author.id, JOB, job.level);
    const bestPick = tb.tool || usable[0];
    const toolStat = tb.tool || { drop_bonus: 0, qty_bonus: 0 };
    const lockedTool = picks.filter(t => (t.min_level || 0) > job.level)
      .sort((a, b) => a.min_level - b.min_level)[0];
    const lockedText = lockedTool ? `\n🔒 ${lockedTool.name} cần cấp nghề Mining ${lockedTool.min_level} (bạn Lv.${job.level}), chưa dùng được.` : '';
    const mult = tb.qtyMult;
    const dropMult = tb.dropMult;

    // Check cooldown
    const cdMs = resolveMineCd(zone);
    const remain = jobs.getCooldownRemaining(msg.author.id, JOB, cdMs);
    if (remain > 0) {
      return msg.reply(`⏳ Còn **${formatTime(remain)}** nữa mới đào tiếp được.`);
    }

    // Set cooldown & roll drops
    jobs.setCooldown(msg.author.id, JOB);
    const drops = gz.rollDrops(zoneId, { chanceMult: dropMult });

    // --- Cơ chế vui (chuỗi / mạch khoáng / kho báu) ---
    // Chuỗi chỉ tăng khi TRÚNG, đứt khi TRƯỢT — nếu không nó là buff vĩnh viễn.
    const hit = drops.length > 0;
    const streakRes = hit
      ? farmEvents.bumpStreak(msg.author.id, JOB)
      : farmEvents.resetStreak(msg.author.id, JOB);
    const streak = streakRes.streak;
    // Chạm mốc là ăn ngay lần đó — phản hồi tức thì, không phải chờ lần sau.
    const sMult = farmEvents.streakMult(streak);
    const vein = farmEvents.rollVein();
    const treasure = farmEvents.rollTreasure(zoneId);

    let bonusText = '';
    const effMult = mult * sMult * (vein ? 2 : 1);

    // Apply tool + streak + vein bonus qty
    for (const d of drops) {
      d.qty = Math.max(1, Math.round(d.qty * effMult));
    }

    if (vein && hit) bonusText += '\n💎 **Mạch khoáng giàu!** Số lượng ×2';
    if (!hit) {
      bonusText += streakRes.streak === 0 && streakRes.best > 0
        ? `\n💔 Trượt — chuỗi đứt (kỷ lục: **${streakRes.best}**)`
        : '';
    } else {
      const sLabel = farmEvents.streakLabel(streak);
      if (sLabel) bonusText += `\n${sLabel} — chuỗi **${streak}** (×${sMult} số lượng)`;
      else if (streak >= 2) bonusText += `\n🔥 Chuỗi **${streak}**`;
    }

    // --- Apply drops ---
    // Đếm tổng nguyên liệu nhận được để cộng tiến độ quest 'gather'
    let gatherQty = 0;
    let dropText = '';
    if (drops.length === 0 && !treasure) {
      dropText = '*Không tìm thấy gì...*';
    } else {
      for (const d of drops) {
        if (tb.extraChance > 0 && Math.random() < tb.extraChance) d.qty++;
        addItem(msg.author.id, d.item_id, d.qty);
        gatherQty += d.qty;
        const it = getItem(d.item_id);
        const t = tierInfo(it?.tier || 'common');
        dropText += `${t.emoji} +${d.qty}× ${it?.name || d.item_id}\n`;
      }
      // Kho báu hiếm: món đã có nguồn khác, đây chỉ là đường tắt may mắn
      if (treasure) {
        addItem(msg.author.id, treasure.item_id, treasure.qty);
        const tit = getItem(treasure.item_id);
        const tt = tierInfo(tit?.tier || 'common');
        dropText += `\n${tt.emoji} ✨ **KHO BÁU!** +${treasure.qty}× ${tit?.name || treasure.item_id}`;
      }
    }
    dropText += bonusText;

    // Quest 'gather': tính theo SỐ NGUYÊN LIỆU, không phải số lần bấm lệnh
    require('../game/quests').onGather(msg.author.id, JOB, gatherQty);

    // Add XP
    const xpResult = jobs.addJobXp(msg.author.id, JOB, zone.base_xp,
      { client: msg.client, guildId: msg.guild?.id });
    let lvlText = '';
    if (xpResult.levelsGained.length > 0) {
      lvlText = `\n\n🎉 **Mining Lv.UP!** Đạt Lv.${xpResult.level}`;
    }
    // Thành tựu nghề mở đúng lúc lên cấp — hiện ngay trong phản hồi, không im lặng
    if (xpResult.achievements && xpResult.achievements.length > 0) {
      lvlText += `\n\n🏆 **Thành tựu mới**: ${xpResult.achievements.map(a => `${a.icon} ${a.name}`).join(', ')}`;
    }

    // Công cụ + thông số hiện trong DESCRIPTION (footer bị Discord thu nhỏ và
    // cắt, mà đây là thông tin người chơi cần thấy để biết mình nên nâng cấp gì)
    let toolText = `\n\n🧰 **${bestPick.name}** — ${jobTools.describe(toolStat)}${lockedText}`;
    if (tb.buff) {
      const left = jobBuffs.consume(msg.author.id, JOB);
      toolText += `\n${jobBuffs.describeActive(tb.buff)}` + (left === 0 ? ' — **vừa hết lượt**' : '');
    }

    if (gatherQty > 0) {
      require('../game/evolution').recordAction(msg, JOB);
      require('../game/seasonal_events').recordAction(msg, JOB);
      const contract = require('../game/contracts').recordAction(msg, JOB);
      if (contract) dropText += `\n🤝 Hợp đồng ${contract.id}: ${contract.progress.reduce((s,p)=>s+p.amount,0)}/40${contract.status==='completed'?' — hoàn thành, công trạng đã ghi!':''}`;
    }

    const embed = new EmbedBuilder().setColor(0x95A5A6)
      .setTitle(`⛏️ Đào tại ${zone.icon} ${zone.name}`)
      .setDescription(dropText + lvlText + toolText)
      .setFooter({ text: `+${xpResult.xpGained} Mining XP • Total Lv.${xpResult.level} (${xpResult.xp}/${xpResult.xpToNext})` });
    const { buildAgainRow } = require('../game/again_button');
    const files = require('../game/gather_art').applyGatherArt(embed, zone);
    return msg.reply({ embeds: [embed], files, components: [buildAgainRow('mine', msg.author.id, args)] });
  },
};
