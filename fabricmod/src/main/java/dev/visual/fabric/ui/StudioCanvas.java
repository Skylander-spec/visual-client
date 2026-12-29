package dev.visual.fabric.ui;

import com.google.gson.Gson;
import dev.visual.fabric.Compat;
import dev.visual.fabric.StudioMotion;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.util.Identifier;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Objects;

/** Drawing in a logical design space, independent of Minecraft's pixel font and menu scale. */
final class StudioCanvas {
    static final int PAPER=0xfffff9f7, DIM=0xffadb0c0, INK=0xff17141b, ACCENT=0xffff926a, HOT=0xffffae87;
    static final int CARD=0xf713131b, SLOT=0xff242530, LINE=0x18ffffff;
    static final Identifier FACE=texture("visual-face"), SUMMIT=texture("visual-summit"), ART=texture("visual-studio"), NIGHT=texture("visual-nightfall"), GRADES=texture("visual-grades");
    private static Identifier texture(String file) {return Identifier.of("visualsfabric","textures/gui/"+file+".png");}
    private record Metrics(int[] codes,int[] widths) {}
    private static final int[] glyph=new int[65536], widths=new int[256];
    private static final float[] scratch=new float[12];
    static {
        try(var in=new InputStreamReader(Objects.requireNonNull(StudioCanvas.class.getResourceAsStream(
                "/assets/visualsfabric/visual-face.json")), StandardCharsets.UTF_8)){
            Metrics face=new Gson().fromJson(in,Metrics.class);
            java.util.Arrays.fill(glyph,31);
            for(int i=0;i<face.codes.length;i++) {
                glyph[face.codes[i]]=i;
                widths[i]=face.widths[i];
            }
        } catch(java.io.IOException e){throw new IllegalStateException(e);}
    }
    final DrawContext ctx;
    final float mx,my;
    final double now;
    StudioCanvas(DrawContext ctx,float mx,float my,double now) {
        this.ctx=ctx;this.mx=mx;this.my=my;this.now=now;
    }
    static boolean inside(double mx,double my,int x,int y,int w,int h) {
        return mx>=x&&my>=y&&mx<x+w&&my<y+h;
    }
    boolean hit(int x,int y,int w,int h){return inside(mx,my,x,y,w,h);}
    void tex(Identifier id,int x,int y,int w,int h,int u,int v,int sw,int sh,int tw,int th,int color){
        if(w<=0||h<=0||(color>>>24)==0)return;
        Compat.drawTexAusschnitt(ctx,id,x,y,w,h,u,v,sw,sh,tw,th,LauncherLook.color(color));
    }
    void face(int x,int y,int w,int h,int u,int v,int sw,int sh,int color){
        tex(FACE,x,y,w,h,u,v,sw,sh,1024,640,color);
    }
    void icon(int i,int x,int y,int size,int tint){
        face(x,y,size,size,i%16*64,i/16*64+256,64,64,tint);
    }
    void disc(int x,int y,int r,int tint){face(x-r,y-r,2*r,2*r,64,384,64,64,tint);}
    void light(int x,int y,int r,int tint){face(x-r,y-r,2*r,2*r,272,384,128,128,tint);}
    void rect(int x,int y,int w,int h,int color){face(x,y,w,h,134,390,2,2,color);}
    void round(int x,int y,int w,int h,int r,int color){
        r=Math.min(r,Math.min(w,h)/2);
        if(r<=1){rect(x,y,w,h,color);return;}
        face(x,y,r,r,0,384,24,24,color);
        face(x+w-r,y,r,r,40,384,24,24,color);
        face(x,y+h-r,r,r,0,424,24,24,color);
        face(x+w-r,y+h-r,r,r,40,424,24,24,color);
        rect(x+r,y,w-2*r,h,color);
        rect(x,y+r,r,h-2*r,color);
        rect(x+w-r,y+r,r,h-2*r,color);
    }
    void panel(int x,int y,int w,int h,int r,int color){
        round(x-1,y-1,w+2,h+2,r+1,0x24ffffff);
        round(x,y,w,h,r,color);
    }
    static boolean supports(String s){
        for(int i=0;i<s.length();i++)if(glyph[s.charAt(i)]==31 && s.charAt(i)!='?')return false;
        return true;
    }
    static int measure(String s,int size){
        int n=0;
        for(int i=0;i<s.length();i++)n+=widths[glyph[s.charAt(i)]];
        return Math.round(n*size/2600f);
    }
    /** y is the optical center line, not a baseline. */
    void text(String s,int x,int y,int size,int color){
        float f=size/26f,cursor=x;
        int w=Math.round(f*32),h=Math.round(f*40),top=y-Math.round(20.5f*f);
        for(int i=0;i<s.length();i++){
            int id=glyph[s.charAt(i)];
            if(id!=0)face(Math.round(cursor-2*f),top,w,h,id%32*32,id/32*40,32,40,color);
            cursor+=widths[id]*f*.01f;
        }
    }
    void center(String s,int x,int y,int size,int color){text(s,x-measure(s,size)/2,y,size,color);}
    void right(String s,int x,int y,int size,int color){text(s,x-measure(s,size),y,size,color);}
    void fit(String str,int x,int y,int size,int max,int color){
        while(size>14 && measure(str,size)>max)size--;
        if(measure(str,size)>max){
            int end=str.length();
            while(end>0&&measure(str.substring(0,end)+"…",size)>max)end--;
            str=str.substring(0,end)+"…";
        }
        text(str,x,y,size,color);
    }
    private static final Identifier MODES=texture("visual-modes");

    /** Cover crop directly from the original atlas. Sampling stays inside the selected half. */
    void landscape(int scene,int x,int y,int w,int h,double time,float hover,int radius,boolean bottomRound) {
        int nativeW=scene==0?1672:1254, nativeH=scene==0?941:627;
        float z=1f-.035f*hover-(time>0?.02f:0f);
        int sw=Math.min(nativeW-2,Math.round(Math.min(nativeW,w*(float)nativeH/h)*z));
        int sh=Math.min(nativeH-2,Math.round(Math.min(nativeH,h*(float)nativeW/w)*z));
        int u=(int)((nativeW-sw)*(scene==0?.79:.5));
        int v=(int)((nativeH-sh)*(.44+.08*Math.sin(time*.25)))+(scene==2?627:0);
        Identifier src=scene==0?SUMMIT:MODES;
        int th=scene==0?941:1254;
        int r=Math.min(radius,Math.min(w,h)/2);
        // Keep a single quad through the middle, only split the rounded ends into short bands.
        for(int iy=0;iy<h;){
            int end=iy<r || (bottomRound&&iy>=h-r) ? iy+1 : bottomRound?h-r:h;
            float dy=iy<r ? r-iy-.5f : bottomRound?Math.max(0,iy+.5f-h+r):0;
            int edge=r-Math.round((float)Math.sqrt(r*r-dy*dy));
            int cut=Math.round(edge*sw/(float)w);
            int sv=Math.round(iy*sh/(float)h),ev=Math.round(end*sh/(float)h);
            tex(src,x+edge,y+iy,w-2*edge,end-iy,u+cut,v+sv,sw-2*cut,Math.max(1,ev-sv),nativeW,th,0xffffffff);
            iy=end;
        }
    }
    void backdrop(int scene,int w,int h,double t){
        if(LauncherLook.enabled()){
            image(-1,-1,w+2,h+2,t,true);
            face(0,0,(int)(w*.77),h,144,384,64,64,0xd0101018);
            face(0,h*2/3,w,h-h*2/3,208,384,64,64,0xcf101018);
            return;
        }
        if(scene==0)image(-1,-1,w+2,h+2,t,true);
        else landscape(scene,-1,-1,w+2,h+2,t,0,0,false);
        face(0,0,(int)(w*.77),h,144,384,64,64,scene==0?0xc4090719:0xe3090719);
        face(0,h*2/3,w,h-h*2/3,208,384,64,64,0xd60b0918);
        if(scene==0)petals(w,h,t);
        else for(int i=0;i<34;i++){
            double f=(i*.618+t*(.021+.006*(i%4)))%1;
            double a=6.28*f+i*3.41+t*.41;
            int x=(int)((i*.382%1)*w+Math.sin(a)*24),y=(int)((1-f)*(h+70)-35);
            int alpha=(int)((.5+.5*Math.sin(2*a))*130+60);
            int tint=(alpha<<24)|(scene==1?0xffeb78:0xffe6fc);
            light(x,y,7+i%5,tint);
            if(scene==2)spin(x,y,(float)(a*.32),-5,-5,10,10,12*64,256,64,64,tint);
            else disc(x,y,1+i%2,tint);
        }
    }
    void playCard(int id,int x,int y,int w,int h,String label,float lift){
        y-=Math.round(6*lift);
        int frame=lift>.05f?ACCENT:0x42ffffff;
        round(x-1,y+6,w+2,h,20,0x42090715);
        round(x-2,y-2,w+4,h+4,20,frame);
        round(x,y,w,h,18,lift>.05f?0xff322837:0xf5181624);
        landscape(id+1,x,y,w,h-66,0,lift,18,false);
        face(x,y+h-114,w,48,208,384,64,64,0xce181624);
        int cy=y+h-34;
        icon(id+1,x+15,cy-16,32,hotTint(id));
        fit(label,x+55,cy,22,w-116,PAPER);
        boolean hot=lift>.05f;
        disc(x+w-34,cy,19,hot?HOT:0x1fffffff);
        icon(16,x+w-46,cy-12,24,hot?INK:PAPER);
    }
    private static int hotTint(int id){return id==0?0xffffba85:0xffb7a3ff;}
    void tabArt(int id,int x,int y,int w,int h,boolean over){
        if(id==4||id==5||id==8){landscape(id==8?0:id==4?2:1,x,y,w,h,0,over?1:0,11,true);return;}
        var image=id>=6?NIGHT:ART;
        int sw=over?660:722,sh=sw*h/w;
        int u=(id%2)*768+(768-sw)/2,v=(id>=6?0:id/2*512)+(512-sh)/2;
        for(int i=0;i<11;i++){
            int margin=11-Math.round((float)Math.sqrt(121-(10.5-i)*(10.5-i)));
            int cut=Math.round(margin*sw/(float)w);
            int a=sh*i/h;
            tex(image,x+margin,y+i,w-2*margin,1,u+cut,v+a,sw-2*cut,sh*(i+1)/h-a,1536,1024,PAPER);
        }
        tex(image,x,y+11,w,h-11,u,v+sh*11/h,sw,sh*(h-11)/h,1536,1024,0xffffffff);
    }
    void image(int x,int y,int w,int h,double t,boolean drift){
        if(!LauncherLook.motion()){drift=false;t=0;}
        Identifier picture=LauncherLook.image();
        if(picture!=null && w>0 && h>0){
            if(LauncherLook.panoramic()){
                // One turn in 180 s. Sample across the edge with two adjacent rectangles.
                int sw=Math.max(1,(int)Math.min(1440,w*810.0/h));
                int sh=Math.max(1,(int)Math.min(810,h*1440.0/w));
                int sx=Math.floorMod((int)Math.floor(480-sw*.5-(drift?t%180:0)*3840/180),3840);
                int sy=(810-sh)/2,first=Math.min(sw,3840-sx);
                int split=Math.round(w*(first/(float)sw));
                tex(picture,x,y,split,h,sx,sy,first,sh,3840,810,0xffffffff);
                if(first<sw)tex(picture,x+split,y,w-split,h,0,sy,sw-first,sh,3840,810,0xffffffff);
                return;
            }
            int pw=(int)(Math.min(1440,w*810.0/h)*(drift?.96:1));
            int ph=(int)(Math.min(810,h*1440.0/w)*(drift?.96:1));
            int px=(int)((1440-pw)*(.5+.33*Math.sin(t*.105)));
            int py=(int)((810-ph)*(.5+.12*Math.sin(t*.14)));
            tex(picture,x,y,w,h,px,py,pw,ph,1440,810,0xffffffff);
            return;
        }
        double ratio=1672.0/941.0;
        int sw=(int)(Math.min(1672,w*941.0/h)*(drift?.968:1));
        int sh=(int)(Math.min(941,h*1672.0/w)*(drift?.968:1));
        double pan=.5+.24*Math.sin(t*.105);
        int sx=(int)((1672-sw)*(w/(double)h<ratio-.05?.81:pan));
        int sy=(int)((941-sh)*(.44+.08*Math.sin(t*.162)));
        tex(SUMMIT,x,y,w,h,sx,sy,sw,sh,1672,941,0xffffffff);
    }
    void spin(int x,int y,float radians,int dx,int dy,int w,int h,int u,int v,int sw,int sh,int color){
        Compat.hudPush(ctx);
        Compat.hudTranslate(ctx,x,y);
        Compat.rotate(ctx,radians);
        face(dx,dy,w,h,u,v,sw,sh,color);
        Compat.hudPop(ctx);
    }
    void petals(int w,int h,double t){
        for(int i=0;i<31;i++){
            double f=(i*.618+t*(.034+.007*(i%4)))%1;
            double a=6.28*f+i*3.41+t*.41;
            int x=(int)(w*((i*.374+.64-.29*f+.061*Math.sin(a))%1)),y=(int)(f*(h+60)-30);
            int size=6+(i*7%11);
            int alpha=(int)(Math.min(1,Math.min(f,1-f)*10)*(122+i%4*29));
            spin(x,y,(float)(a*1.1),-size/2,-size/2,size,Math.max(3,(int)(size*Math.abs(Math.cos(a)))),
                    164,514,64,64,alpha<<24 | (i%2==0?0xffbec4:0xff9c78));
        }
    }
    private static final Identifier TRIANGLE=texture("visual-triangle");
    private void triangle(float ax,float ay,float bx,float by,float cx,float cy,int color){
        float ux=bx-ax,uy=by-ay,vx=cx-ax,vy=cy-ay;
        float area=ux*vy-uy*vx;
        if(Math.abs(area)<.20f)return;
        Compat.hudPush(ctx);
        try{
            if(area>0)StudioBasis.set(ctx,ax,ay,ux,uy,vx,vy);
            else StudioBasis.set(ctx,ax,ay,vx,vy,ux,uy);
            tex(TRIANGLE,0,0,1,1,0,0,128,128,128,128,color);
        }finally{Compat.hudPop(ctx);}
    }
    // Project the same animated 3-D quads as the game onto the small preview plane.
    void motion(int id,float time,int x,int y,float scale,int color){
        StudioMotion.sample(id,time,color,scratch,(p,c)->{
            for(int j=0;j<12;j+=3){
                p[j]=x+p[j]*scale;
                p[j+1]=y+(-p[j+1]+.31f*p[j+2])*scale;
            }
            triangle(p[0],p[1],p[3],p[4],p[6],p[7],c);
            triangle(p[0],p[1],p[6],p[7],p[9],p[10],c);
        });
    }
}
