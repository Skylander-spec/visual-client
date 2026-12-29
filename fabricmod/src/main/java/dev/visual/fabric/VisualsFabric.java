package dev.visual.fabric;

import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.fabric.api.client.keybinding.v1.KeyBindingHelper;
import net.fabricmc.fabric.api.event.player.AttackEntityCallback;
import net.minecraft.util.ActionResult;
import net.minecraft.client.MinecraftClient;
import net.fabricmc.fabric.api.client.screen.v1.ScreenEvents;
import net.fabricmc.fabric.api.client.screen.v1.Screens;
import net.minecraft.client.gui.widget.ButtonWidget;
import net.minecraft.text.Text;
import net.minecraft.client.gui.screen.GameMenuScreen;
import net.minecraft.client.gui.screen.TitleScreen;
import net.minecraft.client.option.KeyBinding;
import dev.visual.fabric.ui.VisualQuickMenu;

public class VisualsFabric implements ClientModInitializer {
    public static KeyBinding MENU_KEY;


    @Override
    public void onInitializeClient() {
        VConfig.load();
        // Registrierung liegt in Compat — die KeyBinding-Kategorie unterscheidet
        // sich zwischen 1.21.4 (String) und 1.21.9+ (KeyBinding.Category).
        MENU_KEY = Compat.registerMenuKey();
        dev.visual.fabric.ui.StudioNavigation.register();
        // Begleiter auch in der Ich-Perspektive
        try {
            Compat.ersteSichtAnmelden();
        } catch (Throwable fehler) {
            System.err.println("[visualsfabric] Ich-Perspektive ohne Begleiter: " + fehler);
        }

        // Eigene Themes daneben legen und einschalten, damit im Menue
        // unser Name und Logo steht statt ihres Standards.
        //
        // Der Fang liegt bewusst hier und nicht nur in anmelden(): die
        // Klasse ist in Kotlin geschrieben, und fehlt im Profil die
        // Kotlin-Bibliothek, wirft schon das Laden der Klasse einen
        // NoClassDefFoundError - noch bevor irgendein Fang darin greifen
        // koennte. Unbehandelt reisst das den Mod-Start mit, und Minecraft
        // startet gar nicht erst.
        try {
            dev.visual.fabric.ui.VisualTheme.anmelden();
        } catch (Throwable fehler) {
            System.err.println("[Visual] Theme uebersprungen: " + fehler);
        }

        // Hitmarker: Fabric-Event statt Mixin — feuert clientseitig beim Angriff.
        AttackEntityCallback.EVENT.register((player, world, hand, entity, hit) -> {
            MinecraftClient mc = MinecraftClient.getInstance();
            if (player == mc.player) {
                CombatOverlay.onAttack(mc);
                CombatTimer.treffer();
            }
            return ActionResult.PASS;
        });

        // Knopf im Pause-Menü — so bleibt das Client-Menü erreichbar, auch wenn
        // Rechts-Shift abgeschaltet ist. Über das Fabric-Screen-Event, damit
        // kein weiterer Mixin nötig ist.
        ScreenEvents.AFTER_INIT.register((client, screen, w, h) -> {
            if (!(screen instanceof GameMenuScreen pause) || !pause.shouldShowMenu()) return;
            var knoepfe = Screens.getButtons(screen);
            // Unter allem einsortieren, was schon da ist. Eine feste Höhe lag
            // genau auf „Speichern und Titelbildschirm" — und wer andere Mods
            // im Pause-Menü hat, bekommt dort noch mehr Reihen.
            int unten = knoepfe.stream()
                    .mapToInt(k -> k.getY() + k.getHeight())
                    .max().orElse(h / 4 + 120);
            int y = Math.min(unten + 6, h - 28);
            ButtonWidget quickButton=ButtonWidget
                    .builder(Text.literal("✦ Visual Client"), b ->
                            client.setScreen(new VisualQuickMenu(screen)))
                    .dimensions(w / 2 - 102, y, 204, 20)
                    .build();
            knoepfe.add(quickButton);
            dev.visual.fabric.ui.StudioPause.register(quickButton);
        });

        ClientTickEvents.END_CLIENT_TICK.register(client -> {
            dev.visual.fabric.ui.WelcomeScreen.tick(client);
            FriendWorld.tick(client);
            // Keyboard events are handled immediately. Keep custom mouse bindings working.
            while (MENU_KEY.wasPressed()) {
                if (KeyBindingHelper.getBoundKeyOf(MENU_KEY).getCategory()
                        == net.minecraft.client.util.InputUtil.Type.MOUSE) toggleMenu(client);
            }
            FakePlayerManager.tick(client);
            CosmeticsSync.tick(client);
            MiniMe.tick(client);
            CombatTimer.tick(client);
            VisualsExtras.tick(client);
            dev.visual.fabric.ui.StudioNavigation.tick(client);
            StudioEffects.tick(client);
            dev.visual.fabric.ui.StudioNear.tick(client);
            applyFullbright(client);
        });
    }

    /** Handle the physical shortcut on press, even when a short tap falls between two ticks. */
    public static boolean onMenuKey(long window, int key, int scan, int action) {
        if (MENU_KEY == null || action != org.lwjgl.glfw.GLFW.GLFW_PRESS) return false;
        MinecraftClient client = MinecraftClient.getInstance();
        if (client == null || client.getWindow() == null || window != client.getWindow().getHandle()) return false;
        if (client.currentScreen instanceof dev.visual.fabric.ui.WelcomeScreen intro) return intro.hotkey(key);
        if (client.currentScreen instanceof dev.visual.fabric.ui.VisualTitleScreen main && main.hotkey(key)) return true;
        // Remapped menu shortcuts must also be ordinary text in the search box.
        if (key != org.lwjgl.glfw.GLFW.GLFW_KEY_RIGHT_SHIFT
                && client.currentScreen instanceof VisualQuickMenu menu && menu.searchFocused()) {
            return menu.hotkey(key);
        }
        var bound = KeyBindingHelper.getBoundKeyOf(MENU_KEY);
        boolean mapped = bound.getCode() >= 0 && switch (bound.getCategory()) {
            case KEYSYM -> key == bound.getCode();
            case SCANCODE -> scan == bound.getCode();
            default -> false;
        };
        // Old profiles may have a conflicting or unbound key. Keep the preferred shortcut.
        if (key == org.lwjgl.glfw.GLFW.GLFW_KEY_RIGHT_SHIFT || mapped) return toggleMenu(client);
        return client.currentScreen instanceof VisualQuickMenu quick && quick.hotkey(key);
    }

    private static boolean toggleMenu(MinecraftClient client) {
        if (!client.isWindowFocused() || client.getOverlay() != null || !VConfig.get().menuKey) return false;
        if (client.currentScreen instanceof VisualQuickMenu quickMenu) {
            quickMenu.close();
        } else if (client.currentScreen instanceof dev.visual.fabric.ui.VisualHomeScreen
                || (client.currentScreen != null && client.currentScreen.getClass().getName()
                    .equals("dev.visual.fabric.ui.VModulesScreen"))) {
            client.currentScreen.close();
        } else if (client.world != null && (client.currentScreen == null
                || client.currentScreen instanceof GameMenuScreen)) {
            client.setScreen(new VisualQuickMenu(client.currentScreen));
        } else if (client.currentScreen instanceof TitleScreen
                || client.currentScreen instanceof GameMenuScreen
                || istUnserTitel(client.currentScreen)) {
            client.setScreen(new VisualQuickMenu(client.currentScreen));
        } else return false;
        return true;
    }

    /**
     * Ist das einer unserer Startbildschirme?
     *
     * Ueber den Klassennamen statt instanceof: VTitleScreen erbt von
     * OneConfig und ist ohne OneConfig gar nicht ladbar - ein
     * instanceof darauf wuerde schon beim Pruefen dieser Methode
     * scheitern. Vorher stand hier nur VisualTitleScreen, und mit dem
     * von OneConfig gezeichneten Bildschirm ging Rechts-Shift deshalb
     * ins Leere.
     */
    private static boolean istUnserTitel(net.minecraft.client.gui.screen.Screen s) {
        if (s == null) return false;
        String k = s.getClass().getName();
        return k.equals("dev.visual.fabric.ui.VisualTitleScreen")
                || k.equals("dev.visual.fabric.ui.VTitleScreen");
    }

    private double savedGamma = -1;

    private void applyFullbright(net.minecraft.client.MinecraftClient client) {
        var gamma = client.options.getGamma();
        if (VConfig.get().fullbright) {
            if (savedGamma < 0) savedGamma = gamma.getValue();
            if (gamma.getValue() < 1.0) gamma.setValue(1.0);
        } else if (savedGamma >= 0) {
            gamma.setValue(savedGamma);
            savedGamma = -1;
        }
    }
}
