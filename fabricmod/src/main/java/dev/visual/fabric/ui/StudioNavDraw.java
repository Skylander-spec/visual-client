package dev.visual.fabric.ui;

import dev.visual.fabric.*;
import dev.visual.fabric.NavigationData.Area;
import dev.visual.fabric.NavigationData.Pin;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.render.VertexConsumer;
import net.minecraft.client.util.math.MatrixStack;
import net.minecraft.util.math.Vec3d;

import static dev.visual.fabric.ui.StudioCanvas.*;
import static dev.visual.fabric.ui.StudioNavigation.*;
import static dev.visual.fabric.NavigationData.*;

/** Rotating bearing indicator, local map and depth-tested world guides. */
public final class StudioNavDraw {
    private StudioNavDraw(){}
    private static final String[] ACTIONS={"target","remove","first","second","radius","clear"};
    private static final int[] ICONS={1,13,20,20,21,8};
    private static final String[] NORTH={"N","NE","E","SE","S","SW","W","NW"};
    private static final String[] NORD={"N","NO","O","SO","S","SW","W","NW"};
    private static final String[] SEVER={"С","СВ","В","ЮВ","Ю","ЮЗ","З","СЗ"};
    private static final long ORIGIN=System.nanoTime();
    private static String direction(double yaw,boolean degrees){
        String lang=MinecraftClient.getInstance().options.language;
        int n=(int)Math.round(heading(yaw))%360;
        String s=(lang.startsWith("ru")?SEVER:lang.startsWith("de")?NORD:NORTH)[(int)Math.round(n/45d)%8];
        return degrees ? s+"   "+n+"°":s;
    }
    private static int tint(int i){return 0xff000000|StudioEffects.TINT[i];}
    private static String edgeText(Area zone,double x,double z){
        return tr(zone.contains(x,z)?"inside":"outside")+"   /   "+tr("edge")+" "+(int)Math.ceil(zone.edge(x,z))+" m";
    }
    private static int dist(Pin pin,double x,double y,double z){
        return (int)Math.round(Math.hypot(Math.hypot(pin.x()+.5-x,pin.z()+.5-z),pin.y()-y));
    }
    private static void bearing(StudioCanvas b,int x,int y,double right,double forward,int color){
        b.spin(x,y,(float)(Math.atan2(right,forward)-Math.PI/2),-12,-12,24,24,0,320,64,64,color);
    }

    private static void diagram(StudioCanvas b,int cx,int cy,int r,boolean preview){
        var player=MinecraftClient.getInstance().player;
        VConfig c=VConfig.get();
        double x=player==null?0:player.getX(), z=player==null?0:player.getZ();
        double yaw=player==null?0:player.getYaw();
        b.panel(cx-r,cy-r,r*2,r*2,16,0xe912101c);
        for(int i=-3;i<=3;i++){
            int t=i*r/4;
            b.rect(cx+t,cy-r+7,1,2*r-14,0x14ffffff);
            b.rect(cx-r+7,cy+t,2*r-14,1,0x14ffffff);
        }
        b.center(MinecraftClient.getInstance().options.language.startsWith("ru")?"С":"N",cx,cy-r+14,14,DIM);
        var zone=c.navBoundary!=0?area():null;
        var target=c.navTracker!=0?pin():null;
        double max=32;
        if(target!=null)max=Math.max(max,Math.max(Math.abs(target.x()+.5-x),Math.abs(target.z()+.5-z)));
        if(zone!=null)max=Math.max(max,Math.min(256,Math.max(Math.max(Math.abs(zone.minX()-x),Math.abs(zone.maxX()+1-x)),
                Math.max(Math.abs(zone.minZ()-z),Math.abs(zone.maxZ()+1-z)))));
        double scale=(r-20)/max;
        if(zone!=null) {
            double left=(zone.minX()-x)*scale,right=(zone.maxX()+1-x)*scale;
            double top=(zone.minZ()-z)*scale,bottom=(zone.maxZ()+1-z)*scale;
            int edge=r-9;
            int a=cx+(int)Math.clamp(left,-edge,edge),d=cx+(int)Math.clamp(right,-edge,edge);
            int k=cy+(int)Math.clamp(top,-edge,edge),l=cy+(int)Math.clamp(bottom,-edge,edge);
            int col=reported!=null?0xff6cedbc:0xffffb362;
            if(d>a && l>k){
                b.rect(a,k,d-a,l-k,0x23000000|(col&0xffffff));
                if(Math.abs(top)<=edge)b.rect(a,k,d-a,2,col);
                if(Math.abs(bottom)<=edge)b.rect(a,l,d-a,2,col);
                if(Math.abs(left)<=edge)b.rect(a,k,2,l-k,col);
                if(Math.abs(right)<=edge)b.rect(d,k,2,l-k,col);
            }
        }
        if(c.navTracker!=0)for(int i=0;i<size();i++){
            Pin other=at(i);
            if(other==target)continue;
            double vx=(other.x()+.5-x)*scale,vz=(other.z()+.5-z)*scale;
            if(Math.abs(vx)>r-9||Math.abs(vz)>r-9)continue;
            int px=cx+(int)Math.round(vx),pz=cy+(int)Math.round(vz);
            b.disc(px,pz,5,0xff12101c);
            b.disc(px,pz,3,tint(other.color()));
        }
        if(target!=null){
            int px=cx+(int)Math.round((target.x()+.5-x)*scale);
            int pz=cy+(int)Math.round((target.z()+.5-z)*scale);
            int color=tint(target.color());
            for(int i=1;i<8;i++)b.disc(cx+(px-cx)*i/8,cy+(pz-cy)*i/8,1,color);
            b.light(px,pz,16,color); b.disc(px,pz,5,color);
            if(preview)b.icon(20,px-9,pz-22,20,color);
        }
        b.disc(cx,cy,11,0xd0181621);
        bearing(b,cx,cy,-Math.sin(Math.toRadians(yaw)),-Math.cos(Math.toRadians(yaw)),PAPER);
    }
    public static void hud(DrawContext ctx,int w,int h){
        var mc=MinecraftClient.getInstance();var p=mc.player;
        if(p==null||mc.world==null||mc.currentScreen!=null||mc.options.hudHidden)return;
        var c=VConfig.get();
        boolean precision=c.focusIndicator!=0&&precision();
        Pin target=c.navTracker>0?pin():null;
        Area zone=c.navBoundary>0?area():null;
        String note=message();
        if(target==null&&zone==null&&!precision&&c.focusCompass==0&&note.isEmpty())return;
        double x=p.getX(),y=p.getY(),z=p.getZ(),yaw=p.getYaw();
        double k=Math.min(1/2.5,Math.min(w/780d,h/530d));
        Compat.hudPush(ctx);
        try{
            Compat.hudScale(ctx,(float)k);
            var b=new StudioCanvas(ctx,-1,-1,(System.nanoTime()-ORIGIN)*1.e-9);
            int width=(int)Math.round(w/k),cx=width/2,cy=(int)Math.round(h/k/2);
            if(precision) {
                if(c.focusIndicator==2)for(int i=0;i<42;i++){
                    double a=i*Math.PI/21;
                    b.disc(cx+(int)Math.round(Math.cos(a)*14),cy+(int)Math.round(Math.sin(a)*14),1,HOT);
                }
                b.disc(cx,cy,3,HOT);
            }
            int top=13;
            if(c.focusCompass>0){
                String v=direction(yaw,c.focusCompass==2);
                int hw=Math.max(32,measure(v,16)/2+12);
                b.round(cx-hw,top,hw*2,29,12,0xc1111019);
                b.center(v,cx,top+14,16,PAPER);top+=34;
            }
            if(target!=null){
                int dx=target.y()-p.getBlockY(),col=tint(target.color());
                String label=pinName(target)+"   "+dist(target,x,y,z)+" m   "+(dx>0?"+":"")+dx+" Y";
                int hw=measure(label,16)/2+31;
                b.round(cx-hw,top,hw*2,34,13,0xe514121f);
                double vx=target.x()+.5-x,vz=target.z()+.5-z;
                bearing(b,cx-hw+19,top+17,right(vx,vz,yaw),forward(vx,vz,yaw),col);
                b.text(label,cx-hw+38,top+17,16,PAPER);top+=37;
            }
            if(zone!=null){
                String label=tr(reported==null?"manual":"server")+"   /   "+edgeText(zone,x,z);
                int hw=measure(label,15)/2+13;
                b.round(cx-hw,top,hw*2,30,11,0xe514121f);
                b.center(label,cx,top+15,15,reported!=null?0xff70ecbc:0xffffba85);top+=34;
            }
            if((target!=null&&c.navTracker==2)||zone!=null)diagram(b,width-99,105,82,false);
            if(!note.isEmpty()){
                int hw=measure(note,16)/2+15;
                b.round(cx-hw,top,hw*2,33,12,0xe514121f);
                b.center(note,cx,top+16,16,HOT);
            }
        }finally{Compat.hudPop(ctx);}
    }
    // Side slots always show the current six markers. Alt+B moves to the next page at the end.
    static boolean selectSlot(double x,double y){
        int from=(index()-1)/6*6;
        for(int i=0;i<6 && i+from<size();i++){
            int left=i<3?636:918,top=156+i%3*65;
            if(x>=left&&x<left+50&&y>=top&&y<top+50){
                select(from+i);return true;
            }
        }
        return false;
    }
    static void mapWindow(StudioCanvas b){
        var mc=MinecraftClient.getInstance();
        var p=mc.player;Pin target=pin();var zone=area();
        b.text(target==null?tr("none"):pinName(target),635,123,20,PAPER);
        b.right(size()>0?index()+" / "+size():"0 / 24",973,123,16,DIM);
        diagram(b,802,247,101,true);
        int from=(index()-1)/6*6;
        for(int i=0;i<6&&i+from<size();i++){
            int left=i<3?636:918,top=156+i%3*65;
            Pin pin=at(from+i);
            boolean selected=target==pin;
            int col=tint(pin.color());
            b.round(left,top,50,50,13,selected?col:b.hit(left,top,50,50)?0xff443747:SLOT);
            b.center(String.valueOf(from+i+1),left+25,top+24,18,selected?INK:col);
        }
        if(p!=null&&target!=null){
            String position=target.x()+"  "+target.y()+"  "+target.z()+"    /    "+dist(target,p.getX(),p.getY(),p.getZ())+" m";
            b.center(position,802,367,measure(position,16)>335?13:16,tint(target.color()));
        }else b.center(p==null?tr("noWorld"):tr("none"),802,367,16,DIM);
        String msg=message();
        if(msg.isEmpty()&&zone!=null&&p!=null)msg=VConfig.get().navBoundary==0?tr("hidden"):tr(reported==null?"manual":"server")+"   /   "+edgeText(zone,p.getX(),p.getZ());
        if(msg.isEmpty())msg=real()?tr("request"):tr("hint");
        int fontSize=16;
        while(measure(msg,fontSize)>336 && fontSize>12)fontSize--;
        b.center(msg,802,405,fontSize,HOT);
        for(int i=0;i<2;i++){
            int x=632+i*176;
            boolean over=b.hit(x,438,168,50);
            b.round(x,438,168,50,12,i==0?(over?HOT:ACCENT):over?0xff423341:SLOT);
            String label=tr(i==0?"add":"next");
            b.center(label,x+84,463,measure(label,18)>151?15:18,i==0?INK:PAPER);
        }
        for(int i=0;i<6;i++){
            int x=18+162*i;
            boolean undo=i==1&&canUndo(),over=b.hit(x,543,160,52);
            b.round(x+2,543,156,52,11,over?0xff413443:0xff22222d);
            String label=tr(undo?"undo":ACTIONS[i]);
            int font=measure(label,16)>114?14:16;
            int start=x+(160-measure(label,font)-30)/2;
            b.icon(undo?14:ICONS[i],start,557,24,over?ACCENT:DIM);
            b.text(label,start+30,569,font,PAPER);
        }
        String tip=b.hit(0,622,310,54)?VText.t("studio.lookHint"):tr("zoneTip");
        b.center(tip,612,649,Math.min(16,16*548/Math.max(1,measure(tip,16))),PAPER);
    }
    static void focusWindow(StudioCanvas b){
        var c=VConfig.get();
        boolean alt=precision();
        b.text(tr("pad"),633,123,19,PAPER);
        b.right(alt?"ALT":c.focusBase+"%",972,123,16,HOT);
        b.landscape(2,632,151,344,214,0,0,14,true);
        b.round(632,151,344,214,14,0x98130e1d);
        double speed=c.focusBase/100d*(alt?c.focusPrecision/100d:1);
        int x=804+(int)Math.clamp((b.mx-804)*speed,-155,155);
        int y=258+(int)Math.clamp((b.my-258)*speed*(c.focusVertical/100d),-92,92);
        for(int i=0;i<4;i++)b.spin(804,258,(float)(i*Math.PI/2),-2,-36,4,14,134,390,2,2,0x77ffffff);
        b.disc(x,y,10,0x880e0a12);
        b.disc(x,y,4,HOT);
        b.rect(x-13,y-1,8,2,PAPER);b.rect(x+5,y-1,8,2,PAPER);
        b.rect(x-1,y-13,2,8,PAPER);b.rect(x-1,y+5,2,8,PAPER);
        b.center(tr("hold"),804,402,17,HOT);
        b.round(632,438,344,50,11,SLOT);
        b.center("X   "+Math.round(speed*100)+"%     Y   "+Math.round(speed*c.focusVertical)+"%     C   "+c.focusZoom+"%",804,463,17,PAPER);
    }
    public static boolean visible(){
        var c=VConfig.get();
        return (c.navBoundary==2&&area()!=null)||(c.navTracker>0&&pin()!=null);
    }
    /** Thin vertical guides use camera-relative doubles and the game's depth buffer. */
    public static void world(MatrixStack.Entry entry,VertexConsumer out,Vec3d eye){
        if(!visible())return;
        var c=VConfig.get();var z=area();var pin=pin();
        if(c.navBoundary==2&&z!=null&&z.edge(eye.x,eye.z)<72){
            double x0=z.minX()-eye.x,x1=z.maxX()+1-eye.x,z0=z.minZ()-eye.z,z1=z.maxZ()+1-eye.z;
            int color=reported!=null?0x9964fac2:0x99ffac63;
            if(Math.abs(x0)<72)wall(entry,out,x0,z0,z1,true,color);
            if(Math.abs(x1)<72)wall(entry,out,x1,z0,z1,true,color);
            if(Math.abs(z0)<72)wall(entry,out,z0,x0,x1,false,color);
            if(Math.abs(z1)<72)wall(entry,out,z1,x0,x1,false,color);
        }
        if(pin!=null&&c.navTracker>0){
            float x=(float)(pin.x()+.5-eye.x),y=(float)(pin.y()+.15-eye.y),zz=(float)(pin.z()+.5-eye.z);
            if(x*x+y*y+zz*zz<96*96){
                int color=0xcc000000|StudioEffects.TINT[pin.color()];
                quad(entry,out,x-.035f,zz,x+.035f,zz,y,y+3,color);
                quad(entry,out,x,zz-.035f,x,zz+.035f,y,y+3,color);
            }
        }
    }
    private static void wall(MatrixStack.Entry e,VertexConsumer t,double fixed,double from,double to,boolean alongZ,int color){
        float a=(float)Math.max(from,-72),b=(float)Math.min(to,72),f=(float)fixed;
        if(a>=b)return;
        float x0=alongZ?f:a,x1=alongZ?f:b,z0=alongZ?a:f,z1=alongZ?b:f;
        quad(e,t,x0,z0,x1,z1,-5,4,(color&0xffffff)|0x16000000);
        for(int i=-3;i<=2;i++)quad(e,t,x0,z0,x1,z1,i-.04f,i,color);
        for(float p=a;p<b;p+=4)quad(e,t,alongZ?f:p,alongZ?p:f,alongZ?f:p+.04f,alongZ?p+.04f:f,-5,4,color);
    }
    private static void quad(MatrixStack.Entry e,VertexConsumer t,float x,float z,float x1,float z1,float y,float y1,int col){
        var m=e.getPositionMatrix();
        t.vertex(m,x,y,z).color(col);t.vertex(m,x1,y,z1).color(col);
        t.vertex(m,x1,y1,z1).color(col);t.vertex(m,x,y1,z).color(col);
    }
}
