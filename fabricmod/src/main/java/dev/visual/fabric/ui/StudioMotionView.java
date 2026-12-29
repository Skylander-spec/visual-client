package dev.visual.fabric.ui;

import dev.visual.fabric.StudioEffects;
import dev.visual.fabric.StudioSettings;
import dev.visual.fabric.VConfig;
import net.minecraft.client.gui.DrawContext;

import static dev.visual.fabric.ui.StudioCanvas.*;

/** Shared motion language for the quick window, the demo stage and local hit feedback. */
public final class StudioMotionView {
    static final int LEFT=-204, PITCH=50, TILE=186, TOP=99, H=44;
    private static final int[] ICONS={9,10,11,12,31,20,28,23,2};
    private StudioMotionView(){}
    static boolean active(){return VConfig.get().motionMenu!=0&&LauncherLook.motion();}
    static double rate(){return VConfig.get().motionSpeed*.01;}
    static int light(double a){
        return ((int)Math.clamp(a,0,255)<<24)|(0xffffff&StudioEffects.TINT[VConfig.get().motionColor]);
    }
    static String message(String s){return VText.t("motion."+s);}
    static void scene(StudioCanvas b,int i,int x,int y,int w,int h){
        b.tex(NIGHT,x,y,w,h,4+(i%2)*768,4+(i/2)*512,760,504,1536,1024,0xffffffff);
    }
    private static void spark(StudioCanvas b,int x,int y,int r,double a,int col){
        for(int i=0;i<2;i++){
            int v=i==0?r:(int)(r*.7);
            b.spin(x,y,(float)(a+i*Math.PI*.5),-1,-v,2,2*v,134,390,2,2,col);
        }
    }
    // The short light trails move along two sinusoidal arcs. Layout and
    // mouse targets stay fixed, even at the highest animation speed.
    private static void orbit(StudioCanvas b, int mode, double t, double progress, double power){
        double reveal=1-Math.pow(1-Math.min(1,t/.42),3);
        double pulse=Math.sin(progress*Math.PI);
        for(int side=-1;side<=1;side+=2){
            int x0=side<0?-218:1024;
            int y0=341+(int)(198*Math.sin(t*.82+side));
            b.light(x0,y0,(int)(210*reveal),light((98+32*pulse)*power*reveal));
            int len=mode==3?24:11;
            for(int j=len;j>=0;j--){
                double v=t*(mode==3?.29:.16)+side*1.6-j*.012;
                double z=.5+.5*Math.sin(v*2*Math.PI);
                int y=(int)Math.round(30+624*z);
                int x=x0+side*(int)Math.round(reveal*(5+(mode==3?61:31)*Math.sin(z*Math.PI)));
                double f=(1-j/(len+1.))*power*reveal;
                b.light(x,y,mode==3?23:14,light(58*f));
                if(j==0){b.disc(x,y,3,light(240*f));spark(b,x,y,9,(float)t,light(250*f));}
                else b.disc(x,y,j<9?2:1,light(202*f*f));
            }
        }
        if(mode==3){
            for(int j=0;j<20;j++){
                double v=(t*.15+j*.38197)%1;
                int x=-177+(int)(1180*v);
                int y=(j%2==0?4:692)+(j%2==0?-1:1)*(int)(reveal*(8+22*Math.sin(5.2*t+j)));
                spark(b,x,y,2+j%4,t+j,light(174*power*reveal*Math.sin(Math.PI*v)));
            }
        }
    }
    static void header(StudioCanvas b,int page,int previous,double progress,double t){
        VConfig c=VConfig.get();
        double power=c.motionGlow*.01;
        int mode=active()?c.motionMenu:0;
        int accent=light(255);
        if(mode>=2 && power>0)orbit(b,mode,t,progress,power);
        b.round(-226,4,1254,698,29,0x39000000);
        b.panel(-222,1,1246,690,25,0xf9121219);
        b.round(-218,5,217,682,22,0xdd191921);
        b.rect(-30,5,29,682,0xff191921);
        b.rect(-1,20,1,650,0x12ffffff);
        b.rect(24,87,965,1,LINE);
        b.rect(24,608,965,1,LINE);
        b.light(-160,46,87,light(power*63));
        b.icon(0,-195,24,46,accent);
        b.face(-142,36,101,25,403,384,400,99,PAPER);
        b.rect(-199,87,172,1,LINE);
        double factor=1-Math.pow(1-progress,3);
        int target=TOP+PITCH*page;
        int cursor=TOP+(int)Math.round(PITCH*(previous+(page-previous)*factor));
        if(mode!=0 && Math.abs(cursor-target)>2)b.round(LEFT,cursor,TILE,H,14,light(38));
        b.light(LEFT+23,cursor+H/2,67,light(power*93));
        b.round(LEFT,target,TILE,H,13,accent);
        b.round(-220,cursor+9,4,H-18,2,accent);
        for(int i=0;i<StudioSettings.PAGES.length;i++){
            int y=TOP+i*PITCH;
            boolean selected=page==i,over=b.hit(LEFT,y,TILE,H);
            int shift=mode==0?0:(int)Math.round(21*Math.pow(1-Math.clamp(4.5*t-.08*i,0,1),3));
            if(over&&!selected)b.round(LEFT,y,TILE,H,13,0x14ffffff);
            int tx=LEFT+14+shift+(over&&!selected&&mode!=0?4:0);
            b.icon(i<ICONS.length?ICONS[i]:19,tx,y+9,26,selected?INK:over?accent:DIM);
            String name=StudioSettings.text(StudioSettings.PAGES[i].title());
            b.fit(name,tx+39,y+22,19,128-shift,selected?INK:over?PAPER:0xffe6e5f1);
        }
        b.round(LEFT-1,558,TILE+2,113,13,0x3cffffff);
        b.tabArt(page,LEFT,559,TILE,109,false);
        b.face(LEFT,607,TILE,61,208,384,64,64,0x95090b16);
        b.round(LEFT,657,TILE,13,4,0xff191921);
        if(mode>=2)for(int j=0;j<13;j++){
            double f=(t*.32+j*.38197)%1;
            int x=LEFT+12+(int)((151*j+t*8)%157);
            int y=651-(int)(80*f);
            if(j%3==0)spark(b,x,y,4,t+j,light(234*Math.sin(f*Math.PI)*power));
            else b.disc(x,y,1,light(202*Math.sin(f*Math.PI)*power));
        }
        // A readable heading stays anchored while the active rail follows each selection.
        int shift=(int)Math.round(23*Math.pow(1-progress,3));
        b.text(StudioSettings.text(StudioSettings.PAGES[page].title()),24+shift,31,31,PAPER);
        b.fit(StudioSettings.text(StudioSettings.PAGES[page].description()),25+shift,64,17,912-shift,DIM);
        b.round(949,22,44,44,12,b.hit(949,22,44,44)?0x36ff6787:0x10ffffff);
        b.icon(13,957,30,28,b.hit(949,22,44,44)?0xffff7893:PAPER);
        if(mode>=2 && power>0){
            int head=24+(int)(955*((t*.17)%1));
            double f=Math.min(1,(head-24)/100.)*Math.min(1,(985-head)/60.)*power;
            for(int j=0;j<15&&head-6*j>=24;j++)b.rect(head-6*j,86,6,2,light(216*f*(1-j/15.)));
            b.light(head,87,25,light(210*f));
        }
    }
    private static void fringe(StudioCanvas b,int x0,int y0,int w,int h,double u,boolean kill) {
        if(u<0||u>=1||VConfig.get().motionGlow==0)return;
        double force=Math.sin(Math.PI*u)*Math.sqrt(1-u)*VConfig.get().motionGlow*.01;
        int reach=(int)(Math.min(w,h)*(kill?.34:.20));
        for(int side=0;side<2;side++){
            b.light(x0+side*w,y0+(int)(h*.48),(int)(reach*1.14),light(154*force));
            int n=kill?15:8;
            for(int j=0;j<n;j++){
                int x=side*w, y=(int)(h*(.16+.68*j/n));
                float a=(float)Math.atan2(y-h*.5,x-w*.5);
                int r=(int)(reach*(.23+.24*Math.abs(Math.sin(j*45.4)))*force);
                if(r<1)continue;
                b.spin(x0+x,y0+y,a,-r,-h/133,r,Math.max(1,h/66),134,390,2,2,light(51*force));
                b.spin(x0+x,y0+y,a,-r,-h/500,r,Math.max(1,h/250),134,390,2,2,light(198*force));
            }
        }
    }
    public static void edge(DrawContext ctx,int w,int h,double age,boolean kill){
        if((VConfig.get().motionEcho&(kill?2:1))==0||age>=.70)return;
        fringe(new StudioCanvas(ctx,-1,-1,age),0,0,w,h,age/(kill?.7:.42),kill);
    }
    static void preview(StudioCanvas b,double t,double age,boolean kill){
        var c=VConfig.get();
        boolean run=active();
        if(age>2.3){age=run?t%2.24:.52;kill=true;}
        double power=c.motionGlow*.01;
        b.disc(642,123,5,light(255));
        b.text(VText.t("studio.preview"),658,123,18,PAPER);
        b.right(c.motionSpeed+"%",970,123,16,DIM);
        b.ctx.enableScissor(632,152,976,382);
        try{
            scene(b,2,632,152,344,230);
            b.rect(632,152,344,230,0x7d0a0a18);
            b.light(804,259,132,light(power*(100+45*Math.sin(t*4))));
            b.motion(kill?22:18,(float)age*20,804,273,48*c.motionScale/100f,light(255));
            if((c.motionEcho&(kill?2:1))!=0)fringe(b,632,152,344,230,age/(kill?.7:.42),kill);
            if(run&&c.motionMenu>=2&&power>0)for(int j=0;j<16;j++){
                double f=(j*.382+t*.22)%1;
                spark(b,641+j*47%322+(int)(8*Math.sin(t+j)),381-(int)(223*f),2+j%4,t,light(power*224*Math.sin(f*3.14)));
            }
        }finally{b.ctx.disableScissor();}
        b.center(message(run?"duo":"still"),804,408,16,DIM);
        for(int i=0;i<2;i++){
            int x=632+i*178;
            boolean selected=b.hit(x,438,166,50);
            b.round(x,438,166,50,11,selected?ACCENT:SLOT);
            b.icon(16,x+11,451,24,selected?INK:HOT);
            b.center(message(i==0?"slash":"phoenix"),x+94,463,17,selected?INK:PAPER);
        }
    }
}
