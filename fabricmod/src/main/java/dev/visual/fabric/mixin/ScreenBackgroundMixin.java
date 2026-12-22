package dev.visual.fabric.mixin;
import dev.visual.fabric.ui.LauncherLook;
import dev.visual.fabric.ui.StudioWidgets;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.screen.ingame.HandledScreen;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(Screen.class)
public abstract class ScreenBackgroundMixin {
    @Inject(method="renderPanoramaBackground",at=@At("HEAD"),cancellable=true,require=0)
    private void visualsfabric$panorama(DrawContext ctx,float delta,CallbackInfo ci){
        if(!LauncherLook.enabled())return;
        Screen screen=(Screen)(Object)this;
        if(!screen.getClass().getName().startsWith("net.minecraft."))return;
        StudioWidgets.panorama(screen,ctx);
        ci.cancel();
    }

    @Inject(method="renderBackground",at=@At("HEAD"),cancellable=true)
    private void visualsfabric$background(DrawContext ctx,int mx,int my,float delta,CallbackInfo ci){
        if(!LauncherLook.menus())return;
        Screen screen=(Screen)(Object)this;
        if(screen instanceof HandledScreen<?>||!screen.getClass().getName().startsWith("net.minecraft."))return;
        StudioWidgets.background(screen,ctx);
        ci.cancel();
    }
}
