package dev.visual.fabric.mixin;

import dev.visual.fabric.ui.LauncherLook;
import net.minecraft.client.gui.hud.ChatHud;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyArg;

@Mixin(ChatHud.class)
public abstract class LauncherChatRowsMixin {
    // Change only the message backdrop. Leave links, signature indicators, fades and scrollbars alone.
    @ModifyArg(method="render", at=@At(value="INVOKE", ordinal=0,
        target="Lnet/minecraft/client/gui/hud/ChatHud$Backend;fill(IIIII)V"), index=4, require=0)
    private int visualsfabric$chatRow(int color) {
        return LauncherLook.enabled() && color>>>24!=0 ? (color&0xff000000)|0x171721 : color;
    }
}
