package dev.visual.fabric;

import java.io.DataInputStream;
import java.io.IOException;
import java.util.Objects;

/** Shared VFX1 mesh animation library, authored in launcher/scripts/bake-visual-motion.mjs. */
public final class StudioMotion {
    private StudioMotion() {}
    @FunctionalInterface
    public interface Surface { void draw(float[] xyz, int color); }
    private record Clip(int ticks, int count, float[] points, int[] colors) {}
    private static final Clip[] clips = load();
    private static Clip[] load() {
        var clips = new Clip[26];
        try(var in=new DataInputStream(new java.io.BufferedInputStream(Objects.requireNonNull(
                StudioMotion.class.getResourceAsStream("/assets/visualsfabric/visual-motion.bin"))))) {
            if(in.readInt()!=0x56465831 || in.readUnsignedByte()!=25)throw new IOException("VFX1 header");
            for(int i=1;i<clips.length;i++){
                int ticks=in.readUnsignedByte(), count=in.readUnsignedByte(), len=(ticks+1)*count;
                if(ticks<1||ticks>60||count<1||count>180)throw new IOException("VFX1 dimensions");
                var points=new float[len*12];
                var colors=new int[len];
                for(int q=0;q<len;q++){
                    for(int v=0;v<12;v++)points[12*q+v]=in.readShort()/4096f;
                    colors[q]=in.readInt();
                }
                clips[i]=new Clip(ticks,count,points,colors);
            }
            if(in.read()!=-1)throw new IOException("VFX1 trailing data");
        } catch(IOException ex){throw new IllegalStateException(ex);}
        return clips;
    }
    public static int impact(int n,boolean kill){return n==0?0:n+(n>3?(kill?17:14):(kill?3:0));}
    public static int trail(int n){return n==0?0:n+(n>4?19:6);}
    public static boolean combat(int n){return n>0&&(n<=6||(n>=18&&n<=23));}
    public static int duration(int id){return clips[id].ticks;}
    public static void sample(int id,float frame,int tint,float[] temp,Surface surface) {
        if(id<=0||id>=clips.length)return;
        Clip clip=clips[id];
        int i=(int)frame;
        if(frame<0||i>=clip.ticks)return;
        float frac=frame-i;
        int offset=i*clip.count;
        for(int n=offset;n<offset+clip.count;n++){
            int c=clip.colors[n], alpha=c>>>24;
            alpha+=Math.round(((clip.colors[n+clip.count]>>>24)-alpha)*frac);
            if(alpha<=1)continue;
            int rgb=c&0xffffff;
            for(int j=0;j<12;j++){
                int k=n*12+j;
                float a=clip.points[k];
                temp[j]=a+(clip.points[k+12*clip.count]-a)*frac;
            }
            surface.draw(temp,(alpha<<24)|(rgb==0?tint&0xffffff:rgb));
        }
    }
}
