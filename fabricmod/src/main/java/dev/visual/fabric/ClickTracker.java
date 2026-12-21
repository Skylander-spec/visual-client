package dev.visual.fabric;

import net.minecraft.client.MinecraftClient;
import org.lwjgl.glfw.GLFW;

/** Count real presses only. Two fixed rings cover more than one second of human clicks. */
public final class ClickTracker {
    private static final long[][] HISTORY = new long[2][128];
    private static final int[] NEXT = new int[2];
    private static final int[] COUNT = new int[2];

    private ClickTracker() {}

    public static void click(long window, int button, int action) {
        if (button < 0 || button > 1 || action != GLFW.GLFW_PRESS || !VConfig.get().cps) return;
        MinecraftClient client = MinecraftClient.getInstance();
        if (client == null || client.player == null || client.currentScreen != null || !client.isWindowFocused()
                || client.getWindow() == null || client.getWindow().getHandle() != window) return;
        HISTORY[button][NEXT[button]] = System.nanoTime();
        NEXT[button] = (NEXT[button] + 1) & 127;
        COUNT[button] = Math.min(128, COUNT[button] + 1);
    }

    private static int perSecond(int button) {
        long now = System.nanoTime();
        while (COUNT[button] > 0) {
            int oldest = (NEXT[button] - COUNT[button]) & 127;
            if (now - HISTORY[button][oldest] < 1_000_000_000L) break;
            COUNT[button]--;
        }
        return COUNT[button];
    }

    public static int left() { return perSecond(0); }
    public static int right() { return perSecond(1); }
}
