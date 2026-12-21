package dev.visual.fabric.mixin;

import dev.visual.fabric.VisualsExtras;
import net.minecraft.client.render.Camera;
import net.minecraft.client.render.GameRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(GameRenderer.class)
abstract class ZoomFovMixin {
    @Inject(method = "getFov", at = @At("RETURN"), cancellable = true)
    private void visual$zoomFov(Camera camera, float delta, boolean changingFov, CallbackInfoReturnable<Float> cir) {
        if (changingFov && VisualsExtras.zoomActive()) {
            cir.setReturnValue(VisualsExtras.zoomFov(cir.getReturnValue()));
        }
    }
}
