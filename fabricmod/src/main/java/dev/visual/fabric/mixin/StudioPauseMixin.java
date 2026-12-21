package dev.visual.fabric.mixin;
import dev.visual.fabric.ui.StudioPause;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.GameMenuScreen;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(GameMenuScreen.class)
public abstract class StudioPauseMixin {
    @Inject(method="render",at=@At("HEAD"),cancellable=true)
    private void visualsfabric$pause(DrawContext ctx,int mx,int my,float delta,CallbackInfo ci){
        if(StudioPause.draw((GameMenuScreen)(Object)this,ctx,mx,my,delta))ci.cancel();
    }
}
