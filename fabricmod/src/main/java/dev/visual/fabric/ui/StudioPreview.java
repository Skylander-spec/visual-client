package dev.visual.fabric.ui;

import dev.visual.fabric.StudioMotion;
import dev.visual.fabric.StudioEffects;
import dev.visual.fabric.VConfig;
import static dev.visual.fabric.ui.StudioCanvas.*;

/** A live display inside the panel. Uses the same motion tracks and settings as the world. */
final class StudioPreview {
    private StudioPreview() {}
    private static String ui(String k){return VText.t("studio."+k);}
    private static String quick(String k){return VText.t("quick."+k);}
    private static final String[] TIPS={"hudTip","styleTip","swordTip","effectTip"};
    private static final String[] KEYS={"W","A","S","D"};
    static void draw(StudioCanvas b,int page,int flags,double time,double start,boolean kill,boolean world) {
        VConfig c=VConfig.get();
        int rgb=StudioEffects.TINT[c.studioColor]|0xff000000;
        b.disc(642,123,5,0xff75e4c4);
        b.text(ui("preview"),658,123,18,PAPER);
        b.right(page==0?"HUD":page==1?"F5":page==2?(c.swordSize+"%"):(c.studioVolume+"%"),968,123,16,DIM);
        int x=632,y=152,w=344,h=230;
        b.ctx.enableScissor(x,y,x+w,y+h);
        try{
            if(page==0 || page==1)b.image(x,y,w,h,time,StudioMotionView.active());
            else if(page==3)StudioMotionView.scene(b,2,x,y,w,h);
            else b.tex(ART,x,y,w,h,(page%2)*768+6,512+6,756,500,1536,1024,0xff746983);
            b.rect(x,y,w,h,page==0?0x33090714:page==1?0x50090714:0xaa0e0e1e);
            b.face(x,y+h-96,w,96,208,384,64,64,0xa5080712);
            switch(page){
                case 0 -> hud(b,flags,time);
                case 1 -> style(b,c,time,time-start,rgb);
                case 2 -> sword(b,c,time,time-start);
                case 3 -> {
                    double elapsed=time-start;
                    if(elapsed>2.35){
                        elapsed=time%2.1;
                        kill=c.studioKill!=0&&(c.studioHit==0||(int)(time/2.1)%2==0);
                    }
                    int id=StudioMotion.impact(kill?c.studioKill:c.studioHit,kill);
                    if(id!=0){
                        float f=(float)(elapsed*20);
                        int life=StudioMotion.duration(id);
                        if(!StudioMotionView.active()&&time-start>2.35)f=life*.32f;
                        if(f<life)b.light(803,268,124,(Math.round(86*(1-f/life))<<24)|(rgb&0xffffff));
                        b.motion(id,f,803,id==5?302:268,(id>=21?48:62)*c.motionScale/100f,rgb);
                    }else b.center(ui("none"),804,270,18,PAPER);
                    if(c.studioMarker!=0 && elapsed<.38)
                        b.icon(c.studioMarker==3?12:31,783,249,42,Math.round((float)(255*(1-elapsed/.38)))<<24 | 0xffffff);
                }
            }
        }finally{b.ctx.disableScissor();}
        String tip=page==0?(world?ui("save"):ui("titleHint")):ui(TIPS[page]);
        b.center(tip,804,408,measure(tip,17)>338?15:17,DIM);
        if(page==3){
            button(b,632,166,quick("tryHit"));
            button(b,810,166,quick("tryKill"));
        }else button(b,632,344,ui(page==0?world?"hudedit":"modules":page==1?"jump":"swing"));
    }
    private static void button(StudioCanvas b,int x,int w,String name){
        boolean hot=b.hit(x,438,w,50);
        b.round(x,438,w,50,12,hot?HOT:0xff39292b);
        int c=hot?INK:HOT;
        int left=x+(w-measure(name,18)-33)/2;
        b.icon(16,left,450,26,c);
        b.text(name,left+32,463,18,c);
    }
    private static void hud(StudioCanvas b,int flags,double t){
        int y=176;
        for(int i=0;i<2;i++)if((flags&(1<<i))!=0){
            String s=i==0?"144 FPS":"8 / 3 CPS";
            int w=measure(s,15)+19;
            b.round(646,y-13,w,27,6,0xc111101b);
            b.text(s,655,y,15,PAPER);
            y+=32;
        }
        if((flags&4)!=0)for(int i=0;i<4;i++){
            int x=i==0?696:663+(i-1)*33,cy=i==0?316:349;
            boolean hot=i==((int)(t*2)%4);
            b.round(x-15,cy-15,30,30,6,hot?ACCENT:0xbf100e19);
            b.center(KEYS[i],x,cy,14,hot?INK:PAPER);
        }
        if((flags&8)!=0){
            b.round(830,163,134,30,6,0xc111101b);
            b.center("172   64   -143",897,178,15,PAPER);
        }
        if((flags&16)!=0){
            b.round(895,340,67,28,8,0xc111101b);
            b.icon(28,901,343,21,PAPER);b.text("C",935,354,15,PAPER);
        }
        if((flags&32)!=0)b.icon(31,788,251,32,PAPER);
    }
    private static void sword(StudioCanvas b,VConfig c,double t,double elapsed){
        double f=Math.clamp((elapsed<2?elapsed:t%2.7)/.63,0.,1.);
        double strike=Math.sin(f*Math.PI);
        float spin=(float)switch(c.swordSwing){
            case 1->360*f;case 2->-52*strike;case 3->8*strike;default->-19*strike;
        };
        float a=(float)Math.toRadians(28+c.swordAngle+spin);
        float scale=c.swordSize*.0082f;
        int px=785+(int)(c.swordX*1.35),py=299-(int)(c.swordY*1.1)+(int)(Math.sin(t*2.7)*3);
        int h=Math.round((float)(202*scale*Math.cos(Math.toRadians(c.swordTilt))*(1+(c.swordSwing==3?.22*strike:0))));
        int w=Math.round(100*scale);
        b.light(804,264,151,0x662eadef);
        b.spin(px,py,a,-w/2,-h*3/4,w,h,882,394,100,202,PAPER);
    }
    private static void style(StudioCanvas b,VConfig c,double t,double elapsed,int tint){
        float jump=elapsed<.82?(float)Math.sin(Math.PI*elapsed/.82):0;
        int x=804+(int)(Math.sin(t*1.5)*5),y=342-Math.round(27*jump);
        b.face(740,331,128,25,64,384,64,64,0x6a090819);
        if(c.studioTrail>0)for(int i=0;i<4*c.studioTrailSize;i++){
            int id=StudioMotion.trail(c.studioTrail);
            b.motion(id,(float)((t*20+i*3)%StudioMotion.duration(id)),x-27-i*10,y-i*3,88,tint);
        }
        if(c.studioSteps>0) {
            int id=13+c.studioSteps;
            b.motion(id,(float)((elapsed<1?elapsed:t%1.35)*20),x,341,73,tint);
        }
        // Small layered studio mannequin, idle blink and trailing sash.
        int bob=(int)(Math.sin(t*3)*2),head=y-110+bob;
        b.round(x-21,y-55,19,55,4,0xff272337);
        b.round(x+2,y-55,19,55,4,0xff322f49);
        b.round(x-25,y-10,23,11,3,0xff161622);
        b.round(x+2,y-10,23,11,3,0xff161622);
        b.round(x-39,y-89+bob,80,42,6,0xff332d48);
        b.round(x-25,y-93+bob,51,54,4,0xff161323);
        b.round(x-31,y-93+bob,63,12,5,tint);
        b.spin(x-23,y-87+bob,(float)(.86+.12*Math.sin(t*3)),-5,0,10,57,134,390,2,2,tint);
        b.round(x-30,head-25,60,54,7,0xff1b1829);
        b.round(x-25,head-15,50,29,6,0xff342f48);
        int eyes=t%3.8<.12?2:11;
        for(int s:new int[]{-1,1})b.round(x+s*12-3,head-eyes/2,6,eyes,3,tint);
        if(c.studioHat!=0){
            int hat=c.studioHat==1?0xffe6a543:c.studioHat==2?0xff484384:0xffffacc1;
            int edge=c.studioHat==2?0xff9789ef:0xffffdc9c;
            int ribbon=c.studioHat==2?0xff72f1ed:0xffbe254b;
            for(int j=0;j<14;j++){
                int r=5+4*j;
                b.rect(x-r,head-48+2*j,2*r,3,j==7||j==8?ribbon:hat);
            }
            b.round(x-62,head-21,124,5,2,edge);
            b.spin(x+48,head-18,(float)(Math.sin(t*3)*.24),-2,0,5,31,134,390,2,2,ribbon);
        }
        if(c.studioOrbit>0)b.motion(10+c.studioOrbit,(float)(t*20%60),x,y,83,tint);
    }
}
