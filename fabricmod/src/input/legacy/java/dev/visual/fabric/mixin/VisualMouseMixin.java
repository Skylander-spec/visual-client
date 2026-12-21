package dev.visual.fabric.mixin;

import dev.visual.fabric.ClickTracker;
import dev.visual.fabric.VisualsExtras;
import net.minecraft.client.Mouse;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(Mouse.class)
abstract class VisualMouseMixin {
    @Inject(method = "onMouseButton", at = @At("HEAD"))
    private void visual$click(long window, int button, int action, int modifiers, CallbackInfo ci) {
        ClickTracker.click(window, button, action);
    }

    @Inject(method = "onMouseScroll", at = @At("HEAD"), cancellable = true)
    private void visual$zoom(long window, double horizontal, double vertical, CallbackInfo ci) {
        if (VisualsExtras.scrollZoom(window, vertical)) ci.cancel();
    }
}
