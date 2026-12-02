// Bundled inventory art. Explicit catalog prevents arbitrary attachment paths.
const path = require('node:path');
const IDS = Object.freeze(['short_bow','pick_wood','pick_copper','pick_iron','pick_silver','pick_gold','pick_mithril','rod_wood','rod_bamboo','rod_iron','rod_silver','rod_gold','rod_mithril','basket_reed','basket_bamboo','basket_moon','knife_kitchen','knife_steel','knife_master','hammer_tinker','hammer_iron','hammer_master','reginarium_sword','wood_sword','apprentice_wand','dawnwatch_sword','dawnwatch_helm','dawnwatch_coat','dawnwatch_leggings','dawnwatch_boots','dawnwatch_gloves','dawnwatch_shield','dawnwatch_wand','dawnwatch_focus','dawnwatch_bow','dawnwatch_quiver','trailwarden_sword','trailwarden_helm','trailwarden_coat','trailwarden_leggings','trailwarden_boots','trailwarden_gloves','trailwarden_shield','trailwarden_wand','trailwarden_focus','trailwarden_bow','trailwarden_quiver','emberguard_sword','emberguard_helm','emberguard_coat','emberguard_leggings','emberguard_boots','emberguard_gloves','emberguard_shield']);
function applyItemArt(embed,item) {
  if (!item) return [];
  // Preserve administrator-provided external artwork.
  if (item.image_url?.startsWith('https://')) { embed.setThumbnail(item.image_url); return []; }
  if (!IDS.includes(item.id)) return [];
  const name=`item-${item.id}.png`;
  embed.setThumbnail(`attachment://${name}`);
  return [{attachment:path.join(__dirname,'../../assets/items',`${item.id}.png`),name}];
}
module.exports={IDS,applyItemArt};
