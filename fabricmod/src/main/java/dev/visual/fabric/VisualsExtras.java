package dev.visual.fabric;

import net.minecraft.client.MinecraftClient;
import net.minecraft.client.option.Perspective;
import org.lwjgl.glfw.GLFW;

/**
 * Lokale Visuals für Zoom, Schulterkamera.
 * Bewusst nur stabile Client-APIs, damit nichts am Renderpfad hängt.
 */
public final class VisualsExtras {
    private static final int ZOOM_KEY = GLFW.GLFW_KEY_C;
    private static final int CAM_KEY = GLFW.GLFW_KEY_B;

    /** Merkt, ob wir die Tageszeit gerade festhalten (zum sauberen Zurückschalten). */
    private static boolean skyOverridden = false;
    private static double zoomFactor = 4.0;
    private static boolean camHeld = false;
    private static Perspective savedPerspective = null;

    private VisualsExtras() {
    }

    private static final int FREELOOK_KEY = GLFW.GLFW_KEY_LEFT_ALT;
    private static boolean freeActive = false;
    private static float lockYaw;
    private static float lockPitch;
    private static float freeYaw;
    private static float freePitch;

    public static boolean isFreelookActive() {
        return freeActive;
    }

    public static float freeYaw() {
        return freeYaw;
    }

    public static float freePitch() {
        return freePitch;
    }

    public static void tick(MinecraftClient mc) {
        VConfig c = VConfig.get();
        handleCamera(mc, c);
        handleSky(mc, c);
        handleFreelook(mc, c);
    }

    /**
     * Freelook ohne Eingriff in die Mauseingabe: Minecraft dreht den Spieler
     * ganz normal, wir übernehmen die Drehung als Blickrichtung der Kamera und
     * setzen den Spieler danach auf seine gesperrte Ausrichtung zurück. So
     * bleibt die Laufrichtung stehen, während sich der Blick löst.
     */
    private static void handleFreelook(MinecraftClient mc, VConfig c) {
        if (!c.freelook || mc.player == null) {
            freeActive = false;
            return;
        }
        boolean down = mc.currentScreen == null && Compat.isKeyDown(mc, FREELOOK_KEY);
        if (down && !freeActive) {
            lockYaw = mc.player.getYaw();
            lockPitch = mc.player.getPitch();
            freeYaw = lockYaw;
            freePitch = lockPitch;
            freeActive = true;
        } else if (down) {
            freeYaw += mc.player.getYaw() - lockYaw;
            freePitch = Math.max(-90f, Math.min(90f, freePitch + mc.player.getPitch() - lockPitch));
            mc.player.setYaw(lockYaw);
            mc.player.setPitch(lockPitch);
        } else if (freeActive) {
            freeActive = false;
        }
    }

    /**
     * Custom Sky über die Tageszeit: setzt die Uhrzeit clientseitig fest.
     * Rein optisch — der Server behält seine eigene Zeit, deshalb wird sie
     * jeden Tick nachgezogen.
     */
    private static void handleSky(MinecraftClient mc, VConfig c) {
        if (mc.world == null) {
            skyOverridden = false;
            return;
        }
        if (c.timeMode == 0) {
            // Beim Ausschalten die Zeit wieder laufen lassen — sonst bleibt die
            // Welt in der zuletzt gesetzten Tageszeit stehen.
            if (skyOverridden) {
                mc.world.setTime(mc.world.getTime(), mc.world.getTimeOfDay(), true);
                skyOverridden = false;
            }
            return;
        }
        long timeOfDay = switch (c.timeMode) {
            case 1 -> 6000L;    // Mittag
            case 2 -> 12000L;   // Sonnenuntergang
            case 3 -> 18000L;   // Nacht
            default -> 6000L;
        };
        mc.world.setTime(mc.world.getTime(), timeOfDay, false);
        skyOverridden = true;
    }

    /** Applies to the world projection only. Never edit or save the user's FOV setting. */
    public static boolean zoomActive() {
        MinecraftClient mc = MinecraftClient.getInstance();
        return mc != null && mc.player != null && mc.currentScreen == null && mc.isWindowFocused()
                && VConfig.get().zoom && Compat.isKeyDown(mc, ZOOM_KEY);
    }

    public static boolean scrollZoom(long window, double amount) {
        if (!Double.isFinite(amount) || amount == 0 || !zoomActive()
                || MinecraftClient.getInstance().getWindow().getHandle() != window) return false;
        zoomFactor = Math.max(1.25, Math.min(128.0, zoomFactor * Math.pow(1.2, amount)));
        return true;
    }

    public static float zoomFov(float degrees) {
        if (!Float.isFinite(degrees) || degrees <= 0 || degrees >= 179) return degrees;
        return (float) Math.toDegrees(2 * Math.atan(Math.tan(Math.toRadians(degrees) / 2) / zoomFactor));
    }

    /** Schulterkamera auf gehaltener Taste B (danach wieder Ego-Sicht). */
    private static void handleCamera(MinecraftClient mc, VConfig c) {
        if (!c.shoulderCam || mc.player == null) {
            if (camHeld) restoreCamera(mc);
            return;
        }
        boolean down = mc.currentScreen == null && Compat.isKeyDown(mc, CAM_KEY);
        if (down && !camHeld) {
            savedPerspective = mc.options.getPerspective();
            mc.options.setPerspective(Perspective.THIRD_PERSON_BACK);
            camHeld = true;
        } else if (!down && camHeld) {
            restoreCamera(mc);
        }
    }

    private static void restoreCamera(MinecraftClient mc) {
        if (savedPerspective != null) mc.options.setPerspective(savedPerspective);
        savedPerspective = null;
        camHeld = false;
    }

}
