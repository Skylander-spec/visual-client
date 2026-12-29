package dev.visual.fabric.ui;

import net.minecraft.client.gui.DrawContext;

/** Render-thread transform for one projected triangle in the studio preview. */
final class StudioBasis {
    private StudioBasis(){}
    private static final org.joml.Matrix4f basis=new org.joml.Matrix4f();
    static void set(DrawContext ctx, float x,float y,float ux,float uy,float vx,float vy){
        basis.identity().m00(ux).m01(uy).m10(vx).m11(vy).m30(x).m31(y);
        ctx.getMatrices().peek().getPositionMatrix().mul(basis);
    }
}
