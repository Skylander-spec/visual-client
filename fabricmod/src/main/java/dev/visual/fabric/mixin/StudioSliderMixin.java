package dev.visual.fabric.mixin;
import dev.visual.fabric.ui.StudioWidgets;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.widget.SliderWidget;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(SliderWidget.class)
public abstract class StudioSliderMixin {
    @org.spongepowered.asm.mixin.Shadow protected double value;
    @Inject(method="renderWidget",at=@At("HEAD"),cancellable=true)
    private void visualsfabric$slider(DrawContext ctx,int mx,int my,float delta,CallbackInfo ci){
        if(StudioWidgets.control((SliderWidget)(Object)this,ctx,value))ci.cancel();
    }
}
