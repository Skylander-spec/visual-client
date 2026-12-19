# Visual Rust engine

Base: horizon-rust/horizon v0.2.97, commit a3acb5f0d2f59d2d5ff21a5aa000809ba1e35e2f.
The MIT copyright notice is retained in UPSTREAM-LICENSE.txt.

visual-client.patch introduces a separate Cargo feature `visual-client`: Visual
window title, custom title screen layout and main-menu surfaces. It does not
rename upstream crate APIs or alter gameplay/world formats.

Build from the launcher: `node scripts/build-visual-rust.mjs`.
Source checkout and Cargo output stay outside the synchronized project folder.
No Minecraft assets or prepared resources belong in this directory.

This is an initial Visual UI fork, not a full port of Java cosmetics/mods.

## 2026-11-04 Windows validation

Own `visual-client` build compiled and opened successfully. The real window showed
the Visual title screen and V icon. A bounded 6000-frame menu smoke test reported
no error. This does not validate all menus, online servers or long gameplay.

Two single 12-second forest benchmark runs at 1920x1080 on an RTX 5070 Laptop:

| LOD setting | Average FPS | 1% low FPS | Maximum frame time |
| --- | ---: | ---: | ---: |
| 0 | 893.527 | 279.934 | 9.784 ms |
| 256, reduced detail | 866.409 | 172.138 | 123.074 ms |

Both runs exited successfully. These are short, uncontrolled single samples, not
proof of a fully populated 256-chunk horizon or a cost-free view-distance increase.
The ordinary render/simulation distance in both reports was 12 chunks. Existing
profile settings are preserved; 256 LOD chunks is only the new-profile preset.

Visual builds offer LOD steps of 10,000, 100,000 and 1,000,000 chunks.
The final “Unendlich (Weltgrenze)” setting requests 3,750,000 chunks, equivalent
to the width of the standard world border. These settings extend simplified
terrain in local worlds. They do not increase the full-detail or simulation
distance. Integrated GPUs other than Apple still cap the effective range at 128.
New launcher profiles default to 256 LOD chunks.

In Rust, select the bundled Golden Hour pack under Visual Client → Shader Packs.
It uses the native shader loader. Classic Iris/OptiFine-format packs use a separate
loader, so compatibility depends on the programs and features each pack uses.
