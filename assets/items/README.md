# Item art — voxel/pixel style

AI-generated individual inventory icons, dark background, using the selected
Wooden Bow as visual reference. `short_bow.png` is the exact user-selected image,
not a regeneration. The current live catalog calls this starter wooden bow
`short_bow` (Short Bow); obsolete `bow_wood` is not recreated. Bundled via `src/game/item_art.js` in `%info item <id>` and
its slash equivalent. HTTPS administrator artwork remains the override. Shop
list pages remain compact text, with item IDs for inspecting individual art.
No economy, stats, sources or requirements modified.

## Completed this batch
- Wooden Bow: short_bow
- All six pickaxes: pick_wood/copper/iron/silver/gold/mithril
- Four rods: rod_wood/bamboo/iron/silver

## Remaining shop tools (generation limit reached at 10 new images)
- rod_gold, rod_mithril
- basket_reed, basket_bamboo, basket_moon
- knife_kitchen, knife_steel, knife_master
- hammer_tinker, hammer_iron, hammer_master

Shop coverage audited against seeded items JOIN shop: 21 tools, 10 illustrated,
11 pending. Do not mark the full set complete until those files are generated
and registered with attachment tests. No placeholder images assigned to them.
