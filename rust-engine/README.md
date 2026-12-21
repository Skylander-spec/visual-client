# Visual Rust engine

Base: horizon-rust/horizon v0.2.97, commit a3acb5f0d2f59d2d5ff21a5aa000809ba1e35e2f.
The MIT copyright notice is retained in UPSTREAM-LICENSE.txt.

visual-client.patch introduces a separate Cargo feature `visual-client`: Visual
window title, custom title screen layout and main-menu surfaces. It does not
rename upstream crate APIs or alter gameplay/world formats.

The launcher build applies `visual-skin.patch` after the UI patch. It optionally
passes a 64×64 PNG for the active offline account to the child process through
`VISUAL_LOCAL_SKIN`, using the format `classic:<base64 PNG>` or `slim:<base64 PNG>`.
The renderer loads it once per launch for the local player. The game keeps its
normal fallback when the image is absent or invalid. The smoke report field
`visual_local_skin` checks the player model and its texture in the atlas.

Run `node scripts/build-visual-rust.mjs` from the launcher directory.
Source checkout and Cargo output stay outside the synchronized project folder.
No Minecraft assets or prepared resources belong in this directory.

## Integrated studio in 1.10.5

The third patch, `visual-menu.patch`, implements the Visual title, widget theme,
six-page quick window, mouse gain, local waypoint storage, optional zone outlines,
first-person transforms, custom animation clips, sound triggers, server launch and
a bounded cache for already received terrain. No Horizon app or account is
required. Upstream game code is included under the license above. Java mods do
not run in the native renderer. Standard online servers still verify game ownership.

Run the game through Visual on Windows x64 or Apple Silicon. Use Right Shift
in a world, Tab or Q to switch pages, E or Escape to close, and 1–6 to change
a row. Set a point with B and cycle with left Alt + B. Marked boundaries are
guides only. The client never sends region queries. On recognized ReallyWorld
hosts it accepts explicit labeled block coordinates in a system response to
the player's own region information command for 15 seconds. The indication
is horizontal only and expires after two minutes or a world switch.

For an isolated loopback integration test from the launcher directory run
`node scripts/test-visual-play.mjs <prepared-resources>`. The test needs two
local game processes. Use a disposable project clone and the separate game
source checkout expected by the build script. Do not copy game resources
or player profiles into this repository.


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
