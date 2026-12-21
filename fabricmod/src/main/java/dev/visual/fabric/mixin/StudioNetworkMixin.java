package dev.visual.fabric.mixin;

import dev.visual.fabric.StudioEffects;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.network.ClientPlayNetworkHandler;
import net.minecraft.network.packet.s2c.play.EntityDamageS2CPacket;
import net.minecraft.network.packet.s2c.play.EntityStatusS2CPacket;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Observe the client thread after vanilla has processed each event. */
@Mixin(ClientPlayNetworkHandler.class)
public abstract class StudioNetworkMixin {
    @Inject(method="onEntityDamage",at=@At("TAIL"))
    private void visual$hurt(EntityDamageS2CPacket packet, CallbackInfo ci) {
        StudioEffects.damage(MinecraftClient.getInstance(),packet.entityId(),packet.sourceCauseId());
    }
    @Inject(method="onEntityStatus",at=@At("TAIL"))
    private void visual$status(EntityStatusS2CPacket packet, CallbackInfo ci) {
        MinecraftClient client=MinecraftClient.getInstance();
        if (packet.getStatus()==3 && client.world!=null) StudioEffects.death(client,packet.getEntity(client.world));
    }
}
