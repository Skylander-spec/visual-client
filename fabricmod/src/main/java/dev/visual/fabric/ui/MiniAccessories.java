package dev.visual.fabric.ui;

import dev.visual.fabric.MiniAnimation;
import dev.visual.fabric.MiniMe;
import net.minecraft.client.model.*;
import net.minecraft.client.render.entity.model.EntityModel;
import net.minecraft.client.render.entity.state.LivingEntityRenderState;
import net.minecraft.util.Identifier;

/** Accessories have their own model and pose, including on deferred renderers. */
public final class MiniAccessories extends EntityModel<MiniAccessories.Pose> {
    public static final Identifier TEXTURE = Identifier.of("visualsfabric", "textures/cosmetic_palette.png");
    public static final class Pose extends LivingEntityRenderState {
        int hat, scarf, shoes;
        boolean seated, wings;
        float step, movement;
    }
    public final Pose pose = new Pose();
    /** Wurzelteil fuer Aufrufer ausserhalb eines Renderers (Ich-Perspektive). */
    public ModelPart teile() { return getRootPart(); }
    private final ModelPart head, rightLeg, leftLeg, body;
    public MiniAccessories() {
        super(shape());
        head=getRootPart().getChild("head"); body=getRootPart().getChild("body");
        rightLeg=getRootPart().getChild("rightLeg"); leftLeg=getRootPart().getChild("leftLeg");
    }
    public void capture(LivingEntityRenderState source) {
        var c=MiniMe.config();
        pose.age=source.age; pose.hat=c.miniMeHut; pose.scarf=c.miniMeScarf;
        pose.shoes=c.miniMeShoes; pose.wings=c.miniMeFluegel;
        pose.seated=MiniMe.sitzt(); pose.step=MiniMe.schritt(); pose.movement=MiniMe.bewegung();
    }
    private static ModelPartBuilder color(int i) { return ModelPartBuilder.create().uv(i%4*64,i/4*64); }
    private static ModelPart shape() {
        ModelData data=new ModelData(); var root=data.getRoot();
        var head=root.addChild("head",ModelPartBuilder.create(),ModelTransform.NONE);
        huete(head,-8,4,4,0);
        var body=root.addChild("body",ModelPartBuilder.create(),ModelTransform.NONE);
        for(int i=1;i<=3;i++) {
            int col=i==1?2:i==2?9:7;
            body.addChild("scarf"+i,color(col).cuboid(-4.5f,-.4f,-2.5f,9,2.5f,5)
                    .cuboid(1,2,-2.7f,2.3f,6,1),ModelTransform.NONE);
        }
        for(int side:new int[]{-1,1}) {
            var leg=root.addChild(side==-1?"rightLeg":"leftLeg",ModelPartBuilder.create(),ModelTransform.of(side*1.9f,12,0,0,0,0));
            for(int i=1;i<=3;i++) {
                var boot=leg.addChild("shoe"+i,color(i==1?2:i==2?9:1).cuboid(-2.2f,8.5f,-2.8f,4.4f,3.7f,5),ModelTransform.NONE);
                if(i==3) boot.addChild("ears",color(2).cuboid(-1.5f,6.5f,-2.2f,1,3,1).cuboid(.5f,6.5f,-2.2f,1,3,1),ModelTransform.NONE);
            }
            body.addChild("wing"+side,color(6).cuboid(side<0?-10:0,-3,0,10,13,1),ModelTransform.of(side*2,3,2.8f,0,0,0));
        }
        return TexturedModelData.of(data,256,256).createModel();
    }

    /**
     * Die neun Huete, passend fuer jeden Kopf - Mensch wie Tier.
     * top = Oberkante des Kopfes (y waechst nach unten), hx/hz = halbe
     * Breite/Tiefe, z = Mitte des Kopfes in der Tiefe. Die Reihenfolge
     * folgt MiniMe.HUT_NAMEN, sichtbar ist nur "hat" + gewaehlter Index.
     */
    static void huete(ModelPartData kopf, float top, float hx, float hz, float z) {
        float x0=-hx-.4f, z0=z-hz-.4f, w=2*hx+.8f, d=2*hz+.8f;
        ModelTransform n=ModelTransform.NONE;
        // 1 Goldkrone: Reif, Zacken vorn und hinten, ein Stein
        var krone=kopf.addChild("hat1",color(4).cuboid(x0,top-2,z0,w,2,d),n);
        float[] zx={x0,-.6f,x0+w-1.2f};
        for(int i=0;i<3;i++) {
            krone.addChild("zv"+i,color(4).cuboid(zx[i],top-3.6f,z0,1.2f,1.6f,1.2f),n);
            krone.addChild("zh"+i,color(4).cuboid(zx[i],top-3.6f,z0+d-1.2f,1.2f,1.6f,1.2f),n);
        }
        krone.addChild("stein",color(2).cuboid(-.7f,top-1.6f,z0-.3f,1.4f,1.2f,.3f),n);
        // 2 Schildkroetenpanzer: zweistufige Kuppel
        kopf.addChild("hat2",color(7).cuboid(x0,top-1.2f,z0,w,1.5f,d),n)
                .addChild("kuppel",color(7).cuboid(x0+1,top-2.6f,z0+1,w-2,1.5f,d-2),n);
        // 3 Kuerbis mit Stiel
        kopf.addChild("hat3",color(14).cuboid(x0-.1f,top-2.8f,z0-.1f,w+.2f,3,d+.2f),n)
                .addChild("stiel",color(7).cuboid(-.6f,top-4.4f,z-.6f,1.2f,1.6f,1.2f),n);
        // 4 Torte: Boden, Zuckerguss, Kerze mit Flamme
        var torte=kopf.addChild("hat4",color(15).cuboid(x0+1,top-3,z0+1,w-2,3,d-2),n);
        torte.addChild("guss",color(2).cuboid(x0+.8f,top-3.6f,z0+.8f,w-1.6f,.8f,d-1.6f),n);
        torte.addChild("kerze",color(1).cuboid(-.4f,top-5.4f,z-.4f,.8f,1.8f,.8f),n);
        torte.addChild("flamme",color(4).cuboid(-.3f,top-6.1f,z-.3f,.6f,.7f,.6f),n);
        // 5 Blumenkranz
        var kranz=kopf.addChild("hat5",color(7).cuboid(x0,top-.9f,z0,w,1,d),n);
        float[] fx={-hx+.2f,-1,hx-2.2f};
        for(int i=0;i<3;i++) kranz.addChild("blume"+i,color(i==1?1:2).cuboid(fx[i],top-1.6f,z0-.4f,2,2,.6f),n);
        kranz.addChild("blumeH",color(2).cuboid(-1,top-1.6f,z0+d-.2f,2,2,.6f),n);
        // 6-9: Drachenhoerner, Muetze, Katzen- und Hasenohren
        var hoerner=kopf.addChild("hat6",ModelPartBuilder.create(),n);
        var muetze=kopf.addChild("hat7",color(9).cuboid(x0+.2f,top-1.8f,z0+.2f,w-.4f,2.3f,d-.4f),n);
        muetze.addChild("oben",color(9).cuboid(x0+1.2f,top-3,z0+1.2f,w-2.4f,1.3f,d-2.4f),n);
        muetze.addChild("rand",color(1).cuboid(x0,top-.3f,z0,w,1,d),n);
        muetze.addChild("pom",color(1).cuboid(-1.5f,top-4.8f,z-1.5f,3,2,3),n);
        // 10 Rote Muetze ohne Bommel, mit Umschlag
        var rot=kopf.addChild("hat10",color(8).cuboid(x0+.2f,top-1.8f,z0+.2f,w-.4f,2.3f,d-.4f),n);
        rot.addChild("oben",color(8).cuboid(x0+1.2f,top-3,z0+1.2f,w-2.4f,1.3f,d-2.4f),n);
        rot.addChild("umschlag",color(8).cuboid(x0-.1f,top-.4f,z0-.1f,w+.2f,1.3f,d+.2f),n);
        var katze=kopf.addChild("hat8",color(0).cuboid(x0,top-.5f,z-.5f,w,.6f,1),n);
        var hase=kopf.addChild("hat9",color(1).cuboid(x0,top-.5f,z-.5f,w,.6f,1),n);
        for(int side:new int[]{-1,1}) {
            float ex=side<0?-hx+.6f:hx-2.6f;
            hoerner.addChild("horn"+side,color(5).cuboid(ex+.3f,top-4.5f,z-.7f,1.4f,4.5f,1.4f),n);
            hoerner.addChild("spitze"+side,color(6).cuboid(ex+.5f,top-5.5f,z-.5f,1,1,1),n);
            katze.addChild("ohr"+side,color(0).cuboid(ex,top-3,z-1,2,3,2),n);
            katze.addChild("innen"+side,color(2).cuboid(ex+.5f,top-2.4f,z-1.1f,1,1.8f,.2f),n);
            hase.addChild("ohr"+side,color(1).cuboid(ex,top-7,z-.8f,2,7,1.6f),n);
            hase.addChild("innen"+side,color(2).cuboid(ex+.5f,top-6.3f,z-.9f,1,5.5f,.2f),n);
        }
    }
    @Override public void setAngles(Pose s) {
        super.setAngles(s);
        head.pitch=MiniAnimation.headPitch(s.age)+(s.seated?.14f:0);
        head.yaw=MiniAnimation.headYaw(s.age); head.roll=MiniAnimation.headRoll(s.age);
        for(int i=1;i<MiniMe.HUT_NAMEN.length;i++) head.getChild("hat"+i).visible=s.hat==i;
        for(int i=1;i<=3;i++) {
            body.getChild("scarf"+i).visible=s.scarf==i;
            rightLeg.getChild("shoe"+i).visible=s.shoes==i;
            leftLeg.getChild("shoe"+i).visible=s.shoes==i;
        }
        rightLeg.pitch=s.seated?-1.55f+MiniAnimation.legSwing(s.age):(float)Math.cos(s.step*.6662f)*1.4f*s.movement;
        leftLeg.pitch=s.seated?-1.55f-MiniAnimation.legSwing(s.age):(float)Math.cos(s.step*.6662f+Math.PI)*1.4f*s.movement;
        rightLeg.yaw=s.seated?.12f:0;leftLeg.yaw=s.seated?-.12f:0;
        for(int side:new int[]{-1,1}) {
            var wing=body.getChild("wing"+side);wing.visible=s.wings;
            wing.yaw=side*(.35f+(float)Math.sin(s.age*.22f)*.25f);
        }
    }
}
