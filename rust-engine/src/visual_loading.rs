// Visual Client's loading screen. Rendering uses only HUD quads. No file
// access, texture uploads or game tick is required to animate a frame.
use crate::{
    hud::{HudAtlas, HudBatch, rgba},
    level_loading::Reason,
    studio_art::{Canvas, PAPER, width},
    visual_label_for as label,
};
use std::sync::OnceLock;
use std::time::Instant;

pub(crate) const ARTWORK: &[u8] = include_bytes!("../art/visual-loading.png");
const SKY: u32 = 0xfffbe485;
const PEACH: u32 = 0xff8ab2ff;

#[derive(Clone, Copy)]
pub enum Page<'a> {
    Boot,
    Progress(&'a str, f32),
    Connection(&'a str, bool),
    Terrain(Reason, f32),
}

impl<'a> Page<'a> {
    fn status(self) -> (&'a str, usize, Option<f32>) {
        match self {
            Self::Boot => ("Starting game", 12, None),
            Self::Connection(_, true) => ("Loading terrain", 2, None),
            Self::Connection(status, false) => (clean(status), 2, None),
            Self::Terrain(reason, t) => (
                if reason == Reason::Other {
                    "Loading terrain"
                } else {
                    "Crossing the portal"
                },
                1,
                Some(t),
            ),
            Self::Progress(line, t) => {
                let key = clean(line);
                let icon = match key {
                    "Saving world" => 17,
                    "Opening world" | "Cancelling world" | "Loading terrain" => 1,
                    "Loading recipes" | "Loading items" => 19,
                    "Loading biomes" => 21,
                    _ => 26,
                };
                // Opening, cancelling and some saves have no measured progress.
                let known = t.is_finite()
                    && t > 0.0
                    && !matches!(key, "Opening world" | "Cancelling world");
                (key, icon, known.then_some(t))
            }
        }
    }
}

fn clean(s: &str) -> &str {
    s.trim_end_matches(['.', '…'])
}

/// Preserve the dragon's silhouette when the viewport is very wide or tall.
fn crop(aspect: f32, iw: f32, ih: f32) -> [f32; 4] {
    let w = iw.min(ih * aspect);
    let h = ih.min(iw / aspect);
    [(iw - w) * 0.82, (ih - h) * 0.41, w, h]
}

fn backdrop(p: &mut Canvas<'_>, w: f32, h: f32, t: f32, compact: bool) {
    let art = &p.a.sprites["visual/loading"];
    let (iw, ih) = (art.w as f32, art.h as f32);
    let [u, v, sw, sh] = crop(w / h, iw, ih);
    p.tex("visual/loading", 0., 0., w, h, u, v, sw, sh, u32::MAX);
    // Light follows the actual points of the lantern and the crystal tips.
    let project = |x: f32, y: f32| ((iw * x - u) * w / sw, (ih * y - v) * h / sh);
    let (x, y) = project(0.9, 0.528);
    let flicker = 0.5 + 0.28 * (2.5 * t).sin() + 0.22 * (4.6 * t).cos();
    p.glow(
        x,
        y,
        (0.067 + 0.022 * flicker) * h,
        rgba(255, 164, 71, (48. + 48. * flicker) as u8),
    );
    for (i, (sx, sy)) in [
        (0.856, 0.187),
        (0.918, 0.722),
        (0.731, 0.234),
        (0.625, 0.531),
        (0.785, 0.3),
    ]
    .into_iter()
    .enumerate()
    {
        let (x, y) = project(sx, sy);
        let flash = (t * 1.17 + i as f32 * 2.4).sin().max(0.).powi(10);
        if flash > 0.04 {
            let d = 13. + flash * 12.;
            p.glow(x, y, d * 1.7, rgba(71, 223, 255, (flash * 66.) as u8));
            p.face(
                x - d * 0.5,
                y - d * 0.5,
                d,
                d,
                86.,
                512.,
                64.,
                68.,
                rgba(216, 251, 255, (flash * 220.) as u8),
            );
        }
    }
    // Small sparks rise at unequal speeds. Each fades at both ends of its path.
    for i in 0..34 {
        let k = i as f32;
        let life = (k * 0.716 + t * (0.035 + (i % 5) as f32 * 0.006)).fract();
        let x = w * ((k * 0.382).fract() + 0.012 * (k + t * 0.37).sin());
        let y = h * (1.0 - life);
        let a = (std::f32::consts::PI * life).sin() * (0.78 + 0.22 * (2.0 * t + k).sin());
        let tint = if i % 3 == 0 { PEACH } else { SKY };
        let r = 1.0 + (i % 4) as f32 * 0.45;
        p.glow(x, y, r * 6., tint & 0x00ffffff | (((a * 54.) as u32) << 24));
        p.disc(x, y, r, tint & 0x00ffffff | (((a * 184.) as u32) << 24));
    }
    if !compact {
        p.face(0., 0., w * 0.65, h, 144., 384., 64., 64., 0x910e0603);
    }
    p.face(
        0.,
        h * (if compact { 0.32 } else { 0.75 }),
        w,
        h * (if compact { 0.68 } else { 0.25 }),
        208.,
        384.,
        64.,
        64.,
        if compact { 0xff160b05 } else { 0xc5140b05 },
    );
}

fn meter(p: &mut Canvas<'_>, x: f32, y: f32, w: f32, t: f32, progress: Option<f32>) {
    p.round(x, y, w, 7., 3.5, 0x33ffffff);
    let (left, span) = match progress {
        Some(f) => (x, w * f),
        None => {
            let d = w * 0.23;
            (x + (w - d) * (0.5 - 0.5 * (2.4 * t).cos()), d)
        }
    };
    if span < 1.0 {
        return;
    }
    let start = p.b.vertices.len();
    p.round(left, y, span, 7., 3.5, SKY);
    for v in &mut p.b.vertices[start..] {
        let f = ((v.pos[0] / p.k - left) / span).clamp(0., 1.);
        v.color = if crate::visual_look::enabled() {
            let from = crate::visual_look::color(crate::studio_art::ACCENT).to_le_bytes();
            let to = crate::visual_look::color(crate::studio_art::HOT).to_le_bytes();
            let mix = |i: usize| (from[i] as f32 * (1. - f) + to[i] as f32 * f) as u8;
            rgba(mix(0), mix(1), mix(2), 255)
        } else {
            rgba((112. + 124. * f) as u8, (198. + 54. * f) as u8, 255, 255)
        };
    }
    let head = if progress.is_some() {
        left + span
    } else {
        left + span * 0.5
    };
    let glow = 0.5 + 0.5 * (t * 3.1).sin();
    p.glow(head, y + 3.5, 22. + 8. * glow, 0x84ffdb78);
    p.disc(head, y + 3.5, 4.7 + glow, 0xfffdfbf4);
}

fn key_hint(p: &mut Canvas<'_>, lang: &str, x: f32, y: f32, t: f32) {
    let (key, tip) = match ((t / 9.) as usize) % 3 {
        0 => ("Right Shift", "Open quick menu in game"),
        1 => ("B", "Set a waypoint"),
        _ => ("C", "Zoom in game"),
    };
    let key = label(lang, key);
    let kw = (width(key, 17.) + 26.).max(40.);
    p.round(x, y - 18., kw, 36., 9., 0x385c4c48);
    p.center(key, x + kw * 0.5, y, 17., SKY);
    p.text(label(lang, tip), x + kw + 14., y, 17., 0xffefe1d9);
}

pub fn draw(batch: &mut HudBatch, atlas: &HudAtlas, lang: &str, page: Page<'_>) -> bool {
    static ORIGIN: OnceLock<Instant> = OnceLock::new();
    let t = ORIGIN.get_or_init(Instant::now).elapsed().as_secs_f32();
    draw_at(batch, atlas, lang, page, t)
}

fn draw_at(batch: &mut HudBatch, atlas: &HudAtlas, lang: &str, page: Page<'_>, t: f32) -> bool {
    if !atlas.sprites.contains_key("visual/loading")
        || !atlas.sprites.contains_key("visual/face")
        || batch.width < 1.
        || batch.height < 1.
    {
        return false;
    }
    let compact = batch.width / batch.height < 1.12;
    let k = if compact {
        batch.width / 670.
    } else {
        (batch.height / 800.).min(batch.width / 1190.)
    };
    let (w, h) = (batch.width / k, batch.height / k);
    let mut p = Canvas {
        a: atlas,
        b: batch,
        ox: 0.,
        oy: 0.,
        k,
    };
    let t = if crate::visual_look::motion() { t } else { 0. };
    if crate::visual_look::enabled() && atlas.sprites.contains_key("visual/launcher") {
        p.image(0., 0., w, h, t);
        p.rect(0., 0., w, h, 0x52181010);
        p.face(0., 0., w * 0.8, h, 144., 384., 64., 64., 0xdb181010);
        p.face(0., h * 0.45, w, h * 0.55, 208., 384., 64., 64., 0xd0181010);
    } else {
        backdrop(&mut p, w, h, t, compact);
    }
    let (x, y) = if compact {
        (56., h - 247.)
    } else {
        ((w * 0.071).min(186.), h * 0.5 - 105.)
    };
    let max_w = if compact {
        w - x * 2.
    } else {
        (w * 0.37).clamp(435., 550.)
    };
    let (key, icon, progress) = page.status();
    let progress = progress.filter(|f| f.is_finite()).map(|f| f.clamp(0., 1.));
    let caption = label(lang, key);
    p.glow(x + 43., y + 40., 134., 0x205ed1ff);
    p.icon(0, x - 12., y - 6., 109., PEACH);
    p.face(x + 94., y + 12., 274., 68., 403., 384., 400., 99., PAPER);
    p.rect(x + 2., y + 102., 91., 1.5, 0x829faeab);
    p.rect(x + 277., y + 102., 91., 1.5, 0x829faeab);
    p.center("C   L   I   E   N   T", x + 185., y + 102., 19., 0xffece6db);
    let baseline = y + 175.;
    let reserve = if progress.is_some() { 119. } else { 42. };
    let size = 23. * ((max_w - reserve) / width(caption, 23.).max(1.)).min(1.);
    p.icon(icon, x - 2., baseline - 15., 30., SKY);
    p.text(caption, x + 39., baseline, size, PAPER);
    if let Some(f) = progress {
        let n = (f * 100.).round() as u32;
        p.right(&format!("{n}%"), x + max_w, baseline, 22., SKY);
    }
    meter(&mut p, x, baseline + 30., max_w, t, progress);
    if !compact {
        key_hint(&mut p, lang, x, h - 60., t);
        let version = format!("Rust   /   {}   /   Beta", horizon_core::VANILLA_VERSION);
        p.right(&version, w - x, h - 60., 17., 0xfff5e1d3);
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn frame_fits_small_wide_and_portrait_windows_in_all_languages() {
        let atlas = HudAtlas::visual_boot().unwrap();
        assert_eq!(atlas.pixels.len() as u32, atlas.width * atlas.height * 4);
        assert!(atlas.sprites.contains_key("visual/face"));
        assert!(atlas.sprites.contains_key("visual/loading"));
        assert_eq!(atlas.sprites.len(), 3); // artwork, UI type, white texel
        for size in [
            [320, 240],
            [1920, 1080],
            [3440, 1440],
            [610, 780],
            [460, 460],
        ] {
            let ar = size[0] as f32 / size[1] as f32;
            let [u, v, w, h] = crop(ar, 1672., 941.);
            assert!((w / h - ar).abs() < 0.001);
            assert!(u >= 0. && v >= 0. && u + w <= 1672.01 && v + h <= 941.01);
            // The dragon's eye stays in the picture.
            assert!((u..u + w).contains(&1134.) && (v..v + h).contains(&325.));
            for lang in ["de_de", "en_us", "ru_ru"] {
                for page in [
                    Page::Boot,
                    Page::Progress("Loading items", 6. / 9.),
                    Page::Progress("Saving world...", 0.5),
                    Page::Connection("Joining world...", false),
                    Page::Terrain(Reason::Other, 0.82),
                    Page::Terrain(Reason::NetherPortal, 1.),
                ] {
                    let mut b = HudBatch::new(size);
                    assert!(draw_at(&mut b, &atlas, lang, page, 3.2));
                    assert!(b.vertices.len() > 250 && b.vertices.len() < 2400);
                    assert!(
                        b.vertices
                            .iter()
                            .all(|v| v.pos.iter().all(|p| p.is_finite())
                                && v.uv.iter().all(|p| (0.0..=1.0).contains(p)))
                    );
                    assert_eq!(b.vertices[0].pos, [0., 0.]);
                    // The atlas is laid out in scaled coordinates. Division by
                    // the UI scale and multiplication back can round by one ULP.
                    let [right, bottom] = b.vertices[2].pos;
                    assert!((right - b.width).abs() <= b.width * f32::EPSILON);
                    assert!((bottom - b.height).abs() <= b.height * f32::EPSILON);
                }
            }
        }
    }

    #[test]
    fn resource_stages_and_connection_use_different_progress() {
        let stage = Page::Progress("Loading items", 6. / 9.).status();
        assert_eq!(label("de_de", stage.0), "Gegenstände werden geladen");
        assert_eq!(label("ru_ru", stage.0), "Загрузка предметов");
        assert_eq!(label("en_us", stage.0), "Loading items");
        assert_eq!(stage.2, Some(6. / 9.));
        assert_eq!(Page::Progress("Opening world", 0.).status().2, None);
        assert_eq!(Page::Connection("Joining world...", false).status().2, None);
        assert_eq!(
            Page::Connection("Connecting...", true).status().0,
            "Loading terrain"
        );
        assert_eq!(
            label("de_de", Page::Progress("Saving world...", 0.25).status().0),
            "Welt wird gespeichert"
        );
    }

    #[test]
    fn static_stage_animates_without_changing_reported_progress() {
        let atlas = HudAtlas::visual_boot().unwrap();
        let mut a = HudBatch::new([1280, 720]);
        let mut b = HudBatch::new([1280, 720]);
        let page = Page::Progress("Loading items", 6. / 9.);
        draw_at(&mut a, &atlas, "de_de", page, 0.);
        draw_at(&mut b, &atlas, "de_de", page, 0.6);
        assert!(
            a.vertices
                .iter()
                .zip(&b.vertices)
                .any(|(a, b)| a.pos != b.pos || a.color != b.color)
        );
        assert_eq!(page.status().2, Some(6. / 9.));
    }
}
