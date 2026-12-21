package dev.visual.fabric;

import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.entity.Entity;
import net.minecraft.entity.LivingEntity;
import net.minecraft.client.render.VertexConsumer;
import net.minecraft.client.render.Camera;
import net.minecraft.client.util.math.MatrixStack;
import net.minecraft.sound.SoundEvent;
import net.minecraft.util.Identifier;
import net.minecraft.util.math.Vec3d;

import java.util.ArrayList;
import java.util.LinkedHashMap;

/** Local-only cosmetic feedback. No extra outgoing packets or changes to interaction. */
public final class StudioEffects {
    private StudioEffects() {}
    public static final int[] TINT = {0x50fdca,0xffba3f,0xb589ff,0xff6890,0x6cd6ff};
    private record Hit(long when, Vec3d at) {}
    private static final LinkedHashMap<java.util.UUID,Hit> hits = new LinkedHashMap<>();
    private static final ArrayList<Burst> bursts = new ArrayList<>();
    private static final class Burst {
        final Vec3d at;
        final int kind;
        int age;
        Burst(Vec3d at, int kind) {this.at=at; this.kind=kind;}
    }
    private static Object world;
    private static long ticks, markerStart;
    private static boolean lastGround, killMarker;
    private static Vec3d last;
    private static final float[] scratch = new float[12];
    private static final SoundEvent[] cues = java.util.stream.Stream.of("crystal","bell","chime","click")
            .map(k -> SoundEvent.of(Identifier.of("visualsfabric","studio."+k))).toArray(SoundEvent[]::new);

    private static void checkWorld(MinecraftClient mc) {
        if (world == mc.world && mc.player != null) return;
        world = mc.world;
        hits.clear();
        bursts.clear();
        last = null;
        markerStart = 0;
    }

    public static void damage(MinecraftClient mc, int victim, int cause) {
        checkWorld(mc);
        if (mc.world == null || mc.player == null || victim == mc.player.getId()) return;
        VConfig c = VConfig.get();
        if (hits.isEmpty() && !c.hitParticles && (c.studioHit | c.studioKill | c.studioHitSound | c.studioKillSound | c.studioMarker)==0) return;
        Entity entity = mc.world.getEntityById(victim);
        if (!(entity instanceof LivingEntity)) return;
        hits.remove(entity.getUuid());
        if (cause != mc.player.getId()) return;
        Vec3d at = new Vec3d(entity.getX(),entity.getY()+entity.getHeight()*.53,entity.getZ());
        if (hits.size() >= 32) hits.pollFirstEntry();
        hits.put(entity.getUuid(),new Hit(ticks,at));
        feedback(at,false);
    }

    public static void death(MinecraftClient mc, Entity victim) {
        checkWorld(mc);
        if (victim == null || mc.player == null || victim == mc.player) return;
        Hit hit = hits.remove(victim.getUuid());
        if (hit != null && ticks - hit.when <= 20) feedback(hit.at,true);
    }

    public static void sound(int which) {
        var mc = MinecraftClient.getInstance();
        float volume=VConfig.get().studioVolume/100f;
        if (which<=0 || which>cues.length || volume<=0) return;
        mc.getSoundManager().play(MotionLayer.cue(cues[which-1],volume));
    }

    public static void preview(boolean kill) {
        var p = MinecraftClient.getInstance().player;
        if (p != null) feedback(p.getEyePos().add(p.getRotationVec(1f).multiply(3.2)).add(0,kill&&VConfig.get().studioKill==2?-.60:-.08,0),kill);
    }

    private static void queue(Vec3d at,int kind) {
        if (kind==0) return;
        // Fast movement never evicts an active hit or kill animation.
        if (bursts.size()>=48) {
            int disposable=0;
            while(disposable<bursts.size() && bursts.get(disposable).kind<=6)disposable++;
            if(disposable==bursts.size() && kind>6) return;
            bursts.remove(disposable==bursts.size()?0:disposable);
        }
        bursts.add(new Burst(at,kind));
    }

    private static void feedback(Vec3d at,boolean kill) {
        VConfig c=VConfig.get();
        if (c.studioMarker!=0) {markerStart=System.nanoTime(); killMarker=kill;}
        sound(kill?c.studioKillSound:c.studioHitSound);
        int hit=c.studioHit==0 && c.hitParticles ? 1:c.studioHit;
        queue(at,kill?(c.studioKill==0?0:c.studioKill+3):hit);
    }

    public static void tick(MinecraftClient mc) {
        checkWorld(mc);
        if(mc.player==null || mc.world==null || mc.isPaused())return;
        ticks++;
        if(!hits.isEmpty() && ticks%20==0) hits.values().removeIf(hit -> ticks-hit.when>20);
        for(int i=bursts.size()-1;i>=0;i--){
            Burst b=bursts.get(i);
            if(++b.age>=StudioMotion.duration(b.kind))bursts.remove(i);
        }
        VConfig c=VConfig.get();
        if (c.studioTrail==0 && c.studioSteps==0) {last=null;return;}
        var p=mc.player;
        double x=p.getX(), y=p.getY(), z=p.getZ();
        if (last!=null) {
            double dx=x-last.x,dz=z-last.z,d2=dx*dx+dz*dz,dy=y-last.y;
            if (c.studioSteps==4 && lastGround && !p.isOnGround() && dy>.08 && dy<1 && d2<4) {
                queue(last.add(0,.045,0),17);
            }
            if (d2>.0004 && d2<9 && Math.abs(dy)<2) {
                if(c.studioTrail!=0 && (c.studioTrailSize>1 || ticks%2==0)) {
                    double side=(ticks%2==0?.106:-.106)/Math.sqrt(d2);
                    queue(last.add(dz*side,.10,-dx*side),6+c.studioTrail);
                    if(c.studioTrailSize==3)queue(last.add(dx*.5-dz*side,.16,dz*.5+dx*side),6+c.studioTrail);
                }
                if (p.isOnGround() && ticks%6==0 && c.studioSteps>0 && c.studioSteps<4)
                    queue(last.add(0,.027,0),13+c.studioSteps);
            }
        }
        last=new Vec3d(x,y,z);
        lastGround=p.isOnGround();
    }
    public static boolean visible() {
        var mc=MinecraftClient.getInstance();
        return mc.player!=null && mc.world==world && (dev.visual.fabric.ui.StudioNavDraw.visible() || !bursts.isEmpty() ||
                (VConfig.get().studioOrbit!=0 && !mc.options.getPerspective().isFirstPerson()));
    }
    public static void world(MatrixStack.Entry entry,VertexConsumer target,Camera camera,float delta) {
        var mc=MinecraftClient.getInstance();
        if(!visible())return;
        VConfig c=VConfig.get();
        int rgb=TINT[c.studioColor];
        var eye=Compat.eye(camera);
        dev.visual.fabric.ui.StudioNavDraw.world(entry,target,eye);
        double angle=Math.PI-Math.toRadians(camera.getYaw());
        float cos=(float)Math.cos(angle), sin=(float)Math.sin(angle);
        for (Burst b:bursts) {
            if(eye.squaredDistanceTo(b.at)>64*64)continue;
            draw(b.at.subtract(eye),b.kind,b.age+delta,rgb,cos,sin,entry,target);
        }
        if(c.studioOrbit!=0 && !mc.options.getPerspective().isFirstPerson())
            draw(mc.player.getLerpedPos(delta).subtract(eye),10+c.studioOrbit,ticks%60+delta,rgb,cos,sin,entry,target);
    }
    private static void draw(Vec3d at,int id,float time,int rgb,float cos,float sin,
                             MatrixStack.Entry entry,VertexConsumer target) {
        var mat=entry.getPositionMatrix();
        StudioMotion.sample(id,time,rgb,scratch,(p,col)->{
            for(int j=0;j<12;j+=3) {
                float x=(float)at.x+cos*p[j]+sin*p[j+2];
                float z=(float)at.z-sin*p[j]+cos*p[j+2];
                target.vertex(mat,x,(float)at.y+p[j+1],z).color(col);
            }
        });
    }

    public static void render(DrawContext ctx,int w,int h) {
        if (markerStart==0) return;
        double progress=(System.nanoTime()-markerStart)/(killMarker?480_000_000d:270_000_000d);
        if(progress>=1){markerStart=0;return;}
        VConfig c=VConfig.get();
        if (c.studioMarker==0) return;
        int tint=((int)(255*(1-progress))<<24)|(killMarker?0xffb647:TINT[c.studioColor]);
        int r=6+(int)(Math.sqrt(progress)*(killMarker?11:6)),x=w/2,y=h/2;
        if(c.studioMarker==2) {
            for(int i=0;i<32;i++) {
                double angle=i*Math.PI/16;
                dot(ctx,x+(int)Math.round(Math.cos(angle)*r),y+(int)Math.round(Math.sin(angle)*r),tint);
            }
        } else {
            for(int dx=-1;dx<=1;dx+=2) for(int dy=-1;dy<=1;dy+=2) {
                if(c.studioMarker==1) for(int i=r;i<r+4;i++) dot(ctx,x+i*dx,y+i*dy,tint);
                else for(int i=0;i<=r;i++) dot(ctx,x+dx*i,y+dy*(r-i),tint);
            }
        }
    }
    private static void dot(DrawContext ctx,int x,int y,int tint){ctx.fill(x,y,x+2,y+2,tint);}
}
