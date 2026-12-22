package dev.visual.fabric.mixin;

import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import dev.visual.fabric.ui.LauncherLook;
import dev.visual.fabric.ui.StudioWidgets;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.ChatScreen;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;

@Mixin(ChatScreen.class)
public abstract class LauncherChatInputMixin {
    @WrapOperation(method="render", at=@At(value="INVOKE", ordinal=0,
        target="Lnet/minecraft/client/gui/DrawContext;fill(IIIII)V"), require=0)
    private void visualsfabric$chatInput(DrawContext ctx,int x,int y,int right,int bottom,int color,Operation<Void> original) {
        if(!LauncherLook.enabled() || right-x<20 || bottom<=y){
            original.call(ctx,x,y,right,bottom,color);
            return;
        }
        StudioWidgets.chatInput(ctx,x,y,right-x,bottom-y,color>>>24);
    }
}
