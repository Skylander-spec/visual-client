package dev.visual.fabric.ui;

import dev.visual.fabric.Compat;
import dev.visual.fabric.StudioSettings;
import dev.visual.fabric.VConfig;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;

import static dev.visual.fabric.ui.StudioCanvas.*;
import static dev.visual.fabric.ui.StudioMotionView.*;

/** Only the shell and light trail move. Hotbar items and cooldowns keep their native anchors. */
public final class StudioWorldView {
    private static final long ORIGIN = System.nanoTime();
    private static double position;
    private static long changed;
    private static int lastTarget;

    private StudioWorldView() {}

    private static void base(StudioCanvas b, int mode, int x, int y, int w, int h, boolean off) {
        int pad=Math.max(1,h/19);
        if(mode==2 && !off) {
            for(int i=0;i<9;i++){
                int cell=(w-2*pad)/9;
                b.round(x+pad+i*cell+pad,y+pad,cell-pad*2,h-2*pad,h/5,0xe2101019);
            }
            return;
        }
        b.round(x,y,w,h,h/4,mode==3?0x7d070810:0xd90d0f18);
        if(mode==1){
            b.round(x+pad*3,y+1,w-6*pad,pad,pad/2,0x2dffffff);
            if(!off)for(int i=1;i<9;i++)
                b.rect(x+pad+i*(w-2*pad)/9,y+h/3,Math.max(1,pad/2),h/3,0x31ffffff);
        }
    }

    private static void mark(StudioCanvas b, int x, int y, int size, int offset, int mode) {
        int pad=Math.max(1,size/24);
        int color=light(255);
        if(mode!=3) {
            b.round(x+pad,y+pad,size-pad*2,size-pad*2,size/5,light(105));
            b.round(x+pad*2,y+pad*2,size-pad*4,size-pad*4,size/6,0xc80f0f18);
        }
        int cx=x+size/2+offset, cy=y+size-pad*2;
        double glow=VConfig.get().motionGlow*.01;
        if(glow>0){
            b.light(cx,cy-size/4,size*2/3,light(135*glow));
            if(offset!=0 && VConfig.get().worldGlide==2)for(int j=1;j<=6;j++){
                int tx=cx+offset*j/13;
                b.disc(tx,cy-j%3*pad,pad,light(glow*(175-j*20)));
            }
        }
        // The small stationary mark tells the player exactly which slot is active.
        b.round(x+size/3,y+pad,size/3,pad,pad/2,color);
        b.round(cx-size/4,cy-pad,size/2,2*pad,pad,color);
        b.round(cx-size/8,cy-pad,size/4,pad,1,PAPER);
    }

    static void slot(StudioCanvas b,int part,int x,int width,int height,int mode){
        if(part!=3) {
            base(b,mode,0,0,width,height,part==2);
            return;
        }
        long now=System.nanoTime();
        long dt=now-changed;
        var c=VConfig.get();
        if(changed==0 || dt>300_000_000L || !active() || c.worldGlide==0 ||
                Math.abs(lastTarget-x)>161)position=x;
        else position+=(x-position)*(1-Math.exp(-dt*2.7e-8*rate()));
        changed=now;
        lastTarget=x;
        int offset=(int)Math.round((position-x)*3);
        mark(b,2,2,Math.min(width,height)-3,offset,mode);
    }

    // Just a few foreground lights at the edges. Keep the centre clear for aiming.
    private static void motes(StudioCanvas b,int x,int y,int w,int h,double t,int mode) {
        if(mode==0 || !active())return;
        int rgb=mode==1?0xffe684:mode==2?0xff8751:light(255)&0xffffff;
        double glow=VConfig.get().motionGlow*.01;
        for(int j=0;j<20;j++){
            double f=(t*(.063+.012*(j%3))*(mode==2?1.65:1)+j*.381966)%1;
            double d=.027+(j*13%19)*.009+.018*Math.sin(t*1.6+j);
            int px=x+(int)(w*((j&1)==0?d:1-d));
            int py=y+(int)(h*(.93-.88*f));
            double a=Math.sin(Math.PI*f)*(.81+.19*Math.cos(j+t*2));
            int r=Math.clamp(h/260,1,3)+j%2;
            if(glow>0)b.light(px,py,6*r,rgb|((int)(105*a*glow)<<24));
            b.disc(px,py,r,rgb|((int)(217*a)<<24));
            if(mode==3 && j%3==0)b.face(px-3*r,py-3*r,6*r,6*r,80,518,77,77,rgb|((int)(221*a)<<24));
        }
    }

    private static int badge(StudioCanvas b,int x,int y,String fps,String latency) {
        int w=105+(fps.isEmpty()?0:measure(fps,18)+33)+(latency.isEmpty()?0:measure(latency,18)+30);
        b.round(x,y,w,42,15,0xdf0c0e17);
        b.icon(0,x+6,y+5,31,light(255));
        b.text("Visual",x+39,y+21,18,PAPER);
        int tx=x+99;
        if(!fps.isEmpty()){
            b.rect(tx+4,y+11,1,20,0x35ffffff);
            b.text(fps,tx+18,y+21,18,PAPER);
            tx+=measure(fps,18)+33;
        }
        if(!latency.isEmpty()){
            for(int i=0;i<3;i++)b.rect(tx+5*i,y+28-5*(i+1),3,5*(i+1),light(240));
            b.text(latency,tx+19,y+21,18,PAPER);
        }
        return w;
    }

    public static void hud(DrawContext ctx, MinecraftClient mc,int ping) {
        var c=VConfig.get();
        if(c.worldStatus==0 && c.worldAura==0)return;
        double t=(System.nanoTime()-ORIGIN)*1.e-9*rate();
        var b=new StudioCanvas(ctx,-1,-1,t);
        int w=ctx.getScaledWindowWidth(),h=ctx.getScaledWindowHeight();
        Compat.hudPush(ctx);
        try{
            Compat.hudScale(ctx,1f/3);
            motes(b,0,0,w*3,h*3,t,c.worldAura);
            if(c.worldStatus!=0){
                int y=c.keystrokes&&!c.hudPos.containsKey("keystrokes")?66:5;
                String fps=c.worldStatus>1&&!c.fps?mc.getCurrentFps()+" FPS":"";
                String latency=c.worldStatus>1&&!c.ping&&ping>=0&&!mc.isInSingleplayer()?ping+" ms":"";
                int width=badge(b,15,y*3,fps,latency);
                StudioNear.reserve(5,y,(width+2)/3,14);
            }
        }finally{Compat.hudPop(ctx);}
    }

    static void preview(StudioCanvas b,double t) {
        var c=VConfig.get();
        int mode=c.worldGrade;
        b.disc(642,123,5,light(255));
        b.text(VText.t("studio.worldPreview"),658,123,18,PAPER);
        b.right((mode==0?0:c.worldStrength)+"%",970,123,16,DIM);
        b.tex(GRADES,632,152,344,230,0,0,344,230,1720,230,0xffffffff);
        if(mode>0)b.tex(GRADES,632,152,344,230,344*mode,0,344,230,1720,230,0xffffff|((c.worldStrength*255/100)<<24));
        motes(b,632,152,344,230,t,c.worldAura);
        if(c.worldStatus>0)badge(b,643,164,c.worldStatus==2?"FPS":"","");
        if(c.worldHotbar>0){
            base(b,c.worldHotbar,676,338,256,32,false);
            double j=c.worldGlide==0||!active()?4:4+3.99*Math.sin(t*1.88);
            mark(b,678+(int)Math.round(j)*28,339,30,(int)Math.round((j-Math.round(j))*28),c.worldHotbar);
        }
        b.center(StudioSettings.PAGES[8].items()[0].format(mode),804,409,18,DIM);
        for(int i=0;i<2;i++){
            int x=632+178*i;
            boolean over=b.hit(x,438,166,50);
            b.round(x,438,166,50,12,over?light(255):SLOT);
            b.icon(i==0?14:16,x+9,451,24,over?INK:light(255));
            String label=VText.t(i==0?"studio.nextGrade":"studio.viewWorld");
            b.center(label,x+96,463,Math.min(17,17*126/Math.max(1,measure(label,17))),over?INK:PAPER);
        }
    }
}
