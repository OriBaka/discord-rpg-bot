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
