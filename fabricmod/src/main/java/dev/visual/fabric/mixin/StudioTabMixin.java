package dev.visual.fabric.mixin;
import dev.visual.fabric.ui.StudioWidgets;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.widget.TabButtonWidget;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(TabButtonWidget.class)
public abstract class StudioTabMixin {

    @Inject(method="renderWidget",at=@At("HEAD"),cancellable=true)
    private void visualsfabric$tab(DrawContext ctx,int mx,int my,float delta,CallbackInfo ci){
        if(StudioWidgets.control((TabButtonWidget)(Object)this,ctx,-1))ci.cancel();
    }
}
