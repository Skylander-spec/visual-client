# Visual Studio artwork

The menu uses the original 1536 × 1024 PNG at `launcher/src/renderer/src/assets/visual-studio.png`.
The four cells run left to right, then top to bottom. They represent HUD, style, sword, and effects.
The launcher, Java resources and native client share the same source.

Generated with the built-in Imagegen tool (`image_gen.imagegen`).

## Generation prompt

Use case: stylized-concept. Asset type: a single original four-cell illustrated texture atlas for a voxel game's in-game customization menu. Landscape 1536 by 1024. The canvas is divided EXACTLY in half horizontally and vertically: a precise 2 by 2 grid. All four edge-to-edge rectangular cells are the same size, each with a separate background. No grid lines, no borders, no gutters. Absolutely no text anywhere. No characters, no logos or game branding.
Style of all cells: beautifully art-directed miniature voxel dioramas, chunky faceted forms, sharp silhouette and pixel clusters, cinematic rim light, tactile detail, deep shadows, dramatic clouds, a few stray glowing square sparks, strong value contrast, slight atmospheric depth. Each single collectible item floats large and centered in its own cell, generous safe margin around it, readable even tiny. Highest quality modern game art.
Top left: a gilded brass explorer's compass medallion with a mint needle, levitating above a breathtaking emerald alpine valley with a turquoise river in luminous early morning.
Top right: an elegant wide traditional conical straw sun hat with an amber woven bamboo texture, tied with a scarlet band and one gently curved red tassel, floating in front of glowing peach clouds and an orange autumn maple valley at sunset.
Bottom left: an original broad, finely stepped, icy cyan crystal sword with a completely unique dark silver and gold ornate hilt. Oriented diagonally from lower left to upper right through the center, a pale blue energy trail around it, over a dramatic midnight blue glacier mountain range.
Bottom right: a brilliant four-point radiant star impact, fragments of violet crystals, violet forked lightning downward onto a distant floating rock island, concentric expanding magenta soundwaves and spark trails, against a dark plum storm sky. 
Make all motifs well centered in each quadrant. Preserve exact grid. No interface furniture. No typography or lettering.

## Summit

The full-bleed title art lives at `launcher/src/renderer/src/assets/visual-summit.png` (1672 × 941). The in-game title screen adds its own foliage motion, starlight, camera drift, type and controls during rendering. Generated using the built-in Imagegen tool (`image_gen.imagegen`).

### Generation prompt

Use case: stylized-concept. A single masterfully art-directed widescreen 16:9 background painting for an original high end voxel adventure game's main menu. Full bleed landscape. No text, no writing, no logos, no interface, no people, no frame. One single scene.
On the RIGHT at 70% x stands a beautiful Japanese red pagoda with layered upturned dark tiled roofs and warm lanterns glowing like honey, in an oversized pale peach and rose cherry grove, built on a steep dramatic stepped blocky mountain island rising from a sea of clouds. A tiny trail of lamps climbs the rocks to an elegant vermilion torii gate near the pagoda. A low luminous, pale golden disk of the rising sun behind to the right of that tower, just above the distant layered mountains. Lavender clouds and long apricot streaks. Wisps of fog, a few peach petals caught in the wind. A serene blue and lavender mountain valley below in receding hazy layers, an inviting winding ribbon of light reflected on a tiny distant lake. A near silhouette of chunky stone outcrops and grassy ridge along the lower edge. Big canopy of luminous coral blossoms partly frames the top right corner.
Leave the entire left 42 percent of the picture dark indigo with peaceful clean negative space for us to later place a title. On the far left edge hints of a dark silhouetted overhanging ancient pine tree on the near cliff. The sky on the left has a few tiny stars. Left side stays low contrast with NO focal subjects. Composition must be asymmetrical, skyline goes down in the middle. 
A gorgeous high fidelity voxel world made from small stepped cuboids. Rich atmospheric perspective with clearly shaped blocky clouds. The feeling of a premium raytraced sandbox game with hand placed pixel detail and studio key art polish. Volumetric light, deep violet shadows, bright coral highlights, crisp with depth of field, quiet and sophisticated, never photographic. No characters or known game assets. Extremely readable amazing silhouette. No letters, no watermark.

## Crystal dragon loading screen

The original art in [visual-loading.png](../rust-engine/art/visual-loading.png)
is a 1672 × 941 PNG made with the built-in Imagegen tool. The Rust client
adds its own lettering, keyboard tips, lighting and animated progress display.
The first frame uses a small atlas that also works before the game assets load.

### Generation prompt

Create one original full-bleed widescreen 16:9 digital key art backdrop for a voxel adventure game's loading screen. No typography or UI in the image. All artwork is original. The scene is a serene midnight-blue mountain pass in a vast world of beautifully crafted small cuboids, shimmering with luminous cyan crystals, indigo distant peaks, thin lavender mist layered over pine forests and a winding river reflecting the last streaks of an apricot and pink sunset. Crisp premium game illustration with richly varied hand-placed square pixel clusters, strong atmosphere and dramatic rim light, deep violet shadows, a few very subtle faraway stars.
The hero is a charming original little crystal dragon resting atop a rocky cliff on the RIGHT third at x=72%, y=51%, its silhouette clear against the luminous warm horizon. It sits like a cat, with four small sturdy paws and a curled tail, two elegant folded crystalline wings, small angular ears, translucent blue crystal horns and spikes catching the light. The little dragon gazes to the left over the world in an expressive three-quarter profile with a single luminous warm eye visible. Its dark petrol-blue scales are made from stepped geometric facets with glowing turquoise edges. Adorable but majestic. Frame it with a few clusters of glowing, translucent stepped cyan crystal spires and a small amber lantern on the right, with a couple of distant warm windows in the valley. Keep the hero within the inner 80% of the image.
Composition for a left-aligned menu overlay: entire LEFT 45% low contrast, very dark cool night blue negative space with subtle silhouettes of nearby overhanging fir branches and layers of hazy mountains, no bright light sources on that side. Keep the lower fifth especially dark. The luminous sky, detail and focal point belong to the right half. No people, no recognizable characters or existing game assets, no words, no logo, no overlay, no progress bar, no borders or watermark. One immersive environment, high polish, very sharp and detailed, no photographic textures.

## Shared menu graphics, motion and sound

The UI atlas contains original vector pictograms, a blade illustration, masks and glyphs. It uses [Manrope](https://fonts.google.com/specimen/Manrope) under the SIL Open Font License. See `launcher/src/shared/art/Manrope-OFL.txt`. To regenerate it, use JDK 21, the [Manrope variable font](https://github.com/google/fonts/tree/main/ofl/manrope) and fontTools. From the launcher folder run

```sh
python -m fontTools.varLib.instancer Manrope.ttf wght=620 -o UI.ttf
python -m fontTools.varLib.instancer Manrope.ttf wght=800 -o Heavy.ttf
java scripts/BuildStudioFace.java UI.ttf Heavy.ttf src/shared/art
node scripts/bake-visual-motion.mjs
python scripts/bake-visual-sounds.py
```

The audio authoring script uses numpy and soundfile. These tools are only used to author bundled resources. Neither a font service nor a sound or particle pack is needed during play.

Each VFX1 track has a tick count and a quad count. Each of its (ticks + 1) frames uses the same topology with 12 signed big-endian fixed-point coordinates per quad (4096 units per block) and a 32-bit ARGB color. RGB zero takes the player's tint. Both engines interpolate vertex positions and alpha using the render fraction. All clips are local. There are no commands or scripts in the data.

## Play modes

The original two-scene atlas is at `launcher/src/renderer/src/assets/visual-modes.png` (1254 × 1254). The upper half is the waterfall cottage, the lower half the floating citadel. Both renderers sample the image directly. Generated with the built-in Imagegen tool (`image_gen.imagegen`).

### Generation prompt

Use case: stylized-concept. A single square 1536 by 1536 game art atlas containing exactly TWO ultra-wide equal-height landscape illustrations, stacked vertically, one on the top half and the other on the bottom half. Hard cut precisely at y=50%. Each image extends to all edges of its own 2:1 rectangle without margin, no strokes, no trim. Both are original exquisite hand-painted 3D voxel environments for an atmospheric adventure game menu, lively, saturated, charming premium game splash art. Strong simple silhouettes, subtle texture, small cubes visible but no pixelated filters, gorgeous cinematic color separation and atmospheric perspective. IMPORTANT: pure artwork, no graphic design or interface, no lettering or text or emblems or border. No human figures, no existing game assets or recognizable characters. Artwork fills the whole canvas.
TOP HALF ONLY, the singleplayer forest. Inviting little timber A-frame cottage with terracotta orange sloping stepped roofs, lit window and stone chimney in the sunlight, placed slightly right of center, pines, bright lime grassy terraces covered in tiny buttercups, waterfall falling into a turquoise river, bright blue sky and fluffy blocky clouds, soaring snowy mountains in background. Warm apricot sunlight, tiny sparkles, sunbeams through leaves. Cozy joyful feeling. Visual focus is a close clear iconic cabin and a waterfall. No other buildings. 
BOTTOM HALF ONLY, the multiplayer citadel. A grand group of striking fantastical pale stone towers with very steep violet crystalline slate spires and luminous golden windows on a floating island, a dark arched stone bridge leads toward it, two smaller floating islands and little suspended lanterns, wisps of pink clouds, an expansive periwinkle purple twilight sky with tiny stars and luminous warm peach horizon. Dramatic golden rim lighting, magical epic feeling, read as a gathering place. Visual focus is a large castle, framed against sky, center slightly right. No cabin.
Compose both independent scenes so their subjects sit close to the horizontal and vertical center of their own landscape. Rich shadowed lower corners, bright sky. Do not mix the two landscapes. No gaps or gradient between the halves, no typography.
