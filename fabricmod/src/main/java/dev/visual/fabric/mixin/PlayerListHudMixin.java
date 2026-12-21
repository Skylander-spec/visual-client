package dev.visual.fabric.mixin;

import dev.visual.fabric.Compat;
import dev.visual.fabric.CosmeticsSync;
import dev.visual.fabric.ui.VFontCompat;
import net.minecraft.client.gui.hud.PlayerListHud;
import net.minecraft.client.network.PlayerListEntry;
import net.minecraft.text.Text;
import net.minecraft.util.Identifier;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * Das V-Zeichen vor jedem Namen in der Tab-Liste, der mit Visual Client
 * spielt. Wer das ist, weiss der Mod ueber den Cosmetics-Dienst (/users?ids=...);
 * man selbst traegt es immer. Andere ohne Visual Client sehen nichts -
 * das Zeichen entsteht nur in diesem Client.
 *
 * getPlayerName liefert den Text, den die Liste zeichnet und misst - so
 * stimmt auch die Spaltenbreite.
 */
@Mixin(PlayerListHud.class)
public abstract class PlayerListHudMixin {
    private static final Text VISUALSFABRIC$ZEICHEN = Text.literal(" ")
            .setStyle(VFontCompat.schrift(Identifier.of("visualsfabric", "zeichen")));

    @Inject(method = "getPlayerName", at = @At("RETURN"), cancellable = true)
    private void visualsfabric$zeichen(PlayerListEntry eintrag, CallbackInfoReturnable<Text> cir) {
        try {
            if (!CosmeticsSync.nutztVisual(Compat.profilId(eintrag))) return;
            cir.setReturnValue(Text.empty().append(VISUALSFABRIC$ZEICHEN).append(cir.getReturnValue()));
        } catch (Throwable t) {
            // Im Zweifel der Name ohne Zeichen
        }
    }
}
