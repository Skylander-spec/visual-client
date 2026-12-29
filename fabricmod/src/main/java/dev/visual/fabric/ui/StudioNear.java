package dev.visual.fabric.ui;

import dev.visual.fabric.Compat;
import dev.visual.fabric.StudioSettings;
import dev.visual.fabric.VConfig;
import net.minecraft.client.MinecraftClient;
import net.minecraft.util.Identifier;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.network.AbstractClientPlayerEntity;
import net.minecraft.scoreboard.AbstractTeam;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import static dev.visual.fabric.ui.StudioCanvas.*;
import static dev.visual.fabric.ui.StudioMotionView.*;

/** In-memory HUD for visible players. The preview only uses fictional examples. */
public final class StudioNear {
    private StudioNear(){}
    private static final long ORIGIN=System.nanoTime();
    private static final int BUDGET=16;
    private static final ArrayList<Row> rows=new ArrayList<>(5);
    private static final NearLayout layout=new NearLayout();
    private static int sidebarLines=-1;
    public static void beginHud(){layout.clear();}
    public static void reserve(int x,int y,int w,int h){
        if(!rows.isEmpty())layout.reserve(x,y,w,h);
    }
    private static Object world;
    private static int until;
    private static int lastConfig;
    private record Row(String name,String distance,String height,double angle,double fraction,boolean ally,Identifier skin){}
    private record Candidate(AbstractClientPlayerEntity player,double distance,boolean ally){}
    private static int state(VConfig c){
        return (((((c.nearMode*100+c.nearRadius)*6+c.nearLimit)*4+c.nearCorner)*3+c.nearDetail)*3+c.nearFilter);
    }
    private static Row row(String name,double x,double y,double z,int i,boolean ally,VConfig c,Identifier skin){
        String tag=c.nearDetail==2?"":name.replaceAll("[^a-zA-Z0-9_]","");
        if(tag.isEmpty())tag="#0"+(i+1);
        if(measure(tag,19)>119){
            while(!tag.isEmpty()&&measure(tag,19)>98)tag=tag.substring(0,tag.length()-1);
            tag+="...";
        }
        double d=Math.sqrt(x*x+y*y+z*z);
        String dist=d<10?String.format(Locale.ROOT,"%.1f m",d):Math.round(d)+" m";
        String height=c.nearDetail==1&&Math.abs(y)>=1.5?(y>0?"+":"")+Math.round(y):"";
        return new Row(tag,dist,height,Math.abs(x)+Math.abs(z)<.05?0:Math.atan2(-x,z),Math.hypot(x,z)/c.nearRadius,ally,c.nearDetail==2?null:skin);
    }
    public static void tick(MinecraftClient mc){
        var c=VConfig.get();
        var me=mc.player;
        if(c.nearMode==0||mc.world==null||me==null||!me.isAlive()||mc.options.hudHidden||me.isSpectator()){
            rows.clear();world=null;until=0;return;
        }
        if(world==mc.world&&lastConfig==state(c)&&--until>0)return;
        world=mc.world;until=4;lastConfig=state(c);rows.clear();
        sidebarLines=-1;
        if(!c.scoreboardClean){
            var board=mc.world.getScoreboard();
            var sidebar=board.getObjectiveForSlot(net.minecraft.scoreboard.ScoreboardDisplaySlot.SIDEBAR);
            if(sidebar!=null){
                sidebarLines=0;
                for(var score:board.getScoreboardEntries(sidebar))
                    if(!score.hidden()&&++sidebarLines==15)break;
            }
        }
        var viewer=me.getScoreboardTeam();
        var near=new ArrayList<Candidate>(BUDGET+1);
        var handler=mc.getNetworkHandler();
        for(AbstractClientPlayerEntity p:mc.world.getPlayers()){
            if(p==me||!p.isAlive()||p.isRemoved()||p.isSpectator()||p.isInvisible()||p.isInvisibleTo(me))continue;
            double d=me.squaredDistanceTo(p);
            if(!Double.isFinite(d)||d>c.nearRadius*c.nearRadius||p.isSneaking()&&d>=1024)continue;
            if(handler==null||handler.getPlayerListEntry(p.getUuid())==null)continue;
            var team=p.getScoreboardTeam();
            boolean ally=team!=null&&viewer!=null&&team.isEqual(viewer);
            if(c.nearFilter==1&&!ally||c.nearFilter==2&&ally)continue;
            if(team!=null){
                var rule=team.getNameTagVisibilityRule();
                if(rule==AbstractTeam.VisibilityRule.NEVER||
                    rule==AbstractTeam.VisibilityRule.HIDE_FOR_OTHER_TEAMS&&viewer!=null&&!ally||
                    rule==AbstractTeam.VisibilityRule.HIDE_FOR_OWN_TEAM&&ally)continue;
            }
            int at=0;
            while(at<near.size()&&(near.get(at).distance<d||
                 near.get(at).distance==d&&near.get(at).player.getId()<p.getId()))at++;
            if(at>=BUDGET)continue;
            near.add(at,new Candidate(p,d,ally));
            if(near.size()>BUDGET)near.remove(BUDGET);
        }
        for(var e:near){
            var p=e.player;
            if(!me.canSee(p))continue;
            rows.add(row(p.getNameForScoreboard(),p.getX()-me.getX(),p.getY()-me.getY(),p.getZ()-me.getZ(),rows.size(),e.ally,c,
                c.nearDetail==2?null:StudioPlayerFace.texture(p)));
            if(rows.size()>=c.nearLimit)break;
        }
    }
    private static int width(int mode){return (mode&1)!=0?268:180;}
    private static int height(int mode,int n){return 44+((mode&2)!=0?141:0)+((mode&1)!=0?n*32:0);}
    private static void head(StudioCanvas b,int x,int y,int r,double a,int col){
        int xx=x+(int)Math.round(r*Math.sin(a)),yy=y-(int)Math.round(r*Math.cos(a));
        b.spin(xx,yy,(float)(a-.55),-2,0,4,r*8/5,134,390,2,2,col);
        b.spin(xx,yy,(float)(a+.55),-2,0,4,r*8/5,134,390,2,2,col);
    }
    private static int color(Row r,int i){return r.ally?0xff5cf9b7:i==0?light(255):0xffbad7ed;}
    private static void panel(StudioCanvas b,VConfig c,int mode,List<Row> data,double yaw,double t){
        int w=width(mode),h=height(mode,data.size());
        b.panel(0,0,w,h,13,0xe9161518);
        b.icon(4,11,10,20,0xffff783d);
        b.text(StudioSettings.text(StudioSettings.PAGES[6].title()),39,20,18,PAPER);
        b.rect(9,36,w-18,1,0x24ffffff);
        b.right(c.nearRadius+" m",w-13,20,16,DIM);
        int top=38;
        if((mode&2)!=0){
            int x=w/2,y=top+66;
            b.light(x,y,91,light(c.motionGlow*.82));
            b.disc(x,y,65,0x66bbcde8);b.disc(x,y,63,0xfa1f212b);
            b.disc(x,y,34,0x40c9dffc);b.disc(x,y,32,0xff222730);
            b.rect(x-63,y-1,126,2,0x33ffffff);b.rect(x-1,y-63,2,126,0x33ffffff);
            if(active()&&c.motionGlow>0)b.spin(x,y,(float)(t*1.65*rate()),-1,-62,2,62,134,390,2,2,light(c.motionGlow));
            head(b,x,y,6,0,PAPER);
            for(int i=data.size()-1;i>=0;i--){
                var p=data.get(i);double a=p.angle-yaw,d=10+Math.min(1,p.fraction)*47;
                int xx=x+(int)Math.round(d*Math.sin(a)),yy=y-(int)Math.round(d*Math.cos(a));
                b.disc(xx,yy,7,INK);b.disc(xx,yy,5,color(p,i));
            }
            top+=141;
        }
        if((mode&1)!=0)for(int i=0;i<data.size();i++){
            var p=data.get(i);int y=top+i*32+14;
            if(i==0)b.round(6,y-15,w-12,30,7,0x18ffffff);
            if(p.skin!=null && c.nearDetail!=2){
                b.tex(p.skin,13,y-10,20,20,8,8,8,8,64,64,0xffffffff);
                b.tex(p.skin,12,y-11,22,22,40,8,8,8,64,64,0xffffffff);
            }else{
                b.round(12,y-11,22,22,6,0x16ffffff);
                b.icon(4,15,y-8,16,DIM);
            }
            b.fit(p.name,42,y,18,p.height.isEmpty()?128:96,p.ally?0xff7ee8c1:PAPER);
            b.right(p.height,175,y,15,DIM);
            b.right(p.distance,w-34,y,17,PAPER);
            head(b,w-18,y,8,p.angle-yaw,p.ally?0xff7ee8c1:0xffff783d);
        }
    }
    private static void at(StudioCanvas b,float x,float y,float k,int mode,List<Row> data,double yaw,double time){
        Compat.hudPush(b.ctx);
        try{
            Compat.hudTranslate(b.ctx,x,y);Compat.hudScale(b.ctx,k);
            panel(b,VConfig.get(),mode,data,yaw,time);
        }finally{Compat.hudPop(b.ctx);}
    }
    public static void hud(DrawContext ctx,int w,int h){
        var mc=MinecraftClient.getInstance();var c=VConfig.get();
        if(rows.isEmpty()||world!=mc.world||mc.player==null||mc.options.hudHidden||(mc.currentScreen!=null&&!(mc.currentScreen instanceof VisualQuickMenu))||lastConfig!=state(c))return;
        float k=Math.min(.46f,Math.min(w/840f,h/570f));
        int mode=c.nearMode;
        if((c.navTracker==2&&StudioNavigation.pin()!=null)||(c.navBoundary!=0&&StudioNavigation.area()!=null)){
            int map=(int)Math.ceil(194*Math.min(.4f,Math.min(w/780f,h/530f)));
            reserve(w-map,0,map,map);
        }
        if(sidebarLines>=0&&!c.scoreboardClean)
            reserve(w-150,h/2-6*sidebarLines-10,150,9*sidebarLines+11);
        layout.place(w,h,(int)Math.ceil(width(mode)*k),(int)Math.ceil(height(mode,rows.size())*k),c.nearCorner);
        double t=(System.nanoTime()-ORIGIN)*1.e-9;
        at(new StudioCanvas(ctx,-1,-1,t),layout.x,layout.y,k,mode,rows,Math.toRadians(mc.player.getYaw()),t);
    }
    private static final String[] EXAMPLE={"Luna","Kai","Nova","Oslo","Pico"};
    static void preview(StudioCanvas b,double t){
        var c=VConfig.get();
        boolean enabled=c.nearMode!=0;
        int mode=enabled?c.nearMode:3;
        b.disc(642,123,5,0xffa0ffc7);
        b.text(message("example"),658,123,18,PAPER);
        b.right(c.nearRadius+" m",970,123,16,DIM);
        scene(b,0,632,152,344,230);b.rect(632,152,344,230,0x65080c1e);
        var sample=new ArrayList<Row>(5);
        for(int i=0;i<5;i++){
            boolean ally=i%2==1;
            if(c.nearFilter==1&&!ally||c.nearFilter==2&&ally)continue;
            double d=c.nearRadius*(.2+i*.15),a=i*2.35+.75;
            sample.add(row(EXAMPLE[i],Math.sin(a)*d,i%2==0?2:-1,Math.cos(a)*d,sample.size(),ally,c,null));
            if(sample.size()>=c.nearLimit)break;
        }
        int w=width(mode),h=height(mode,sample.size());
        float k=Math.min(.82f,209f/h);
        at(b,c.nearCorner%2==0?644:964-w*k,c.nearCorner<2?163:371-h*k,k,mode,sample,t*.43,t/rate());
        b.center(message("sight"),804,408,16,DIM);
        boolean over=b.hit(632,438,344,50);
        b.round(632,438,344,50,12,over?HOT:enabled?SLOT:ACCENT);
        b.center(message(enabled?"off":"enable"),804,463,18,over||!enabled?INK:PAPER);
    }
}
