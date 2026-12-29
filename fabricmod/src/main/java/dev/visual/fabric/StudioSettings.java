package dev.visual.fabric;

import com.google.gson.Gson;
import net.minecraft.client.MinecraftClient;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Objects;

/** The catalogue, numeric limits and all three languages are shared with the launcher. */
public final class StudioSettings {
    private StudioSettings() {}
    public record Item(String key, String[] name, int min, int max, int step, int initial, String unit, String[][] labels) {
        public String format(int value) {
            return labels.length == 0 ? value + unit : text(labels[Math.clamp(value,min,max) - min]);
        }
        int adjust(int value, int direction) {
            if (direction == 0) return initial;
            int n = value + step * direction;
            if (labels.length != 0) {
                if (n > max) return min;
                if (n < min) return max;
            }
            return Math.clamp(n,min,max);
        }
    }
    public record Preset(String[] name, int[] values) {}
    public record Module(int tab,int page,int[] slots,int on,String[] name,String[] hint,String tags) {}
    public record Page(String[] title, String[] description, Item[] items, Preset[] presets, Module[] modules) {}
    public static final Page[] PAGES = load();
    private static Page[] load() {
        try (var stream = new InputStreamReader(Objects.requireNonNull(StudioSettings.class
                .getResourceAsStream("/assets/visualsfabric/studio-catalog.json")),StandardCharsets.UTF_8)) {
            return new Gson().fromJson(stream, Page[].class);
        } catch (java.io.IOException e) {
            throw new IllegalStateException("Visual catalogue",e);
        }
    }

    public static String text(String[] label) {
        String lang = MinecraftClient.getInstance().options.language;
        return label[lang.startsWith("de") ? 0 : lang.startsWith("ru") ? 2 : 1];
    }
    public static int get(VConfig c, Item item) {
        return switch (item.key) {
            case "studioHat" -> c.studioHat;
            case "studioTrail" -> c.studioTrail;
            case "studioColor" -> c.studioColor;
            case "studioTrailSize" -> c.studioTrailSize;
            case "studioOrbit" -> c.studioOrbit;
            case "studioSteps" -> c.studioSteps;
            case "swordAngle" -> c.swordAngle;
            case "swordSize" -> c.swordSize;
            case "swordX" -> c.swordX;
            case "swordY" -> c.swordY;
            case "swordTilt" -> c.swordTilt;
            case "swordSwing" -> c.swordSwing;
            case "studioHit" -> c.studioHit;
            case "studioKill" -> c.studioKill;
            case "studioHitSound" -> c.studioHitSound;
            case "studioKillSound" -> c.studioKillSound;
            case "studioVolume" -> c.studioVolume;
            case "studioMarker" -> c.studioMarker;
            case "focusBase" -> c.focusBase;
            case "focusVertical" -> c.focusVertical;
            case "focusZoom" -> c.focusZoom;
            case "focusPrecision" -> c.focusPrecision;
            case "focusIndicator" -> c.focusIndicator;
            case "focusCompass" -> c.focusCompass;
            case "navTracker" -> c.navTracker;
            case "navKind" -> c.navKind;
            case "navColor" -> c.navColor;
            case "navDeath" -> c.navDeath;
            case "navBoundary" -> c.navBoundary;
            case "navSpan" -> c.navSpan;
            case "nearMode" -> c.nearMode;
            case "nearRadius" -> c.nearRadius;
            case "nearLimit" -> c.nearLimit;
            case "nearCorner" -> c.nearCorner;
            case "nearDetail" -> c.nearDetail;
            case "nearFilter" -> c.nearFilter;
            case "motionMenu" -> c.motionMenu;
            case "motionSpeed" -> c.motionSpeed;
            case "motionColor" -> c.motionColor;
            case "motionGlow" -> c.motionGlow;
            case "motionScale" -> c.motionScale;
            case "motionEcho" -> c.motionEcho;
            case "worldGrade" -> c.worldGrade;
            case "worldStrength" -> c.worldStrength;
            case "worldAura" -> c.worldAura;
            case "worldHotbar" -> c.worldHotbar;
            case "worldGlide" -> c.worldGlide;
            case "worldStatus" -> c.worldStatus;
            default -> item.initial;
        };
    }
    private static void set(VConfig c, Item item, int n) {
        int value = n < item.min || n > item.max ? item.initial : n;
        switch (item.key) {
            case "studioHat" -> c.studioHat = value;
            case "studioTrail" -> c.studioTrail = value;
            case "studioColor" -> c.studioColor = value;
            case "studioTrailSize" -> c.studioTrailSize = value;
            case "studioOrbit" -> c.studioOrbit = value;
            case "studioSteps" -> c.studioSteps = value;
            case "swordAngle" -> c.swordAngle = value;
            case "swordSize" -> c.swordSize = value;
            case "swordX" -> c.swordX = value;
            case "swordY" -> c.swordY = value;
            case "swordTilt" -> c.swordTilt = value;
            case "swordSwing" -> c.swordSwing = value;
            case "studioHit" -> c.studioHit = value;
            case "studioKill" -> c.studioKill = value;
            case "studioHitSound" -> c.studioHitSound = value;
            case "studioKillSound" -> c.studioKillSound = value;
            case "studioVolume" -> c.studioVolume = value;
            case "studioMarker" -> c.studioMarker = value;
            case "focusBase" -> c.focusBase = value;
            case "focusVertical" -> c.focusVertical = value;
            case "focusZoom" -> c.focusZoom = value;
            case "focusPrecision" -> c.focusPrecision = value;
            case "focusIndicator" -> c.focusIndicator = value;
            case "focusCompass" -> c.focusCompass = value;
            case "navTracker" -> c.navTracker = value;
            case "navKind" -> c.navKind = value;
            case "navColor" -> c.navColor = value;
            case "navDeath" -> c.navDeath = value;
            case "navBoundary" -> c.navBoundary = value;
            case "navSpan" -> c.navSpan = value;
            case "nearMode" -> c.nearMode = value;
            case "nearRadius" -> c.nearRadius = value;
            case "nearLimit" -> c.nearLimit = value;
            case "nearCorner" -> c.nearCorner = value;
            case "nearDetail" -> c.nearDetail = value;
            case "nearFilter" -> c.nearFilter = value;
            case "motionMenu" -> c.motionMenu = value;
            case "motionSpeed" -> c.motionSpeed = value;
            case "motionColor" -> c.motionColor = value;
            case "motionGlow" -> c.motionGlow = value;
            case "motionScale" -> c.motionScale = value;
            case "motionEcho" -> c.motionEcho = value;
            case "worldGrade" -> c.worldGrade = value;
            case "worldStrength" -> c.worldStrength = value;
            case "worldAura" -> c.worldAura = value;
            case "worldHotbar" -> c.worldHotbar = value;
            case "worldGlide" -> c.worldGlide = value;
            case "worldStatus" -> c.worldStatus = value;
        }
    }
    static void sanitize(VConfig c) {
        for (Page page : PAGES) for (Item item : page.items) set(c,item,get(c,item));
    }
    public static void adjust(int page, int i, int dir) {
        VConfig c = VConfig.get();
        Item item = PAGES[page].items[i];
        set(c,item,item.adjust(get(c,item),dir));
        VConfig.save();
        if (page == 3 && i >= 2 && i <= 4) {
            StudioEffects.sound(i == 4 ? Math.max(c.studioHitSound,c.studioKillSound) : get(c,item));
        }
    }
    /** Drag changes the live view only. Persist once on release instead of writing every frame. */
    public static void range(int page,int i,float fraction) {
        Item item=PAGES[page].items[i];
        if(item.labels.length!=0)return;
        int n=item.min+Math.round(Math.clamp(fraction,0f,1f)*(item.max-item.min)/item.step)*item.step;
        set(VConfig.get(),item,Math.min(item.max,n));
    }
    public static void choose(int page,int i,int value) {
        set(VConfig.get(),PAGES[page].items[i],value);
        VConfig.save();
    }
    public static void apply(int page, int preset) {
        VConfig c = VConfig.get();
        var p = PAGES[page];
        for (int i=0;i<6;i++) set(c,p.items[i],p.presets[preset].values[i]);
        VConfig.save();
    }
    public static boolean matches(int page, int preset) {
        var p = PAGES[page];
        for (int i=0;i<6;i++) if (get(VConfig.get(),p.items[i]) != p.presets[preset].values[i]) return false;
        return true;
    }
}
