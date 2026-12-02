# Item art — voxel/pixel style

AI-generated individual inventory icons, dark background, using the selected
Wooden Bow as visual reference. `short_bow.png` is the exact user-selected image,
not a regeneration. The current live catalog calls this starter wooden bow
`short_bow` (Short Bow); obsolete `bow_wood` is not recreated. Bundled via `src/game/item_art.js` in `%info item <id>` and
its slash equivalent. HTTPS administrator artwork remains the override. Shop
list pages remain compact text, with item IDs for inspecting individual art.
No economy, stats, sources or requirements modified.

## Completed
- Wooden Bow: short_bow (original selected image unchanged)
- All six pickaxes: pick_wood/copper/iron/silver/gold/mithril
- All six rods: rod_wood/bamboo/iron/silver/gold/mithril
- All three baskets: basket_reed/bamboo/moon
- All three kitchen knives: knife_kitchen/steel/master
- All three smith hammers: hammer_tinker/iron/master

Shop coverage audited against seeded items JOIN shop: all 21 tools illustrated,
plus the original approved Wooden Bow (22 bundled icons total).
`test/item_art.test.js` checks complete shop-tool coverage and Discord attachments
for every registered item. No placeholders or pending shop tools.

## Custom server-created item

`reginarium_sword.png`: user-selected pixel/voxel legendary sword, black lost-ore
blade with cyan crystal veins. Registered by exact ID for existing Discord-admin
created items. No item seeding, stat modification, shop/drop/recipe source added.
This brings the art catalog to 23 icons (22 seeded shop items plus this custom ID).
Existing HTTPS image_url overrides the local art as usual.

## Starter combat weapons

`wood_sword.png` and `apprentice_wand.png` are standalone reference-guided voxel
icons, completing the three starter class weapons with the approved Short Bow.
Catalog now has 25 images (21 shop tools, 3 starter weapons, 1 custom Reginarium).
Other combat weapons/armor remain pending future art batches, not placeholders.

## Dawnwatch warrior kit — complete seven-piece art batch

- dawnwatch_sword, dawnwatch_shield
- dawnwatch_helm, dawnwatch_coat, dawnwatch_leggings, dawnwatch_boots, dawnwatch_gloves

Cohesive beginner watchman palette: brown leather, cream cloth, copper trim and
small amber accents. Individual standalone pixel/voxel icons guided by the
approved bow. Light armor stays light armor; this is artwork, not a new item set
bonus or class restriction. All existing prices/stats/shop/recipe sources remain.

Art catalog: 32 icons total. This completes the warrior loadout's seven pieces,
not the entire 11-item Dawnwatch line: wand/bow/focus/quiver remain for the next
class-specific batch, followed by Trailwarden/Emberguard in later batches.
