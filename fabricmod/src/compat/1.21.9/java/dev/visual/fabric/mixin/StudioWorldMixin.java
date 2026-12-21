package dev.visual.fabric.mixin;

import dev.visual.fabric.MotionLayer;
import dev.visual.fabric.StudioEffects;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.WorldRenderer;
import net.minecraft.client.render.command.OrderedRenderCommandQueueImpl;
import net.minecraft.client.render.state.WorldRenderState;
import net.minecraft.client.util.math.MatrixStack;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

// Fabric for this particular version has no AFTER_ENTITIES world hook.
@Mixin(WorldRenderer.class)
abstract class StudioWorldMixin {
    @Inject(method="renderBlockEntities",at=@At("TAIL"))
    private void visual$world(MatrixStack matrices, WorldRenderState state, OrderedRenderCommandQueueImpl queue, CallbackInfo ci) {
        if(!StudioEffects.visible())return;
        var mc=MinecraftClient.getInstance();
        float delta=mc.getRenderTickCounter().getTickProgress(false);
        queue.submitCustom(matrices,MotionLayer.quads(),(entry,buffer)->
            StudioEffects.world(entry,buffer,mc.gameRenderer.getCamera(),delta));
    }
}
