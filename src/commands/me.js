const { EmbedBuilder } = require('discord.js');
const { getPlayer, getEffectiveStats, xpToNext } = require('../game/player');
const { getItem } = require('../game/items');
const { classInfo, getClassData } = require('../game/classes');
const { SLOTS, SLOT_ORDER, getEquipped, getTotalBonus } = require('../game/slots');
const pets = require('../game/pets');
const guilds = require('../game/guilds');

// Lấy emoji ngắn cho mỗi slot (chỉ icon, không có chữ)
const SLOT_EMOJI = {
  weapon: '🗡️', offhand: '🛡️',
  head: '⛑️', chest: '👕', legs: '👖', feet: '👢', hands: '🧤',
  ring1: '💍', ring2: '💍', necklace: '📿', special: '✨',
  pet: '🐾',
};

module.exports = {
  name: 'me',
  aliases: ['profile', 'tt', 'nv'],
  description: 'Xem thông tin nhân vật',
  async execute(msg, args = []) {
    const prefix = require('../game/prefix').getPrefix();
    const p = getPlayer(msg.author.id);
    if (!p) return msg.reply(`❌ Bạn chưa có nhân vật. Gõ \`${prefix}start\` để tạo!`);

    if (args.length) return require('../game/gold_sink_commands').cosmetics(msg, args);
    const look = require('../game/gold_sinks').appearance(msg.author.id);
    const eff = getEffectiveStats(p);
    // Truyền player để áp hệ số giáp theo class (xem classes.js).
    const bonus = getTotalBonus(msg.author.id, p);
    const equipped = getEquipped(msg.author.id);
    const need = xpToNext(p.level);
    const cls = p.primary_class ? classInfo(p.primary_class) : null;
    const data = getClassData(p);
    const unlockedClasses = Object.keys(data);
    const classLine = cls
      ? `${cls.name}${unlockedClasses.length > 1 ? ` *(+${unlockedClasses.length - 1} class khác)*` : ''}`
      : `❓ *Chưa chọn — dùng* \`${prefix}class pick\``;

    // ===== Active pet =====
    const activePet = pets.getActivePet(msg.author.id);

    // ===== Compact gear list =====
    const gearParts = [];
    let equippedCount = 0;
    for (const slotId of SLOT_ORDER) {
      const emoji = SLOT_EMOJI[slotId] || '◽';
      if (slotId === 'pet') {
        // Active pet hiện ở đây
        if (activePet) {
          gearParts.push(`${emoji} ${activePet.icon} ${activePet.name}`);
          equippedCount++;
        } else {
          gearParts.push(`${emoji} \`—\``);
        }
        continue;
      }
      const itemId = equipped[slotId];
      if (itemId) {
        const it = getItem(itemId);
        gearParts.push(`${emoji} ${it?.name?.replace(/^[^\s]+\s/, '') || itemId}`);
        equippedCount++;
      } else {
        gearParts.push(`${emoji} \`—\``);
      }
    }
    const totalSlots = SLOT_ORDER.length;
    const gearStr = gearParts.join(' • ');

    const myGuild = guilds.getPlayerGuild(msg.author.id);
    const titleName = myGuild ? `📜 [${myGuild.tag}] ${p.name}` : `📜 ${p.name}`;
    const guildLine = myGuild
      ? `🏰 \`[${myGuild.tag}]\` **${myGuild.name}** Lv.${myGuild.level}`
      : null;

    const embed = new EmbedBuilder()
      .setColor(look.color?.color || cls?.color || 0x5865F2)
      .setTitle(titleName)
      .setAuthor({ name: look.title?.name || 'Nhà thám hiểm' })
      .setDescription(
        `🎭 **${cls ? cls.name : 'Chưa chọn class'}** • Lv. **${p.level}** (${p.xp}/${need} XP)` +
        (guildLine ? `\n${guildLine}` : '')
      )
      .addFields(
        { name: '❤️ HP',    value: `${eff.hp}/${eff.max_hp}`, inline: true },
        { name: '⚔️ ATK',   value: `**${eff.atk}** *(+${bonus.atk})*`, inline: true },
        { name: '🛡️ DEF',   value: `**${eff.def}** *(+${bonus.def})*`, inline: true },
        { name: '💰 Vàng',  value: `${p.gold}`, inline: true },
        { name: '🎯 Slot',  value: `${equippedCount}/${totalSlots}`, inline: true },
        { name: bonus.heal > 0 ? '❤️ Hồi/trận' : '\u200B', value: bonus.heal > 0 ? `+${bonus.heal}` : '\u200B', inline: true },
        { name: '💼 Trang bị', value: gearStr },
      )
      .setFooter({ text: `${prefix}gear xem chi tiết • ${prefix}inv xem túi đồ` });

    const achievementTitle = require('../game/achievements').getPlayerStats(msg.author.id).current_title;
    if (achievementTitle) embed.addFields({ name: '🎖️ Danh hiệu thành tựu', value: achievementTitle.slice(0, 256) });
    const auraState = require('../game/aura').get(msg.author.id);
    if (auraState?.active_stat) embed.addFields({ name: '✨ Aura', value: require('./aura').describe(auraState) });
    const evolution = require('../game/evolution');
    const choices = require('../db/database').prepare('SELECT domain,root,branch FROM evolution_choices WHERE user_id=? ORDER BY domain,root').all(p.user_id);
    embed.addFields({ name: '🌿 Tiến hóa', value: choices.map(r => `${r.root}: **${evolution.definition(r.domain,r.root)?.branches[r.branch]?.name || r.branch}**${r.domain === 'class' && r.root === p.primary_class ? ' ✅' : ''}`).join('\n').slice(0,1024) || `Chưa chọn nhánh · ${prefix}evolve help` });
    const coop = require('../game/contracts').getService().act(p.user_id, 'profile');
    embed.addFields({ name: '🤝 Thành tích hợp tác', value: `${coop.merit} công trạng · ${coop.completed} hợp đồng · ${coop.badge}` });
    const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
    const eventFiles = require('../game/seasonal_display').apply(embed,p.user_id);
    return msg.reply({ embeds: [embed], files:eventFiles, components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`inspect:gear:${p.user_id}`).setLabel('👕 Xem trước trang bị').setStyle(ButtonStyle.Secondary))] });
  },
};
