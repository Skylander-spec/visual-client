package dev.visual.fabric;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;

import java.io.File;
import java.io.FileReader;
import java.io.FileWriter;
import java.io.IOException;

/** Config unter %APPDATA%/.visualclient/visualsfabric.json (launcher-geteilt). */
public class VConfig {
    private static final Gson GSON = new GsonBuilder().setPrettyPrinting().create();
    private static VConfig instance;
    private static final java.util.concurrent.ScheduledExecutorService WRITER =
            java.util.concurrent.Executors.newSingleThreadScheduledExecutor(task -> {
                Thread thread = new Thread(task, "Sky settings writer");
                thread.setDaemon(true);
                return thread;
            });
    private static java.util.concurrent.ScheduledFuture<?> pending;
    private static volatile String latestSnapshot;
    private static final Object WRITE_LOCK = new Object();
    static {
        Runtime.getRuntime().addShutdownHook(new Thread(VConfig::writeLatest, "Sky settings flush"));
    }

    /** Sichtbarkeit eigener Rüstung: Helm, Brust, Hose, Schuhe. */
    public boolean[] armorSelf = {true, true, true, true};
    /** Sichtbarkeit der Rüstung anderer Spieler. */
    public boolean[] armorOthers = {true, true, true, true};

    // The launcher stores the same names in the shared Java settings.
    public int studioStars = 0;
    public int studioSize = 0;
    public int studioHat = 0;
    public int studioTrail = 0;
    public int studioColor = 0;
    public int studioTrailSize = 2;
    public int studioOrbit = 0;
    public int studioSteps = 0;
    public int swordAngle = 0;
    public int swordSize = 100;
    public int swordX = 0;
    public int swordY = 0;
    public int swordTilt = 0;
    public int swordSwing = 0;
    public int nearMode = 0;
    public int nearRadius = 48;
    public int nearLimit = 3;
    public int nearCorner = 1;
    public int nearDetail = 1;
    public int nearFilter = 0;
    public int motionMenu = 2;
    public int motionSpeed = 100;
    public int motionColor = 2;
    public int motionGlow = 70;
    public int motionScale = 100;
    public int motionEcho = 0;
    public int worldGrade = 0;
    public int worldStrength = 70;
    public int worldAura = 0;
    public int worldHotbar = 1;
    public int worldGlide = 1;
    public int worldStatus = 2;
    public int studioHit = 0;
    public int studioKill = 0;
    public int studioHitSound = 0;
    public int studioKillSound = 0;
    public int studioVolume = 50;
    public int studioMarker = 0;

    public boolean crosshair = false;
    public int crosshairColor = 0x22D3EE;
    public boolean keystrokes = false;
    public boolean fps = false;

    // Extras (Ideen aus Lunar/Badlion/NoRisk)
    public boolean radar = false;
    public int radarRange = 64;
    public int radarSize = 46;        // Radius in Pixeln
    public boolean radarNames = false;
    public boolean radarNorthUp = false;
    /** Eigener Startbildschirm statt Minecrafts Auswahl. */
    public boolean customTitle = true;

    /**
     * Die von OneConfig gezeichneten Bildschirme (Start und Cosmetics).
     *
     * Standard an - aber erst, seit sie im Spiel nachgemessen sind:
     * linke Spalte 15,35 Prozent gegen 15,38 Ziel, Mittelspalte 22,70
     * gegen 22,70, erste Knopfreihe bei 50,2 gegen 50,13. Davor waren
     * sie aus, weil ein ungeprueftes Stueck auf dem Startbildschirm den
     * ganzen Client unbenutzbar machen kann. Genau das war einmal
     * passiert. Wer die alten Bildschirme will, schaltet hier ab.
     */
    public boolean composeUi = true;

    /**
     * Minecrafts drehendes Panorama hinter dem Startbildschirm.
     *
     * Standard aus: das Vanilla-Panorama ist genau das, wonach ein
     * eigener Client nicht aussehen soll. Stattdessen zeichnen wir einen
     * eigenen Hintergrund. Wer das Panorama mag, schaltet es hier an.
     */
    public boolean titelPanorama = false;
    /** Minecrafts eigene Knoepfe im Client-Stil zeichnen. */
    public boolean clientMenues = true;
    /** 0 = Kirschblüten, 1 = Bergsee, 2 = Himmelsburg. */
    public int titleScene = 0;
    public int focusBase = 100;
    public int focusVertical = 100;
    public int focusZoom = 100;
    public int focusPrecision = 100;
    public int focusIndicator = 0;
    public int focusCompass = 0;
    public int navTracker = 1;
    public int navKind = 0;
    public int navColor = 0;
    public int navDeath = 0;
    public int navBoundary = 0;
    public int navSpan = 16;

    public boolean fullbright = false;
    public boolean coords = false;
    public boolean cps = false;
    public boolean hitmarker = false;
    /** Zeigt an, wie lange man auf PvP-Servern noch im Kampf steht. */
    /**
     * Der PvP-Countdown ueber der Schnellzugriffsleiste.
     *
     * Stand auf aus, obwohl die Neuigkeiten im Launcher ihn bewerben -
     * er war also fuer niemanden zu sehen, der ihn nicht selbst
     * eingeschaltet hat. Das war kein Verschwinden, sondern ein falscher
     * Standard.
     */
    public boolean combatTimer = false;
    /** Wie lange ein Treffer nachwirkt, in Sekunden - je Server verschieden. */
    public int combatDauer = 15;
    public boolean hitSound = true;
    public boolean damageTint = false;
    public boolean armorHud = false;
    public boolean ping = false;
    /** Frei verschiebbare HUD-Positionen: Element-Schlüssel -> {x, y}. */
    public java.util.Map<String, int[]> hudPos = new java.util.HashMap<>();
    public int timeMode = 0;          // 0 = aus, 1 = Tag, 2 = Sonnenuntergang, 3 = Nacht
    public boolean scoreboardClean = false;
    public float mainHandX = 0f, mainHandY = 0f, mainHandZ = 0f, mainHandScale = 1f;
    public float offHandX = 0f, offHandY = 0f, offHandZ = 0f, offHandScale = 1f;
    public boolean vanillaHudMove = false;
    public boolean menuKey = true;   // Rechts-Shift öffnet das Menü
    public boolean watermark = false;
    public boolean clock = false;
    public boolean compass = false;
    public boolean compassIntercardinal = true;
    public boolean compassDegrees = false;
    public boolean targetHud = false;
    public boolean itemCounter = false;
    public boolean freelook = false;
    public boolean screenShake = false;
    public boolean zoom = true;
    public boolean shoulderCam = false;
    public boolean hitParticles = false;
    public boolean potionHud = false;
    /** Mini-Me: verkleinerte Ausgabe des eigenen Spielers als Begleiter. */
    public boolean miniMe = false;
    public int miniMeArt = 0;        // 0 self, cat, wolf, fox, rabbit, parrot, chicken
    public int miniMePos = 3;        // 0 = Kopf, 1 = linke Schulter, 2 = rechte Schulter, 3 = folgt dir
    /** 1 = Platz einmalig auf "folgt dir" gestellt (1.9.4: der Begleiter laeuft jetzt standardmaessig mit). */
    public int miniMeStand = 0;
    public int miniMeSize = 35;      // Prozent der normalen Größe
    public boolean miniMeSitzt = true;   // sitzt statt zu stehen
    public int miniMeHut = 0;            // 0 = keiner, sonst Index in MiniMe.HUT_NAMEN
    public boolean miniMeFluegel = false;
    public int miniMeFlight = 0;       // 0 automatic, 1 walking, 2 flying
    public int miniMeScarf = 0;        // 0 none, 1 pink, 2 blue, 3 mint
    public int miniMeShoes = 0;        // 0 none, 1 pink, 2 blue, 3 bunny slippers
    public String miniMeSkin = "";       // Name einer PNG im Skin-Ordner, leer = eigener Skin
    public int crosshairStyle = 0;   // 0 = Kreuz, 1 = Punkt, 2 = Kreis
    public int crosshairSize = 5;
    public int crosshairGap = 2;
    public boolean crosshairOutline = true;
    public boolean skyTint = false;
    public int skyColor = 0x1A2A6C;

    public static VConfig get() {
        if (instance == null) load();
        return instance;
    }

    private static File file() {
        String appdata = System.getenv("APPDATA");
        File dir = appdata != null
                ? new File(appdata, ".visualclient")
                : new File(System.getProperty("user.home"), ".visualclient");
        if (!dir.exists()) dir.mkdirs();
        return new File(dir, "visualsfabric.json");
    }

    public static void load() {
        File f = file();
        if (f.exists()) {
            try (FileReader r = new FileReader(f, java.nio.charset.StandardCharsets.UTF_8)) {
                instance = GSON.fromJson(r, VConfig.class);
            } catch (IOException ignored) {
            }
        }
        if (instance == null) instance = new VConfig();
        StudioSettings.sanitize(instance);
        if (instance.miniMeStand < 1) { instance.miniMePos = 3; instance.miniMeStand = 1; }
        save();
    }

    public static synchronized void save() {
        // Snapshot mutable game state here; only disk access runs in the worker.
        latestSnapshot = GSON.toJson(get());
        if (pending != null) pending.cancel(false);
        pending = WRITER.schedule(VConfig::writeLatest, 150, java.util.concurrent.TimeUnit.MILLISECONDS);
    }

    private static void writeLatest() {
        synchronized (WRITE_LOCK) {
            String snapshot = latestSnapshot;
            if (snapshot == null) return;
            java.nio.file.Path temporary = null;
            try {
                var target = file().toPath();
                temporary = java.nio.file.Files.createTempFile(target.getParent(), "visual-settings-", ".tmp");
                java.nio.file.Files.writeString(temporary, snapshot, java.nio.charset.StandardCharsets.UTF_8);
                CosmeticIO.replace(temporary, target);
            } catch (IOException error) {
                System.err.println("[Sky] Settings could not be saved: " + error.getClass().getSimpleName());
            } finally {
                if (temporary != null) try { java.nio.file.Files.deleteIfExists(temporary); } catch (IOException ignored) { }
            }
        }
    }
}
