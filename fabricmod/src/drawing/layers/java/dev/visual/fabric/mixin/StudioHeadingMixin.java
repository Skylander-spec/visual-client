package dev.visual.fabric.mixin;

import dev.visual.fabric.ui.StudioWidgets;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.widget.AbstractTextWidget;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(AbstractTextWidget.class)
public abstract class StudioHeadingMixin {
    @Inject(method="renderWidget",at=@At("HEAD"),cancellable=true)
    private void visualsfabric$heading(DrawContext ctx,int mx,int my,float delta,CallbackInfo ci){
        if(StudioWidgets.heading((AbstractTextWidget)(Object)this,ctx))ci.cancel();
    }
}
