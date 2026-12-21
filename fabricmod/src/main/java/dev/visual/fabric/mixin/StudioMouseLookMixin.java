package dev.visual.fabric.mixin;
import dev.visual.fabric.ui.StudioNavigation;
import dev.visual.fabric.VConfig;
import dev.visual.fabric.VisualsExtras;
import net.minecraft.client.Mouse;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyArgs;
import org.spongepowered.asm.mixin.injection.invoke.arg.Args;

/** Scale only the player's own deltas, after vanilla sensitivity and invert settings. */
@Mixin(Mouse.class)
public abstract class StudioMouseLookMixin {
    @ModifyArgs(method="updateMouse",at=@At(value="INVOKE",
        target="Lnet/minecraft/client/network/ClientPlayerEntity;changeLookDirection(DD)V"))
    private void visualsfabric$relativeLook(Args args) {
        VConfig c=VConfig.get();
        double gain=c.focusBase*.01;
        if(c.focusZoom!=100 && VisualsExtras.zoomActive())gain*=c.focusZoom*.01;
        if(c.focusPrecision!=100 && StudioNavigation.precision())gain*=c.focusPrecision*.01;
        double vertical=gain*(c.focusVertical*.01);
        if(gain!=1)args.set(0,((double)args.get(0))*gain);
        if(vertical!=1)args.set(1,((double)args.get(1))*vertical);
    }
}
