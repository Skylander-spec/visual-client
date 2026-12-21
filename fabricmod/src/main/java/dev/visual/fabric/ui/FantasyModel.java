package dev.visual.fabric.ui;

import net.minecraft.client.model.*;
import net.minecraft.client.render.entity.model.EntityModel;
import net.minecraft.client.render.entity.state.LivingEntityRenderState;
import net.minecraft.util.Identifier;

/** Original cosmetic geometry using Minecraft's model and material renderer. */
public final class FantasyModel extends EntityModel<LivingEntityRenderState> {
    private final ModelPart parts;
    private final boolean dragon;
    private final int kind;
    public static final class Pose extends LivingEntityRenderState {
        boolean seated, flying;
        int hat;
        float step, movement;
    }
    public final Pose pose = new Pose();
    public void capture(LivingEntityRenderState source) {
        pose.age = source.age;
        pose.seated = dev.visual.fabric.MiniMe.sitzt();
        pose.flying = !pose.seated && dev.visual.fabric.MiniMe.fliegt(dev.visual.fabric.MiniMe.config());
        pose.step = dev.visual.fabric.MiniMe.schritt();
        pose.movement = dev.visual.fabric.MiniMe.bewegung();
        pose.hat = dev.visual.fabric.MiniMe.config().miniMeHut;
    }
    public final Identifier texture;
    /** Wurzelteil fuer Aufrufer ausserhalb eines Renderers (Ich-Perspektive). */
    public ModelPart teile() { return parts; }

    public FantasyModel(int kind) {
        super(kind == 7 ? shape(true) : cuteShape(kind));
        this.kind = kind;
        this.dragon = kind == 7;
        this.parts = getRootPart();
        texture = Identifier.of("visualsfabric", "textures/cosmetic_palette.png");
    }

    private static ModelPart shape(boolean dragon) {
        ModelData data = new ModelData();
        ModelPartData root = data.getRoot();
        if (dragon) {
            root.addChild("body", color(5).cuboid(-4,-10,-5,8,6,12), ModelTransform.NONE);
            root.addChild("belly", color(15).cuboid(-3,-6,-5.2f,6,2,10), ModelTransform.NONE);
            ModelPartData head = root.addChild("head", color(5).cuboid(-4,-6,-6,8,7,7)
                    .cuboid(-3,-2,-9,6,3,4), ModelTransform.of(0,-11,-5,0,0,0));
            for (int side : new int[]{-1,1}) {
                head.addChild("horn"+side, color(6).cuboid(-.8f,-5,-.8f,1.6f,5,1.6f),
                        ModelTransform.of(side*3,-5,-1,0,0,side*.25f));
                head.addChild("cheek"+side, color(2).cuboid(side*3-1,-1.5f,-6.3f,2,.7f,.4f), ModelTransform.NONE);
                head.addChild("nostril"+side, color(10).cuboid(side*1.5f-.3f,-1,-9.2f,.6f,.5f,.3f), ModelTransform.NONE);
            }
            head.addChild("eyes", color(0).cuboid(-3.3f,-4,-6.3f,1.7f,2,.4f)
                    .cuboid(1.6f,-4,-6.3f,1.7f,2,.4f),ModelTransform.NONE);
            head.addChild("shine", color(1).cuboid(-3,-3.8f,-6.6f,.6f,.8f,.3f)
                    .cuboid(1.9f,-3.8f,-6.6f,.6f,.8f,.3f),ModelTransform.NONE);
            MiniAccessories.huete(head,-6,4,3.5f,-2.5f);
            head.addChild("blink", color(0).cuboid(-3.4f,-2.8f,-6.4f,1.9f,.3f,.4f)
                    .cuboid(1.5f,-2.8f,-6.4f,1.9f,.3f,.4f),ModelTransform.NONE);
            for (int side : new int[]{-1,1}) {
                ModelPartData wing = root.addChild(side==1?"wingLeft":"wingRight",
                        color(5).cuboid(side==1?0:-12,-.5f,-2,12,1,8),
                        ModelTransform.of(side*3,-9,0,0,0,0));
                wing.addChild("membrane",color(6).cuboid(side==1?1:-11,-.7f,-1,10,.3f,6),ModelTransform.NONE);
                wing.addChild("tip",color(1).cuboid(side==1?9:-13,-.8f,-3,4,1.5f,3),ModelTransform.NONE);
            }
            ModelPartData tail=root.addChild("tail",color(5).cuboid(-1.5f,-1.5f,0,3,3,9),ModelTransform.of(0,-7,6,0,0,0));
            tail.addChild("crystal",color(6).cuboid(-2,-2,0,4,4,4),ModelTransform.of(0,0,8,0,0,.6f));
            for(int z=0;z<3;z++) root.addChild("spine"+z,color(6).cuboid(-1,-3,-1,2,3,2),ModelTransform.of(0,-10,z*3,0,0,.35f));
            for (int side : new int[]{-1,1}) for (int z : new int[]{-3,5})
                root.addChild("leg"+side+z,color(5).cuboid(-1.5f,0,-1.5f,3,5,3),ModelTransform.of(side*3,-5,z,0,0,0));
        }
        return TexturedModelData.of(data, dragon ? 256 : 16, dragon ? 256 : 16).createModel();
    }

    private static ModelPartBuilder color(int index) {
        return ModelPartBuilder.create().uv((index % 4) * 64, (index / 4) * 64);
    }

    /** Diese Tiere stehen wie in Minecraft auf vier Beinen; die anderen aufrecht. */
    static boolean vier(int kind) {
        return kind == 1 || kind == 2 || kind == 3 || kind == 4 || kind == 9 || kind == 10 || kind == 15 || kind == 16;
    }
    /** Wie tief der Koerper beim Hinlegen sinkt (Pixel). Axolotl und Schildkroete liegen schon flach. */
    private static float liegeTiefe(int kind) { return kind == 15 || kind == 16 ? 0 : 2.6f; }

    /**
     * Vierbeiner in Minecraft-Richtung: liegender Rumpf, Kopf vorne,
     * vier Beine. Die Vorderbeine heissen "arm", die Hinterbeine "leg" -
     * so laufen sie mit derselben Animation diagonal wie echte Tiere.
     * Bewusst keine Kopie: eigene, weiche Palettenfarben, niedlichere
     * Proportionen (groesserer Kopf).
     */
    private static ModelPart vierbeiner(int kind) {
        ModelData data = new ModelData();
        ModelPartData root = data.getRoot();
        ModelTransform n = ModelTransform.NONE;
        int fur = switch (kind) { case 1 -> 12; case 2 -> 13; case 3, 10 -> 3; case 15 -> 2; case 16 -> 7; default -> 1; };
        int beine = kind == 3 || kind == 9 || kind == 10 ? 0 : fur;
        // Masse je Tier: Rumpf-Breite/-Hoehe/-Laenge, Beinlaenge, Kopfgroesse
        float w = kind == 9 ? 9 : kind == 16 ? 8 : kind == 4 ? 6 : 7;
        float h = kind == 9 ? 7 : kind == 15 ? 3.5f : kind == 16 ? 3 : 6;
        float len = kind == 4 ? 8 : kind == 15 ? 10 : kind == 9 ? 12 : 11;
        float bein = kind == 15 || kind == 16 ? 2.5f : kind == 9 ? 3.5f : 4;
        float kopf = kind == 9 ? 8 : kind == 16 ? 4.5f : 7;
        float unten = -bein, oben = unten - h, vorn = -len / 2, hinten = len / 2;

        root.addChild("body", color(fur).cuboid(-w / 2, oben, vorn, w, h, len), n);
        root.addChild("belly", color(kind == 16 ? 15 : 1).cuboid(-w / 2 + 1, unten - .6f, vorn + 1.5f, w - 2, .7f, len - 3), n);
        if (kind == 1) for (int i = -1; i <= 1; i++)
            root.addChild("stripe" + i, color(0).cuboid(-w / 2 - .05f, oben - .05f, i * 3 - .5f, w + .1f, 1.6f, 1), n);
        if (kind == 2) root.addChild("collar", color(8).cuboid(-w / 2 - .25f, oben - .25f, vorn + .6f, w + .5f, 2.2f, 1.1f), n);
        if (kind == 3 || kind == 10) root.addChild("chest", color(1).cuboid(-2.3f, oben + 1.6f, vorn - .25f, 4.6f, h - 2.2f, .3f), n);
        if (kind == 9) root.addChild("band", color(0).cuboid(-w / 2 - .2f, oben - .2f, vorn + 1.5f, w + .4f, h + .4f, 3.5f), n);
        if (kind == 16) {
            root.addChild("shell", color(11).cuboid(-w / 2 - 1, oben - 3, vorn - .5f, w + 2, 3.5f, len + 1), n);
            root.addChild("shellTop", color(7).cuboid(-w / 2 + .5f, oben - 3.8f, vorn + 1.5f, w - 1, 1, len - 3), n);
            for (int i = -1; i <= 1; i += 2)
                root.addChild("plate" + i, color(11).cuboid(i * 1.8f - 1, oben - 4.2f, -1, 2, .6f, 2), n);
        }

        // Kopf: Drehpunkt am Hals, vorne ist -z
        float kh = kind == 15 ? 4 : kopf * .85f, kw = kopf, kt = kind == 15 ? 5 : kopf * .8f;
        ModelPartData head = root.addChild("head", color(fur).cuboid(-kw / 2, -kh, -kt, kw, kh, kt),
                ModelTransform.of(0, oben + (kind == 16 ? 1.5f : 1), vorn + .5f, 0, 0, 0));
        float front = -kt;
        int schnauze = kind == 2 ? 15 : kind == 15 || kind == 16 ? -1 : 1;
        if (schnauze >= 0) {
            float sl = kind == 3 ? 2.2f : 1.3f;
            head.addChild("muzzle", color(schnauze).cuboid(-1.8f, -kh * .42f, front - sl, 3.6f, kh * .36f, sl), n);
            head.addChild("nose", color(kind == 1 || kind == 4 ? 2 : 0).cuboid(-.6f, -kh * .44f, front - sl - .25f, 1.2f, .8f, .3f), n);
        } else {
            head.addChild("muzzle", ModelPartBuilder.create(), n);
            head.addChild("nose", color(0).cuboid(-.8f, -kh * .35f, front - .2f, 1.6f, .3f, .3f), n);
        }
        if (kind == 2) head.addChild("tongue", color(2).cuboid(-.6f, -kh * .1f, front - 1.1f, 1.2f, .8f, .9f), n);
        if (kind == 1) for (int side : new int[]{-1, 1})
            head.addChild("whiskers" + side, color(0).cuboid(side < 0 ? -4.2f : 1.4f, -kh * .3f, front - .9f, 2.8f, .2f, .2f), n);
        if (kind == 10) for (int side : new int[]{-1, 1})
            head.addChild("mark" + side, color(1).cuboid(side * kw * .28f - .9f, -kh * .55f, front - .1f, 1.8f, 1.6f, .3f), n);
        if (kind == 15) for (int side : new int[]{-1, 1}) for (int g = 0; g < 3; g++)
            head.addChild("gill" + side + g, color(8).cuboid(-.4f, -3.2f, -.4f, .8f, 3.2f, .8f),
                    ModelTransform.of(side * (kw / 2), -kh + .6f + g * 1.2f, -kt * .4f, 0, 0, side * (1.1f + g * .35f)));

        ModelPartBuilder eyes = color(0), blink = color(0);
        float ey = kind == 15 ? -kh * .8f : -kh * .72f, ez = front - .3f;
        for (int side : new int[]{-1, 1}) {
            float ex = side * kw * (kind == 15 ? .36f : .24f);
            if (kind == 9) head.addChild("patch" + side, color(0).cuboid(ex - 1.4f, ey - .6f, front - .15f, 2.8f, 2.8f, .3f), n);
            eyes.cuboid(ex - .7f, ey, ez, 1.4f, 1.6f, .4f);
            blink.cuboid(ex - 1, ey + .9f, ez - .05f, 2, .35f, .4f);
            head.addChild("shine" + side, color(1).cuboid(ex - .45f, ey + .1f, ez - .25f, .45f, .6f, .3f), n);
            if (kind != 15 && kind != 16)
                head.addChild("cheek" + side, color(2).cuboid(side * kw * .36f - .5f, -kh * .35f, front - .15f, 1, .5f, .3f), n);
            ModelPartBuilder ohr = color(kind == 9 ? 0 : fur);
            if (kind == 1) ohr.cuboid(-1, -2, -.6f, 2, 2, 1.2f).cuboid(-.5f, -2.8f, -.4f, 1, .8f, .8f);
            else if (kind == 3 || kind == 10) ohr.cuboid(-1.2f, -2.6f, -.6f, 2.4f, 2.6f, 1.2f).cuboid(-.6f, -3.4f, -.4f, 1.2f, .8f, .8f);
            else if (kind == 4) ohr.cuboid(-.8f, -6, -.5f, 1.6f, 6, 1);
            else if (kind == 9) ohr.cuboid(-1.1f, -1.6f, -.6f, 2.2f, 1.6f, 1.2f);
            else if (kind == 2) ohr = color(3).cuboid(-.6f, 0, -1.2f, 1.2f, 4, 2.4f);
            ModelTransform ohrPos = kind == 2 ? ModelTransform.of(side * (kw / 2 + .5f), -kh + .6f, -kt * .45f, 0, 0, 0)
                    : ModelTransform.of(side * kw * .3f, -kh, -kt * .45f, 0, 0, side * .12f);
            ModelPartData ear = head.addChild("ear" + side, ohr, ohrPos);
            if (kind == 1 || kind == 4 || kind == 10)
                ear.addChild("inner", color(kind == 10 ? 1 : 2).cuboid(-.4f, kind == 4 ? -5.4f : -1.7f, -.75f, .8f, kind == 4 ? 4.8f : 1.4f, .2f), n);
            if (kind == 3) ear.addChild("tip", color(0).cuboid(-.65f, -3.5f, -.45f, 1.3f, .9f, .9f), n);

            // Beine: vorne "arm", hinten "leg"
            float bx = side * (w / 2 - 1.3f) * (kind == 15 || kind == 16 ? 1.25f : 1);
            float bw = kind == 9 ? 3 : kind == 16 ? 2.8f : 2.4f;
            float spreiz = kind == 15 ? side * -.6f : 0;
            ModelPartData arm = root.addChild("arm" + side, color(beine).cuboid(-bw / 2, 0, -bw / 2, bw, bein, bw),
                    ModelTransform.of(bx, unten, vorn + 2, 0, 0, spreiz));
            ModelPartData leg = root.addChild("leg" + side, color(beine).cuboid(-bw / 2, 0, -bw / 2, bw, bein, bw),
                    ModelTransform.of(bx, unten, hinten - 2, 0, 0, spreiz));
            if (kind == 1 || kind == 2 || kind == 3 || kind == 4 || kind == 9 || kind == 10)
                for (ModelPartData pfote : new ModelPartData[]{arm, leg})
                    pfote.addChild("pad", color(2).cuboid(-bw / 2 + .5f, bein - .8f, -bw / 2 - .2f, bw - 1, .6f, .3f), n);
            root.addChild("wing" + side, ModelPartBuilder.create(), n);
        }
        head.addChild("eyes", eyes, n);
        head.addChild("blink", blink, n);

        // Schwanz: nach hinten, leicht angehoben
        float sl = kind == 1 ? 8 : kind == 3 ? 7 : kind == 10 ? 8 : kind == 2 ? 5 : kind == 15 ? 8 : 2;
        float sd = kind == 3 ? 3.4f : kind == 10 ? 2.8f : kind == 1 ? 1.4f : kind == 15 ? 1.2f : 2;
        float hebung = kind == 1 ? .45f : kind == 2 ? .6f : kind == 15 ? 0 : kind == 16 ? -.3f : .35f;
        ModelPartData tail = root.addChild("tail", color(fur).cuboid(-sd / 2, -sd / 2, 0, sd, sd, sl),
                ModelTransform.of(0, oben + 1.2f, hinten - .3f, hebung, 0, 0));
        if (kind == 3) tail.addChild("tip", color(1).cuboid(-sd / 2 - .1f, -sd / 2 - .1f, sl - 2, sd + .2f, sd + .2f, 2.2f), n);
        if (kind == 10) for (int r = 1; r <= 3; r++)
            tail.addChild("ring" + r, color(15).cuboid(-sd / 2 - .1f, -sd / 2 - .1f, r * 2f - .5f, sd + .2f, sd + .2f, 1), n);
        if (kind == 4 || kind == 9) tail.addChild("puff", color(1).cuboid(-1.5f, -1.5f, 0, 3, 3, 2.2f), n);
        if (kind == 15) tail.addChild("fin", color(2).cuboid(-.2f, -2.4f, 1, .4f, 4.8f, sl - 1), n);

        MiniAccessories.huete(head, -kh, kw / 2, kt / 2, -kt / 2);
        return TexturedModelData.of(data, 256, 256).createModel();
    }

    private static ModelPart cuteShape(int kind) {
        if (vier(kind)) return vierbeiner(kind);
        ModelData data = new ModelData();
        ModelPartData root = data.getRoot();
        int fur = switch(kind) {
            case 1 -> 12; case 2 -> 13; case 3,10 -> 3; case 5 -> 9;
            case 6,14 -> 4; case 11, 17 -> 0; case 13 -> 6; case 15 -> 2; case 16 -> 7; default -> 1;
        };
        boolean ender = kind == 17;
        int limbs = kind == 3 || kind == 9 || kind == 10 || kind == 11 ? 0 : kind == 2 ? 3 : fur;
        int feet = kind == 5 || kind == 6 || kind == 11 ? 14 : limbs;
        // Enderling: schmaler Rumpf auf langen Beinen, wie ein kleiner Enderman
        root.addChild("body", ender ? color(fur).cuboid(-3.5f,-12,-2,7,5,4) : color(fur).cuboid(-5,-12,-3.5f,10,10,7), ModelTransform.NONE);
        root.addChild("belly", ender ? ModelPartBuilder.create() : color(kind == 8 ? 6 : 1).cuboid(-3.5f,-10,-3.7f,7,7,1), ModelTransform.NONE);
        ModelPartData head = root.addChild("head", color(fur).cuboid(-5,-7,-5,10,8,8),
                ModelTransform.of(0,-13,-.5f,0,0,0));
        boolean bird = kind == 5 || kind == 6 || kind == 11;
        if (!ender) {
            head.addChild("muzzle", color(1).cuboid(-3,-3,-5.4f,6,3,1), ModelTransform.NONE);
            head.addChild("nose", color(bird ? 14 : kind==1 || kind==4 || kind==12 ? 2 : 0)
                    .cuboid(-1,-2.5f,kind==2 || kind==3 ? -6.7f : -6,2,1.4f,bird?2.5f:1), ModelTransform.NONE);
        }
        if(kind==2 || kind==3) head.addChild("snout",color(15).cuboid(-2.5f,-3,-6.2f,5,3,1),ModelTransform.NONE);
        if(kind==2) root.addChild("collar",color(8).cuboid(-5.2f,-12,-3.7f,10.4f,1.5f,7.4f),ModelTransform.NONE);
        if(kind==1) for(int side:new int[]{-1,1})
            head.addChild("whiskers"+side,color(0).cuboid(side<0?-6:-0f,-2.4f,-5.5f,6,.2f,.2f),ModelTransform.NONE);
        if(kind==6) head.addChild("crest",color(14).cuboid(-1,-10,-1,2,4,2),ModelTransform.NONE);
        if(kind==13) head.addChild("crown",color(4).cuboid(-3,-8,-1,6,1,2).cuboid(-.7f,-10,-1,1.4f,2,2),ModelTransform.NONE);
        if(kind==14) {
            root.addChild("stripes",color(0).cuboid(-5.15f,-9,-3.6f,10.3f,1.5f,7.2f).cuboid(-5.15f,-5,-3.6f,10.3f,1.5f,7.2f),ModelTransform.NONE);
            for(int side:new int[]{-1,1}) head.addChild("antenna"+side,color(0).cuboid(-.4f,-4,-.4f,.8f,4,.8f),ModelTransform.of(side*2.5f,-7,0,0,0,side*.3f));
        }
        if(kind==1) for(int i=-1;i<=1;i++)
            head.addChild("stripe"+i,color(0).cuboid(i*2-.4f,-7.2f,-4,.8f,.3f,5),ModelTransform.NONE);
        if(kind==2) root.addChild("spot",color(15).cuboid(2,-10,-3.6f,2.5f,3,.3f),ModelTransform.NONE);
        if(kind==8) {
            for(int side:new int[]{-1,1}) {
                root.addChild("puff"+side,color(1).cuboid(side<0?-7:5,-10,-3,2,5,5),ModelTransform.NONE);
                head.addChild("crystal"+side,color(6).cuboid(side*2.8f-.7f,-10,-1.5f,1.4f,3,1.4f),ModelTransform.NONE);
            }
            root.addChild("puffTop",color(1).cuboid(-3,-13.5f,-2.5f,6,2,5),ModelTransform.NONE);
        }
        if(kind==11) head.addChild("face",color(1).cuboid(-3.5f,-5.5f,-5.2f,7,5,.3f),ModelTransform.NONE);
        if(kind==16) root.addChild("shellTop",color(7).cuboid(-4,-13,2,8,1.5f,4),ModelTransform.NONE);
        if(kind==16) {
            root.addChild("shell",color(11).cuboid(-5.5f,-12,1,11,10,6),ModelTransform.NONE);
            root.addChild("shellMark",color(7).cuboid(-2.5f,-10,7,5,5,.5f),ModelTransform.NONE);
        }
        ModelPartBuilder eyes = color(ender ? 5 : 0), blink = color(0);
        for (int side : new int[]{-1,1}) {
            if (kind == 9) head.addChild("patch"+side, color(0).cuboid(side*2.7f-1.6f,-5.5f,-5.15f,3.2f,3.5f,.3f), ModelTransform.NONE);
            float ex = side*2.7f;
            if (ender) {
                // Endermans Augen: breit, lila, mit hellem Kern
                eyes.cuboid(ex-1.6f,-4.2f,-5.55f,3.2f,1.2f,.4f);
                blink.cuboid(ex-1.7f,-4.3f,-5.6f,3.4f,1.4f,.4f);
                head.addChild("shine"+side, color(1).cuboid(ex-.6f+side*.3f,-4.05f,-5.75f,1.2f,.9f,.3f), ModelTransform.NONE);
            } else {
                eyes.cuboid(ex-.7f,-4.6f,-5.55f,1.4f,1.7f,.4f);
                blink.cuboid(ex-1,-3.7f,-5.6f,2,.35f,.4f);
                head.addChild("shine"+side, color(1).cuboid(ex-.5f,-4.5f,-5.8f,.45f,.65f,.3f), ModelTransform.NONE);
                head.addChild("cheek"+side, color(2).cuboid(side*3.5f-.6f,-2.8f,-5.2f,1.2f,.6f,.3f), ModelTransform.NONE);
            }
            ModelPartBuilder ear = color(limbs);
            if(kind==2) ear.cuboid(side<0?-2:0,0,-1,2,7,3);
            else if(kind==4 || kind==12) ear.cuboid(-1.5f,-8,-1,3,9,2.5f);
            else if(kind==1 || kind==3) ear.cuboid(-1.5f,-4,-1,3,4,2).cuboid(-.8f,-5,-.7f,1.6f,1,1.4f);
            else if(kind==9 || kind==10) ear.cuboid(-1.5f,-3,-1,3,4,2.5f);
            head.addChild("ear"+side,ear,ModelTransform.of(side*3.8f,-7,0,0,0,side*(kind==2?-.13f:.08f)));
            if(kind==15) head.addChild("gill"+side,color(8).cuboid(-.5f,-3,-.5f,1,7,1)
                    .cuboid(side<0?-3:0,-2,-.5f,3,1,1).cuboid(side<0?-3:0,1,-.5f,3,1,1),ModelTransform.of(side*5.4f,-3,0,0,0,side*.2f));
            ModelPartData leg = ender
                    ? root.addChild("leg"+side, color(fur).cuboid(-1,0,-1,2,7,2), ModelTransform.of(side*1.8f,-7,0,0,0,0))
                    : root.addChild("leg"+side, color(feet).cuboid(-2,0,-2.5f,4,4,5), ModelTransform.of(side*2.8f,-4,0,0,0,0));
            if(kind==1 || kind==2 || kind==3 || kind==4 || kind==9 || kind==10 || kind==12)
                leg.addChild("pad",color(2).cuboid(-1.2f,2.6f,-2.7f,2.4f,1,.3f),ModelTransform.NONE);
            if (ender) root.addChild("arm"+side, color(fur).cuboid(-.8f,-1,-.8f,1.6f,9,1.6f), ModelTransform.of(side*4.3f,-11.5f,0,0,0,side*-.12f));
            else root.addChild("arm"+side, color(limbs).cuboid(-1.5f,-1,-1.5f,3,6,3), ModelTransform.of(side*5,-10,0,0,0,side*-.15f));
        }
        head.addChild("eyes", eyes, ModelTransform.NONE);
        head.addChild("blink", blink, ModelTransform.NONE);
        ModelPartData tail=root.addChild("tail",ender ? ModelPartBuilder.create() : color(fur).cuboid(-1.5f,-1.5f,0,3,3,
                kind==1 || kind==2 || kind==3 || kind==10 || kind==15 ? 8 : kind==8 ? 5 : 3),ModelTransform.of(0,-4,3,0,0,0));
        if(kind==4 || kind==12) tail.addChild("puff",color(1).cuboid(-2,-2,1,4,4,3),ModelTransform.NONE);
        if(kind==8) tail.addChild("wisp",color(6).cuboid(-1,-1,4,2,2,2.5f),ModelTransform.NONE);
        if(kind==14) tail.addChild("stinger",color(0).cuboid(-.5f,-.5f,3,1,1,1.5f),ModelTransform.NONE);
        if(kind==15) tail.addChild("fin",color(2).cuboid(-.3f,-3,1,.6f,6,7),ModelTransform.NONE);
        if(kind==3 || kind==10) tail.addChild("tip",color(1).cuboid(-1.7f,-1.7f,5,3.4f,3.4f,3.5f),ModelTransform.NONE);
        for(int side:new int[]{-1,1}) root.addChild("wing"+side,
                kind==5 || kind==6 || kind==8 || kind==13 || kind==14 ? color(kind==5?5:kind==8?6:1).cuboid(side<0?-7:0,-1,-1,7,2,4) : color(1),
                ModelTransform.of(side*4.8f,-10,1,0,0,0));
        MiniAccessories.huete(head,-7,5,4,-1);
        return TexturedModelData.of(data,256,256).createModel();
    }

    @Override public void setAngles(LivingEntityRenderState state) {
        super.setAngles(state);
        if (kind != 7) {
            ModelPart head = parts.getChild("head");
            for (int i = 1; i < dev.visual.fabric.MiniMe.HUT_NAMEN.length; i++) head.getChild("hat" + i).visible = pose.hat == i;
            head.pitch = dev.visual.fabric.MiniAnimation.headPitch(state.age);
            head.yaw = dev.visual.fabric.MiniAnimation.headYaw(state.age);
            head.roll = dev.visual.fabric.MiniAnimation.headRoll(state.age);
            float blink = (state.age + kind*13) % 83;
            boolean open = blink > 4;
            head.getChild("eyes").visible = open;
            head.getChild("blink").visible = !open;
            head.getChild("shine-1").visible = open;
            head.getChild("shine1").visible = open;
            float walking = (float) Math.sin(pose.step * .6662f) * pose.movement;
            boolean vier = vier(kind);
            if (vier && pose.seated) dev.visual.fabric.Compat.senken(parts, liegeTiefe(kind));
            for (int side : new int[]{-1, 1}) {
                if (vier && pose.seated && liegeTiefe(kind) > 0) {
                    parts.getChild("leg" + side).pitch = 1.45f;
                    parts.getChild("arm" + side).pitch = -1.45f;
                    continue;
                }
                parts.getChild("leg" + side).pitch = pose.seated && !vier ? -1.35f + (float) Math.sin(state.age * .12) * .08f * side : walking * side;
                parts.getChild("arm" + side).pitch = -walking * side;
            }
            if(!vier && pose.movement < .05f && !pose.flying)
                parts.getChild("arm-1").roll = dev.visual.fabric.MiniAnimation.greeting(state.age + kind*13) * -1.8f;
            for(int side:new int[]{-1,1}) {
                head.getChild("ear"+side).roll += side*(float)Math.sin(state.age*.1f)*.06f;
                parts.getChild("wing"+side).roll = side * (pose.flying ? .35f+(float)Math.sin(state.age*.55f)*.65f : -.3f);
                if(pose.flying && !vier) parts.getChild("leg"+side).pitch = .3f;
            }
            parts.getChild("tail").yaw = (float) Math.sin(state.age * (kind==2?.3f:.1f)) * (kind==2?.5f:.25f);
            return;
        }
        if(dragon) {
            ModelPart head=parts.getChild("head");
            boolean open=(state.age+19)%97>4;
            head.getChild("eyes").visible=open;
            head.getChild("shine").visible=open;
            head.getChild("blink").visible=!open;
            for (int i = 1; i < dev.visual.fabric.MiniMe.HUT_NAMEN.length; i++) head.getChild("hat" + i).visible = pose.hat == i;
            for(int side:new int[]{-1,1}) for(int z:new int[]{-3,5})
                parts.getChild("leg"+side+z).pitch = pose.seated ? -1.1f : pose.flying ? .4f :
                    (float)Math.sin(pose.step*.6662f + (side*(z<0?1:-1)>0?0:Math.PI))*pose.movement;
        }
        float flap = (float) Math.sin(state.age * (dragon ? (pose.flying?.38f:.1f) : .08f));
        parts.getChild("wingLeft").roll = -0.25f + flap * (dragon && pose.flying ? .7f : .15f);
        parts.getChild("wingRight").roll = 0.25f - flap * (dragon && pose.flying ? .7f : .15f);
        parts.getChild("tail").yaw = (float) Math.sin(state.age * 0.1f) * 0.22f;
        parts.getChild("head").pitch = dev.visual.fabric.MiniAnimation.headPitch(state.age);
        parts.getChild("head").roll = dev.visual.fabric.MiniAnimation.headRoll(state.age);
        parts.getChild("head").yaw = dev.visual.fabric.MiniAnimation.headYaw(state.age);
        if (!dragon) {
            float wave = dev.visual.fabric.MiniAnimation.greeting(state.age);
            parts.getChild("wingRight").roll += wave * (1.0f + (float) Math.sin(state.age * 0.6f) * 0.25f);
        }
    }
}
