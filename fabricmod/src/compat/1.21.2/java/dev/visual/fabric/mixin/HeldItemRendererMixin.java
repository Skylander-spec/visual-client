package dev.visual.fabric.mixin;

import dev.visual.fabric.HandTransform;
import net.minecraft.client.network.AbstractClientPlayerEntity;
import net.minecraft.client.render.VertexConsumerProvider;
import net.minecraft.client.render.item.HeldItemRenderer;
import net.minecraft.client.util.math.MatrixStack;
import net.minecraft.item.ItemStack;
import net.minecraft.util.Hand;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.ModifyVariable;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Position und Größe der Hände in der Ego-Perspektive.
 * RETURN statt TAIL, damit push/pop auch bei frühen Returns paarig bleiben.
 */
@Mixin(HeldItemRenderer.class)
public class HeldItemRendererMixin {
    // At vanilla's first read, after the HEAD transform has sampled the real progress.
    @ModifyVariable(method="renderFirstPersonItem",at=@At("LOAD"),argsOnly=true,ordinal=2)
    private float visual$baseSwing(float original, AbstractClientPlayerEntity player, float delta, float pitch,
                                  Hand hand, float swing, ItemStack stack) {
        return HandTransform.baseSwing(stack,original);
    }

    @Inject(method = "renderFirstPersonItem", at = @At("HEAD"))
    private void visualsfabric$handPre(AbstractClientPlayerEntity player, float tickDelta,
                                       float pitch, Hand hand, float swingProgress, ItemStack item,
                                       float equipProgress, MatrixStack matrices,
                                       VertexConsumerProvider vertexConsumers, int light,
                                       CallbackInfo ci) {
        matrices.push();
        HandTransform.apply(matrices, hand, item, swingProgress);
    }

    @Inject(method = "renderFirstPersonItem", at = @At("RETURN"))
    private void visualsfabric$handPost(AbstractClientPlayerEntity player, float tickDelta,
                                        float pitch, Hand hand, float swingProgress, ItemStack item,
                                        float equipProgress, MatrixStack matrices,
                                        VertexConsumerProvider vertexConsumers, int light,
                                        CallbackInfo ci) {
        matrices.pop();
    }
}
