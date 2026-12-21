package dev.visual.fabric.mixin;

import dev.visual.fabric.VisualsFabric;
import net.minecraft.client.Keyboard;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(Keyboard.class)
abstract class MenuKeyboardMixin {
    @Inject(method = "onKey", at = @At("HEAD"), cancellable = true)
    private void visual$menu(long window, int key, int scan, int action, int modifiers, CallbackInfo ci) {
        if (VisualsFabric.onMenuKey(window, key, scan, action)) ci.cancel();
    }
}
