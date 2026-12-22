package dev.visual.fabric.ui;

import dev.visual.fabric.AccountStore;
import dev.visual.fabric.VConfig;
import static dev.visual.fabric.ui.StudioCanvas.*;
import static org.lwjgl.glfw.GLFW.*;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.multiplayer.ConnectScreen;
import net.minecraft.client.gui.screen.multiplayer.MultiplayerScreen;
import net.minecraft.client.gui.screen.option.OptionsScreen;
import net.minecraft.client.gui.screen.world.SelectWorldScreen;
import net.minecraft.client.network.ServerAddress;
import net.minecraft.client.network.ServerInfo;
import net.minecraft.client.option.ServerList;
import net.minecraft.client.realms.gui.screen.RealmsMainScreen;
import net.minecraft.text.Text;

import java.util.ArrayList;
import java.util.List;

/** Client home. Live account and world actions, no news, network polling or pack lookup. */
public final class VisualTitleScreen extends VMouseScreen {
    public static Screen oeffnen(){return new VisualTitleScreen();}
    private final String version=FabricLoader.getInstance().getModContainer("minecraft")
            .map(c->c.getMetadata().getVersion().getFriendlyString()).orElse("");
    private final long start=System.nanoTime();
    private final List<ServerInfo> servers=new ArrayList<>();
    private List<AccountStore.Konto> accounts=List.of();
    private String selected="",user="";
    private float scale;
    private int w,h,left,top,offset;
    private boolean open;
    private int focus=-1;
    private final float[] glow=new float[14];
    private long lastFrame;
    public VisualTitleScreen(){super(Text.literal("Visual Client"));}
    @Override protected boolean festeGroesse(){return false;}
    @Override protected void init(){
        scale=Math.min(width/1216f,height/800f);
        w=Math.round(width/scale);
        h=Math.round(height/scale);
        left=Math.clamp(w/15,70,202);
        top=(h-468)/2-6;
        servers.clear();
        try{
            ServerList list=new ServerList(client);
            list.loadFile();
            for(int i=0;i<Math.min(3,list.size());i++)servers.add(list.get(i));
        }catch(RuntimeException ignored){/* A bad local server list must never block the title screen. */}
        updateAccounts();
    }
    private void updateAccounts(){
        accounts=AccountStore.alle();
        selected=AccountStore.aktivId();
        var k=AccountStore.aktivesKonto();
        user=k==null?client.getSession().getUsername():k.name();
        offset=Math.clamp(offset,0,Math.max(0,accounts.size()-7));
    }
    private record Area(int x,int y,int w,int h){
        boolean has(double x0,double y0){return inside(x0,y0,x,y,w,h);}
    }
    private Area area(int id){
        return switch(id){
            case 0,1 -> new Area(left+id*319,top+147,299,217);
            case 2,3,4,5 -> new Area(left+7+(id-2)*152,top+397,148,64);
            case 6 -> new Area(w-98,38,54,54);
            case 7 -> new Area(w-370,38,260,54);
            case 8,9,10 -> LauncherLook.enabled()?new Area(w-328,h-91,277,48):new Area(w-328+(id-8)*95,h-91,87,48);
            default -> new Area(left+(id-11)*207,h-93,198,52);
        };
    }
    private static final String[] LABELS={"singleplayer","multiplayer","modules","cosmetics","realms","options","quit"};
    private static final int[] ICONS={1,2,15,10,12,3,6,17};
    private int hit(double mx,double my){
        if(open){
            for(int i=0;i<Math.min(7,accounts.size()-offset);i++)
                if(inside(mx,my,w-378,158+i*46,328,44))return 20+offset+i;
            return -1;
        }
        for(int i=0;i<11+servers.size();i++)if(area(i).has(mx,my))return i;
        return -1;
    }
    @Override public void renderBackground(DrawContext ctx,int mouseX,int mouseY,float delta){}
    @Override public void render(DrawContext ctx,int mx,int my,float delta){
        if(scale<=0)return;
        long now=System.nanoTime();
        double t=(now-start)*1e-9;
        float speed=lastFrame==0?1f:(float)(1-Math.exp((lastFrame-now)*1.6e-8));
        lastFrame=now;
        skalieren(ctx,0,0,scale);
        try{
            var b=new StudioCanvas(ctx,mx/scale,my/scale,t);
            int scene=Math.clamp(VConfig.get().titleScene,0,2);
            b.backdrop(scene,w,h,t);
            int intro=Math.round(9f*(float)Math.pow(Math.max(0,1-t/.36),3));
            b.light(left+64,top+55,190,0x33ff6946);
            b.icon(0,left-10,top-6+intro,110,ACCENT);
            b.face(left+99,top+12+intro,275,68,403,384,400,99,PAPER);
            b.rect(left+5,top+105+intro,90,2,0x75ffd0be);
            b.rect(left+282,top+105+intro,90,2,0x75ffd0be);
            b.center("C   L   I   E   N   T",left+189,top+105+intro,19,0xffffded4);
            b.panel(left,38,194,44,21,0xc41a1622);
            b.disc(left+21,60,5,0xff75e4c3);
            b.fit("Java   /   "+version,left+38,60,17,141,PAPER);
            b.panel(left,top+390,618,78,19,0xe7191624);
            b.panel(w-337,h-100,295,66,17,0xe7191624);
            int hover=hit(mx/scale,my/scale);
            for(int id=0;id<11+servers.size();id++){
                if(LauncherLook.enabled() && (id==9||id==10))continue;
                Area a=area(id);
                boolean hot=open?id==7:hover==id||focus==id;
                glow[id]+=((hot?1f:0f)-glow[id])*speed;
                int x=a.x,y=a.y,cy=y+a.h/2;
                if(id<2){
                    b.playCard(id,x,y+intro,a.w,a.h,VText.t("ui."+LABELS[id]),glow[id]);
                }else if(id<6){
                    if(hot)b.round(x,y,a.w,a.h,12,0xff39303b);
                    if(id!=5 && !hot)b.rect(x+a.w+2,y+14,1,a.h-28,LINE);
                    int icon=ICONS[id],color=hot?HOT:PAPER;
                    b.icon(icon,x+10,cy-14-Math.round(glow[id]*3),28,id==2?ACCENT:color);
                    b.fit(VText.t("ui."+LABELS[id]),x+44,cy,17,97,color);
                }else if(id==6) {
                    b.panel(x,y,a.w,a.h,16,hot?0xff803649:0xd3131224);
                    b.icon(6,x+11,y+11,32,hot?0xffffc6cb:PAPER);
                }else if(id==7){
                    b.panel(x,y,a.w,a.h,16,hot?0xff403546:0xd3131224);
                    b.icon(17,x+11,y+10,34,ACCENT);
                    b.fit(user,x+55,cy,19,167,PAPER);
                    b.icon(open?8:7,x+a.w-34,cy-11,22,DIM);
                }else if(id==8 && LauncherLook.enabled()){
                    LauncherLook.button(b,x,y,a.w,a.h,hot,false);
                }else if(id<11){
                    int n=id-8;
                    if(n==scene||hot)b.round(x-2,y-2,a.w+4,a.h+4,11,n==scene?ACCENT:PAPER);
                    b.landscape(n,x,y,a.w,a.h,0,glow[id],9,true);
                    if(n==scene){
                        b.disc(x+a.w-14,y+a.h-13,9,ACCENT);
                        b.icon(22,x+a.w-21,y+a.h-20,14,INK);
                    }
                    if(hot){
                        String caption=VText.t("studio.scene"+n);
                        int tw=measure(caption,17)+28,tx=Math.clamp(x+a.w/2-tw/2,4,w-8-tw);
                        b.round(tx,y-52,tw,34,10,CARD);
                        b.center(caption,tx+tw/2,y-35,17,PAPER);
                    }
                }else{
                    var server=servers.get(id-11);
                    b.panel(x,y,a.w,a.h,15,hot?0xff403546:0xd3131224);
                    b.icon(2,x+10,cy-13,26,hot?HOT:DIM);
                    b.fit(server.name,x+43,cy,17,121,PAPER);
                    b.icon(7,x+a.w-29,cy-10,20,DIM);
                }
            }
            if(!servers.isEmpty()) b.text(VText.t("ui.multiplayer"),left,h-117,17,0xffe6ddea);
            else if(VConfig.get().menuKey){
                String hint=VText.t("studio.right");
                int kw=measure(hint,16)+28;
                b.panel(left,h-84,kw,36,10,0xcf201c2b);
                b.center(hint,left+kw/2,h-66,16,HOT);
                b.text(VText.t("ui.modules"),left+kw+14,h-66,17,PAPER);
            }
            if(open){
                int n=Math.min(7,accounts.size()),x=w-386;
                b.panel(x,105,342,112+46*n,16,0xff171520);
                b.text(VText.t("ui.switchaccount"),x+21,133,19,PAPER);
                for(int i=0;i<n;i++){
                    var k=accounts.get(offset+i);
                    int y=158+46*i;
                    if(hover==20+offset+i)b.round(x+8,y,326,44,8,SLOT);
                    b.icon(17,x+20,y+8,28,DIM);
                    b.fit(k.name(),x+62,y+22,18,225,PAPER);
                    if(k.id().equals(selected))b.icon(22,x+294,y+9,26,ACCENT);
                }
                b.fit(VText.t("ui.nextstart"),x+21,186+n*46,15,302,DIM);
            }
        }finally{zurueckskalieren(ctx);}
    }
    private void focusStep(int delta){
        do {focus=Math.floorMod((focus<0 && delta<0?0:focus)+delta,11+servers.size());}
        while(LauncherLook.enabled() && (focus==9||focus==10));
    }
    public boolean hotkey(int key){
        if(open)return false;
        if(key==GLFW_KEY_TAB||key==GLFW_KEY_DOWN||key==GLFW_KEY_RIGHT){focusStep(1);return true;}
        if(key==GLFW_KEY_UP||key==GLFW_KEY_LEFT){focusStep(-1);return true;}
        if(key==GLFW_KEY_ENTER||key==GLFW_KEY_KP_ENTER||key==GLFW_KEY_SPACE){
            var box=area(focus<0?0:focus);
            return handlePress((box.x+box.w*.5)*scale,(box.y+box.h*.5)*scale,0);
        }
        return false;
    }
    @Override protected boolean handleScroll(double amount){
        if(!open)return false;
        offset=Math.clamp(offset+(amount>0?-1:1),0,Math.max(0,accounts.size()-7));
        return true;
    }
    @Override protected boolean handlePress(double mx,double my,int button){
        if(button!=0||scale==0)return false;
        focus=-1;
        int id=hit(mx/scale,my/scale);
        if(open){
            if(id>=20)AccountStore.waehlen(accounts.get(id-20).id());
            open=false;updateAccounts();return true;
        }
        switch(id){
            case 0 -> client.setScreen(new SelectWorldScreen(this));
            case 1 -> client.setScreen(new MultiplayerScreen(this));
            case 2 -> client.setScreen(new VisualQuickMenu(this));
            case 3 -> client.setScreen(VisualCosmeticsScreen.oeffnen(this));
            case 4 -> client.setScreen(new RealmsMainScreen(this));
            case 5 -> client.setScreen(new OptionsScreen(this,client.options));
            case 6 -> client.scheduleStop();
            case 7 -> {updateAccounts();open=true;}
            case 8,9,10 -> {
                if(LauncherLook.enabled()){LauncherLook.toggle();return true;}
                if(VConfig.get().titleScene!=id-8){
                    VConfig.get().titleScene=id-8;
                    VConfig.save();
                }
            }
            default -> {
                if(id<11)return false;
                var s=servers.get(id-11);
                ConnectScreen.connect(this,client,ServerAddress.parse(s.address),s,false,null);
            }
        }
        return true;
    }
    @Override public boolean shouldCloseOnEsc(){return open;}
    @Override public void close(){open=false;}
}
