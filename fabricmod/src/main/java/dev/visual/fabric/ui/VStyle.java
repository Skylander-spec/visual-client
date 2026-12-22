package dev.visual.fabric.ui;

import net.minecraft.client.gui.DrawContext;

/**
 * Farben des Visual-Studios auch für ältere Detailseiten und Dialoge.
 * Größen und Abstände der ursprünglichen Oberfläche nach OneLauncher
 * (GPL-3.0, siehe assets/visualsfabric/ico/ATTRIBUTION.md).
 */
public final class VStyle {
    // ── Flächen ──────────────────────────────────────────────────────────
    /** Abdunklung hinter einem Panel (page_overlay). */
    public static int BG;
    /** Grundfläche der Seite. */
    public static int PAGE;
    /** Angehobene Fläche, z. B. Seitenleiste (page_elevated). */
    public static int PANEL;
    /** Bauteil-Hintergrund (component_bg). */
    public static int CARD;
    public static int CARD_HOVER;
    public static int CARD_PRESSED;
    public static int CARD_DISABLED;

    // ── Ränder: sehr schwaches Weiß, keine gezeichneten Linien ───────────
    public static int BORDER;
    public static int BORDER_HI;
    public static final int BORDER_PRESSED = 0x26FFFFFF;

    // ── Schrift ──────────────────────────────────────────────────────────
    public static int TEXT;
    public static int TEXT_DIM;
    public static int TEXT_FAINT;

    // ── Knopfmasse, aus button.rs size_layout() ──────────────────
    /** Klein: Polster 4/8, Radius 6, Schrift 12. */
    public static final int R_KLEIN = 6;
    public static final int P_KLEIN_Y = 4, P_KLEIN_X = 8, S_KLEIN = 12;
    /** Mittel — das Standardmass der Knoepfe: Polster 6/12, Radius 8, Schrift 14. */
    public static final int R_MITTEL = 8;
    public static final int P_MITTEL_Y = 6, P_MITTEL_X = 12, S_MITTEL = 14;
    /** Gross: Polster 8/32, Radius 10, Schrift 18. */
    public static final int R_GROSS = 10;
    public static final int P_GROSS_Y = 8, P_GROSS_X = 32, S_GROSS = 18;
    /** Reiner Symbolknopf: 32x32, Polster 6, Radius 8. */
    public static final int ICON_KANTE = 32, R_ICON = 8, P_ICON = 6;
    /** Rahmenbreite: bei ihnen durchgehend 1. */
    public static final int RAHMEN = 1;

    // ── Seitenmasse, aus theme/mod.rs ────────────────────────────
    /** NAVBAR_HEIGHT_PX — Hoehe der Kopfleiste. */
    public static final int KOPFLEISTE = 80;
    /** HOME_PADDING_PX — Polster der Startseite. */
    public static final int SEITENPOLSTER = 48;

    // ── Marke und Zustände ───────────────────────────────────────────────
    public static int ACCENT;
    public static int ACCENT_HOVER;
    public static int ACCENT_PRESSED;
    public static int ACCENT_DIM;
    public static int ACCENT_BG;
    public static int DANGER;
    public static final int DANGER_HOVER = 0xFFFA6365;
    public static int OK;
    /** Kaum sichtbarer Schleier für Hover-Zustände (ghost_overlay). */
    public static final int GHOST = 0x0CFFFFFF;
    public static final int GHOST_HOVER = 0x1AFFFFFF;

    /*
     * Eckradien als Skala, wie in OneConfigs In-Game-Oberfläche. Jede runde
     * Fläche greift eine Stufe ab, statt eine eigene Zahl zu erfinden — so
     * wirken verschachtelte Formen wie eine Familie.
     */
    /** Kästchen, Schieberegler-Knopf, Farbfeld. */
    public static final int R_XS = 6;
    /** Knöpfe, Chips, Listeneinträge. */
    public static final int R_SMALL = 8;
    /** Einstellungszeilen und Karten. */
    public static final int R_CARD = 16;
    /** Fenster, Klappmenüs, alles was gepolsterten Inhalt umschließt. */
    public static final int R_PANEL = 20;

    private VStyle() {
    }

    /**
     * Radius einer eingebetteten Fläche, damit beide Rundungen gleichmäßig
     * bleiben: innen = außen − Abstand, nach unten auf null begrenzt. Ohne
     * diese Regel kneift die Rundung an der Diagonale.
     */
    public static int concentric(int aussen, int abstand) {
        return Math.max(0, aussen - abstand);
    }

    /**
     * Rechteck mit runden Ecken. Minecrafts DrawContext kann nur Kanten
     * füllen, also wird zeilenweise gezeichnet: für jede Zeile der Ecke
     * ergibt der Kreissatz, wie weit sie eingerückt gehört.
     */
    public static void roundRect(DrawContext ctx, int x, int y, int w, int h, int r, int color) {
        if (r <= 0 || w < 2 * r || h < 2 * r) {
            ctx.fill(x, y, x + w, y + h, color);
            return;
        }
        ctx.fill(x, y + r, x + w, y + h - r, color);
        for (int i = 0; i < r; i++) {
            double dy = r - i - 0.5;
            int inset = r - (int) Math.round(Math.sqrt(r * r - dy * dy));
            ctx.fill(x + inset, y + i, x + w - inset, y + i + 1, color);
            ctx.fill(x + inset, y + h - i - 1, x + w - inset, y + h - i, color);
        }
    }

    /** Rahmen (1px) um einen Bereich — für rechteckige Flächen. */
    public static void border(DrawContext ctx, int x, int y, int w, int h, int color) {
        ctx.drawHorizontalLine(x, x + w - 1, y, color);
        ctx.drawHorizontalLine(x, x + w - 1, y + h - 1, color);
        ctx.drawVerticalLine(x, y, y + h - 1, color);
        ctx.drawVerticalLine(x + w - 1, y, y + h - 1, color);
    }

    /**
     * Haarlinien-Rahmen um ein rundes Rechteck. Gezeichnet wird als etwas
     * größeres Rechteck darunter — billiger als ein echter Umriss und bei
     * einem Pixel Stärke nicht zu unterscheiden.
     */
    public static void roundOutline(DrawContext ctx, int x, int y, int w, int h, int r, int color) {
        roundRect(ctx, x - 1, y - 1, w + 2, h + 2, r + 1, color);
    }

    /** Weicher Schlagschatten aus mehreren blassen Schichten. */
    public static void shadow(DrawContext ctx, int x, int y, int w, int h, int r) {
        for (int i = 4; i >= 1; i--) {
            roundRect(ctx, x - i, y - i + 2, w + 2 * i, h + 2 * i, r + i, ((0x0C - i) << 24));
        }
    }

    /** Haupt-Panel: angehobene Fläche mit Haarlinie und Schatten. */
    public static void panel(DrawContext ctx, int x, int y, int w, int h) {
        shadow(ctx, x, y, w, h, R_PANEL);
        roundOutline(ctx, x, y, w, h, R_PANEL, BORDER);
        roundRect(ctx, x, y, w, h, R_PANEL, PANEL);
    }

    /** Karte/Zeile innerhalb eines Panels. */
    public static void card(DrawContext ctx, int x, int y, int w, int h, boolean hovered) {
        roundOutline(ctx, x, y, w, h, R_CARD, hovered ? BORDER_HI : BORDER);
        roundRect(ctx, x, y, w, h, R_CARD, hovered ? CARD_HOVER : CARD);
    }

    /** Waagerechte Trennlinie zwischen Zeilen. */
    public static void separator(DrawContext ctx, int x, int y, int w) {
        ctx.fill(x, y, x + w, y + 1, BORDER);
    }

    /** Schalter als Pille mit wanderndem Knopf. */
    public static void toggle(DrawContext ctx, int x, int y, int w, int h, boolean on) {
        roundRect(ctx, x, y, w, h, h / 2, on ? ACCENT : GHOST_HOVER);
        int knob = h - 4;
        int kx = on ? x + w - knob - 2 : x + 2;
        roundRect(ctx, kx, y + 2, knob, knob, knob / 2, 0xFFFFFFFF);
    }

    /**
     * Ein Knopf im Stil des Clients — dieselbe Form, die auch unsere eigenen
     * Bildschirme benutzen. Minecrafts Knoepfe werden damit uebermalt, damit
     * Optionen, Mehrspieler und Welt-Auswahl nicht wie ein Fremdkoerper
     * zwischen unseren Seiten stehen.
     */
    public static void knopf(DrawContext ctx, int x, int y, int w, int h,
                             boolean hover, boolean aktiv) {
        int rand = !aktiv ? BORDER : hover ? BORDER_HI : BORDER;
        int fuellung = !aktiv ? 0x66141A20 : hover ? 0xB344343C : 0x991A2229;
        roundOutline(ctx, x, y, w, h, R_SMALL, rand);
        roundRect(ctx, x, y, w, h, R_SMALL, fuellung);
        if (aktiv && hover) {
            // schmaler Akzentstrich unten, wie bei den Reitern im Menue
            int b = Math.min(w - 12, 24);
            roundRect(ctx, x + (w - b) / 2, y + h - 3, b, 2, 1, ACCENT);
        }
    }
    // Secondary dialogs use the same live palette as the quick menu.
    static { refreshPalette(); }
    static void refreshPalette() {
        boolean on = LauncherLook.enabled();
        BG = on ? 0xc4101018 : 0xC414131D;
        PAGE = on ? 0xff101018 : 0xFF14131D;
        PANEL = on ? 0xff171721 : 0xFF1B1A26;
        CARD = on ? 0xff20202d : 0xFF252431;
        CARD_HOVER = on ? 0xff2a293a : 0xFF332E3C;
        CARD_PRESSED = on ? 0xff383849 : 0xFF44343C;
        CARD_DISABLED = on ? 0xff171721 : 0xFF15141C;
        BORDER = on ? 0x1bd7d7ff : 0x0CFFFFFF;
        BORDER_HI = on ? 0x36d7d7ff : 0x19FFFFFF;
        TEXT = on ? 0xfff7f6fb : 0xFFFFF6F4;
        TEXT_DIM = on ? 0xffb6b5c7 : 0xFFB6B2C4;
        TEXT_FAINT = on ? 0xff9291a7 : 0xFF858298;
        ACCENT = on ? LauncherLook.accent() : 0xFFFF936B;
        ACCENT_HOVER = on ? LauncherLook.bright() : 0xFFFFB18A;
        ACCENT_PRESSED = on ? LauncherLook.bright() : 0xFFE6785A;
        ACCENT_DIM = on ? LauncherLook.tint(150) : 0xFF693C38;
        ACCENT_BG = on ? LauncherLook.tint(47) : 0x33FF936B;
        DANGER = on ? 0xffff8e9f : 0xFFFF817C;
        OK = on ? 0xff84e2b8 : 0xFF49CBA4;
    }
}
