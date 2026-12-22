package dev.visual.fabric.mixin;

import dev.visual.fabric.ui.LauncherLook;
import dev.visual.fabric.ui.StudioWidgets;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.ingame.HandledScreen;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** After the vanilla texture, before items, carried stacks, hovers and tooltips. */
@Mixin(HandledScreen.class)
public abstract class LauncherContainerMixin {
    @Shadow protected int x;
    @Shadow protected int y;
    @Shadow protected int backgroundWidth;
    @Shadow protected int backgroundHeight;

    @Inject(method="renderBackground",at=@At("TAIL"))
    private void visualsfabric$container(DrawContext ctx,int mouseX,int mouseY,float delta,CallbackInfo ci){
        if(!LauncherLook.enabled())return;
        var screen=(HandledScreen<?>)(Object)this;
        if(StudioWidgets.stylesInventory(screen))
            StudioWidgets.inventory(ctx,screen,x,y,backgroundWidth,backgroundHeight,mouseX,mouseY);
    }

}
