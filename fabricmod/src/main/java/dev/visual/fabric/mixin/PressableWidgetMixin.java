package dev.visual.fabric.mixin;

import dev.visual.fabric.ui.StudioWidgets;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.widget.PressableWidget;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Preserve custom icon content and actions. Their base textures are skinned separately. */
@Mixin(PressableWidget.class)
public abstract class PressableWidgetMixin {
    @Inject(method="renderWidget",at=@At("HEAD"),cancellable=true)
    private void visualsfabric$button(DrawContext ctx,int mx,int my,float delta,CallbackInfo ci){
        if(StudioWidgets.control((PressableWidget)(Object)this,ctx,-1))ci.cancel();
    }
}
