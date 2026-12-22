package dev.visual.fabric.mixin;

import com.llamalad7.mixinextras.injector.ModifyExpressionValue;
import dev.visual.fabric.ui.LauncherLook;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.SplashOverlay;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Keep the game's logo, reload phases, fade and failure handling. Textures may still be loading. */
@Mixin(SplashOverlay.class)
public abstract class LauncherLoadingMixin {
    @Shadow private float progress;

    @ModifyExpressionValue(method="render", at=@At(value="INVOKE",
        target="Ljava/util/function/IntSupplier;getAsInt()I",remap=false),require=0)
    private int visualsfabric$backdrop(int original){
        return LauncherLook.enabled() ? 0xff101018 : original;
    }

    @Inject(method="renderProgressBar",at=@At("HEAD"),cancellable=true,require=0)
    private void visualsfabric$progress(DrawContext ctx,int x,int y,int right,int bottom,float fade,CallbackInfo ci){
        if(!LauncherLook.enabled() || right-x<12 || bottom-y<3)return;
        int a=Math.round(255*Math.clamp(fade,0f,1f));
        int top=(y+bottom)/2-2;
        int end=x+Math.round((right-x)*Math.clamp(progress,0f,1f));
        visualsfabric$bar(ctx,x,top,right,a<<24|0x302d40);
        if(end>x)visualsfabric$bar(ctx,x,top,end,LauncherLook.tint(a));
        if(end-x>5)ctx.fill(end-3,top+1,end-1,top+3,a<<24|(LauncherLook.bright()&0xffffff));
        ci.cancel();
    }
    private static void visualsfabric$bar(DrawContext ctx,int x,int y,int right,int color){
        ctx.fill(x,y+1,right,y+3,color);
        if(right-x>2){
            ctx.fill(x+1,y,right-1,y+1,color);
            ctx.fill(x+1,y+3,right-1,y+4,color);
        }
    }
}
