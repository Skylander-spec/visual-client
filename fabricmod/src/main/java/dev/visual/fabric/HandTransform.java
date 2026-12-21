package dev.visual.fabric;

import net.minecraft.client.util.math.MatrixStack;
import net.minecraft.util.Hand;
import net.minecraft.util.Arm;
import net.minecraft.item.ItemStack;
import net.minecraft.registry.Registries;
import net.minecraft.client.MinecraftClient;
import net.minecraft.util.math.RotationAxis;

/**
 * Verschiebung und Größe der Ego-Perspektive-Hände. Wird vom
 * HeldItemRenderer-Mixin vor dem Zeichnen angewandt; der MatrixStack-Typ ist
 * in allen unterstützten Versionen derselbe, daher gemeinsamer Code.
 */
public final class HandTransform {
    private HandTransform() {
    }

    private static boolean sword(ItemStack stack) {
        return !stack.isEmpty() && Registries.ITEM.getId(stack.getItem()).getPath().endsWith("_sword");
    }

    /** Only the draw call loses its built-in swing. Attack progress and game inputs stay intact. */
    public static float baseSwing(ItemStack stack,float progress) {
        return VConfig.get().swordSwing!=0 && sword(stack) ? 0f : progress;
    }

    public static void apply(MatrixStack matrices, Hand hand, ItemStack stack, float progress) {
        VConfig c = VConfig.get();
        boolean main = hand == Hand.MAIN_HAND;
        float x = main ? c.mainHandX : c.offHandX;
        float y = main ? c.mainHandY : c.offHandY;
        float z = main ? c.mainHandZ : c.offHandZ;
        float scale = main ? c.mainHandScale : c.offHandScale;
        if (x != 0f || y != 0f || z != 0f) {
            matrices.translate(x, y, z);
        }
        if (scale != 1f) {
            matrices.scale(scale, scale, scale);
        }
        if(!sword(stack))return;
        var player = MinecraftClient.getInstance().player;
        boolean right = player == null || player.getMainArm() == Arm.RIGHT;
        float side = right == main ? 1f : -1f;
        float phase = (float) Math.sin(progress * Math.PI);
        float roll = switch (c.swordSwing) {
            case 1 -> progress * 360f;
            case 2 -> -52f * phase;
            case 3 -> 8f * phase;
            default -> 0f;
        };
        float tilt = (c.swordSwing == 2 ? 12f : c.swordSwing == 3 ? -30f : 0f) * phase;
        float factor = c.swordSize / 100f;
        // Pivot around the handle in camera space. Never touch attack or use state.
        matrices.translate(side * (0.56f + c.swordX / 100f), -0.52f + c.swordY / 100f,
                -0.72f - (c.swordSwing == 3 ? 0.27f * phase : 0f));
        matrices.multiply(RotationAxis.POSITIVE_Z.rotationDegrees(side * (c.swordAngle + roll)));
        matrices.multiply(RotationAxis.POSITIVE_X.rotationDegrees(c.swordTilt + tilt));
        matrices.scale(factor, factor, factor);
        matrices.translate(-0.56f * side, 0.52f, 0.72f);
    }
}
