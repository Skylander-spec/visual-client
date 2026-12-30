# Visual Rust engine

Base: horizon-rust/horizon v0.2.97, commit a3acb5f0d2f59d2d5ff21a5aa000809ba1e35e2f.
The MIT copyright notice is retained in UPSTREAM-LICENSE.txt.

The final layer `visual-blood.patch` adds [Visual Blood](../docs/BLOOD.md).
The regular Rust profile keeps the Rust path. Blood profiles select a checked
native library compiled from `../blood-engine` at build time. The two profiles
share the game executable, resource preparation and save format. The launcher
keeps their instance directories separate.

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

## Visual Client 1.10.6

The launcher builds the native client from the revision above. The supported
package targets are Windows x64 and macOS arm64. Three more patches follow
the 1.10.5 studio patch in this order.

1. `visual-brand.patch` sets the title, icon, product metadata and Windows
   taskbar ID from the launcher. The game checks the ID after registration.
   The license, protocol identifiers, existing profile paths and pack formats
   retain their upstream names for attribution and compatibility.
2. `visual-prepare.patch` builds the preparation helper. The build script
   obtains the pinned exporter archive or reads `VISUAL_EXPORTER_ARCHIVE`
   from disk. It verifies the SHA-256 digest and each exporter class.
   Only the exporter inputs, locally built binaries and Visual resources are
   packaged. The launcher checks for existing prepared resources before
   using Java 25 for preparation. Gameplay runs in the native executable.
3. `visual-loading.patch` wires [the loading renderer](src/visual_loading.rs)
   into bootstrap, resource loads, world entry, server connections, dimension
   changes and saves. A minimal atlas holds [the artwork](art/visual-loading.png)
   and text until the full HUD is ready. Stage percentages follow the loader's
   checkpoints. An animated segment indicates work without a measured total.
   Labels are in `visual-settings.json` for German and Russian, with English
   as the fallback. No extra mod or asset download is needed for this UI.

From `launcher/`, run `npm run build:rust` before packaging. The build checks
the patch sequence on a temporary copy. Use `VISUAL_RUST_SOURCE` to point to
a separate checkout if an older development tree has diverged.
The local integration command below captures six loading phases per language
for the German and Russian test profiles using the offscreen GPU renderer.
It writes PNGs into the printed temporary test directory. These tests use a
local server and do not verify authentication on public servers.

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
