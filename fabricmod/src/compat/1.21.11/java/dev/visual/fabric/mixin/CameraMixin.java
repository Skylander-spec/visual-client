package dev.visual.fabric.mixin;

import dev.visual.fabric.VConfig;
import dev.visual.fabric.VisualsExtras;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.Camera;
import net.minecraft.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Invoker;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Kamera-Anpassungen: Freelook (Blick lösen, Laufrichtung bleibt) und
 * Screen-Shake bei Schaden. 1.21.10 übergibt BlockView, 1.21.11 World.
 * Am Ende von update ist das Ziel bereits über die Kamera verfügbar.
 */
@Mixin(Camera.class)
public abstract class CameraMixin {
    @Invoker("setRotation")
    abstract void visualsfabric$setRotation(float yaw, float pitch);

    @Inject(method = "update", at = @At("TAIL"))
    private void visualsfabric$adjust(CallbackInfo ci) {
        VConfig c = VConfig.get();
        float yaw = Float.NaN;
        float pitch = 0f;

        if (c.freelook && VisualsExtras.isFreelookActive()) {
            yaw = VisualsExtras.freeYaw();
            pitch = VisualsExtras.freePitch();
        }

        if (c.screenShake) {
            MinecraftClient mc = MinecraftClient.getInstance();
            Entity focused = ((Camera) (Object) this).getFocusedEntity();
            if (focused != null && mc.player != null && mc.player.hurtTime > 0 && mc.player.maxHurtTime > 0) {
                float strength = mc.player.hurtTime / (float) mc.player.maxHurtTime;
                float amp = strength * strength * 3.5f;
                float baseYaw = Float.isNaN(yaw) ? focused.getYaw() : yaw;
                float basePitch = Float.isNaN(yaw) ? focused.getPitch() : pitch;
                // deterministisches Wackeln über die Zeit, kein Zufalls-Zittern
                long t = System.currentTimeMillis();
                yaw = baseYaw + (float) Math.sin(t / 22.0) * amp;
                pitch = basePitch + (float) Math.cos(t / 17.0) * amp * 0.6f;
            }
        }

        if (!Float.isNaN(yaw)) {
            visualsfabric$setRotation(yaw, pitch);
        }
    }
}
