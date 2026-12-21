package dev.visual.fabric.ui;

import dev.visual.fabric.VConfig;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.model.*;
import net.minecraft.client.render.entity.model.EntityModel;
import net.minecraft.client.render.entity.state.LivingEntityRenderState;
import net.minecraft.client.util.math.MatrixStack;
import net.minecraft.util.math.RotationAxis;

/** Separate local head accessory. No recursive player render and no skin changes. */
public final class StudioHat extends EntityModel<StudioHat.Pose> {
    public static final class Pose extends LivingEntityRenderState { int style; }
    public final Pose pose = new Pose();
    public StudioHat() { super(shape()); }

    private static ModelPartBuilder color(int n) { return ModelPartBuilder.create().uv(n%4*64,n/4*64); }
    private static ModelPart shape() {
        ModelData data = new ModelData();
        var root = data.getRoot();
        for (int i=1;i<=3;i++) {
            var hat = root.addChild("hat"+i,ModelPartBuilder.create(),ModelTransform.NONE);
            int straw = i==1 ? 14 : i==2 ? 10 : 2;
            int edge = i==1 ? 4 : i==2 ? 5 : 15;
            int ribbon = i==2 ? 6 : 8;
            // Each tier is a pair of crossed rectangles for an octagonal brim.
            for (int level=0;level<9;level++) {
                float r=10f-level*1.04f, w=r*0.71f;
                int col=level==0||level==8 ? edge : level==5 ? ribbon : straw;
                hat.addChild("ring"+level,color(col).cuboid(-w,-9.25f-level*.76f,-r,w*2,0.84f,2*r)
                    .cuboid(-r,-9.24f-level*.76f,-w,2*r,0.82f,w*2),ModelTransform.NONE);
            }
            var cord = hat.addChild("cord",color(ribbon).cuboid(-.22f,0,-.22f,.44f,4,.44f)
                    .cuboid(-.5f,4,-.5f,1,2.4f,1),ModelTransform.of(8,-8.6f,2,0,0,0));
            cord.addChild("bead",color(edge).cuboid(-.6f,3.8f,-.6f,1.2f,.64f,1.2f),ModelTransform.NONE);
        }
        return TexturedModelData.of(data,256,256).createModel();
    }
    public void place(LivingEntityRenderState state, MatrixStack matrices) {
        pose.age = state.age;
        pose.style = VConfig.get().studioHat;
        var player = MinecraftClient.getInstance().player;
        matrices.multiply(RotationAxis.POSITIVE_Y.rotationDegrees(180f-state.bodyYaw));
        float scale=.9375f * state.baseScale;
        matrices.scale(-scale,-scale,scale);
        boolean crouch = player!=null && player.isInSneakingPose();
        matrices.translate(0,-1.501f+(crouch?.2625f:0),crouch?.2f:0);
        matrices.multiply(RotationAxis.POSITIVE_Y.rotationDegrees(dev.visual.fabric.Compat.headYaw(state)));
        matrices.multiply(RotationAxis.POSITIVE_X.rotationDegrees(state.pitch));
    }
    @Override public void setAngles(Pose s) {
        super.setAngles(s);
        for (int i=1;i<=3;i++) {
            var model=getRootPart().getChild("hat"+i);
            model.visible=s.style==i;
            model.getChild("cord").pitch=(float)Math.sin(s.age*.15f)*.15f;
        }
    }
}
