package dev.visual.fabric.mixin;

import dev.visual.fabric.VisualsFabric;
import net.minecraft.client.Keyboard;
import net.minecraft.client.input.KeyInput;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(Keyboard.class)
abstract class MenuKeyboardMixin {
    @Inject(method = "onKey", at = @At("HEAD"), cancellable = true)
    private void visual$menu(long window, int action, KeyInput input, CallbackInfo ci) {
        if (VisualsFabric.onMenuKey(window, input.key(), input.scancode(), action)) ci.cancel();
    }
}
