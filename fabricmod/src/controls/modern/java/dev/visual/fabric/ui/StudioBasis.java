package dev.visual.fabric.ui;

import net.minecraft.client.gui.DrawContext;

/** Render-thread transform for one projected triangle in the studio preview. */
final class StudioBasis {
    private StudioBasis(){}
    private static final org.joml.Matrix3x2f basis=new org.joml.Matrix3x2f();
    static void set(DrawContext ctx, float x,float y,float ux,float uy,float vx,float vy){
        ctx.getMatrices().mul(basis.set(ux,uy,vx,vy,x,y));
    }
}
