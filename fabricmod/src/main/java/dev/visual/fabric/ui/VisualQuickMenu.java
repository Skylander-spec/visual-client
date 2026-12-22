package dev.visual.fabric.ui;

import dev.visual.fabric.StudioSettings;
import dev.visual.fabric.StudioEffects;
import static dev.visual.fabric.ui.StudioCanvas.*;
import static org.lwjgl.glfw.GLFW.*;
import dev.visual.fabric.HudEditorScreen;
import dev.visual.fabric.ModBrowserScreen;
import dev.visual.fabric.VConfig;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.text.Text;

/** Fast in-world controls. No catalog queries, shader reloads or per-frame resource loading. */
public final class VisualQuickMenu extends VMouseScreen {
    private static final String[] MODULES = {"fps", "cps", "keys", "coords", "zoom", "cross"};
    private static final String[] PRESETS = {"combat", "explore", "minimal"};
    // Bits in MODULES order. A preset touches only the six switches shown here.
    private static final int[] MASKS = {0b110111, 0b011001, 0b010000};
    private final Screen parent;


    public VisualQuickMenu(Screen parent) {
        super(Text.literal("Visual Client"));
        this.parent = parent;
        this.page = previousPage;
    }

    private static int enabled() {
        VConfig c = VConfig.get();
        return (c.fps ? 1 : 0) | (c.cps ? 2 : 0) | (c.keystrokes ? 4 : 0) |
                (c.coords ? 8 : 0) | (c.zoom ? 16 : 0) | (c.crosshair ? 32 : 0);
    }

    private static void set(int mask) {
        VConfig c = VConfig.get();
        c.fps = (mask & 1) != 0;
        c.cps = (mask & 2) != 0;
        c.keystrokes = (mask & 4) != 0;
        c.coords = (mask & 8) != 0;
        c.zoom = (mask & 16) != 0;
        c.crosshair = (mask & 32) != 0;
        VConfig.save();
    }

    private static int previousPage;
    private static final String[] SHORTCUTS={"hudedit","cosmetics","pet","modules","packs","mods"};
    private static final int[] ICONS={15,10,18,19,27,1};
    private static final int[] TABS={9,10,11,12,15,20};
    private static final int ROW=56, Y=168, RANGE=270, LENGTH=226;
    private static String ui(String key){return VText.t("studio."+key);}
    private static String label(String key){return VText.t("quick."+key);}
    private final float[] switches=new float[6];
    private int page,hover=-1,drag=-1,focus=-1;
    private long opened=System.nanoTime(),change=opened,last=opened;
    private double testStart=-10;
    private boolean kill=true;
    private float scale,ox,oy;
    private static String title(int i){return StudioSettings.text(StudioSettings.PAGES[i].title());}
    private static String item(int p,int i){return p==0?label(MODULES[i]):StudioSettings.text(StudioSettings.PAGES[p].items()[i].name());}

    public boolean hotkey(int key) {
        if(key>=GLFW_KEY_1 && key<=GLFW_KEY_6){toggle(key-GLFW_KEY_1);return true;}
        if(key==GLFW_KEY_L && drag<0){LauncherLook.toggle();return true;}
        if(key==GLFW_KEY_ESCAPE || key==GLFW_KEY_E){close();return true;}
        if(key==GLFW_KEY_Q || key==GLFW_KEY_TAB){
            select(Math.floorMod(page+(key==GLFW_KEY_Q?-1:1),StudioSettings.PAGES.length));return true;
        }
        if(key==GLFW_KEY_UP || key==GLFW_KEY_DOWN){
            focus=focus<0?(key==GLFW_KEY_UP?5:0):Math.floorMod(focus+(key==GLFW_KEY_UP?-1:1),6);
            return true;
        }
        int i=focus>=0?focus:hover;
        if(i>=0 && (key==GLFW_KEY_R || key==GLFW_KEY_MINUS || key==GLFW_KEY_EQUAL ||
              key==GLFW_KEY_LEFT || key==GLFW_KEY_RIGHT || key==GLFW_KEY_ENTER || key==GLFW_KEY_SPACE)){
            if(page==0)toggle(i);
            else adjust(i,key==GLFW_KEY_R?0:key==GLFW_KEY_MINUS||key==GLFW_KEY_LEFT?-1:1);
            return true;
        }
        return false;
    }
    private void select(int value) {
        if(value==page)return;
        handleRelease();
        previousPage=page=value;
        hover=focus=-1;
        change=System.nanoTime();
        testStart=-10;
    }
    private void adjust(int i,int direction){
        StudioSettings.adjust(page,i,direction);
        if(page==3 && i<=1)play(i==1,false);
        if(page==2 && i==5)play(false,false);
    }
    public void toggle(int i){
        if(i<0||i>5)return;
        if(page==0)set(enabled() ^ (1<<i));
        else adjust(i,1);
    }
    @Override protected boolean festeGroesse(){return false;}
    @Override protected void init(){
        scale=Math.min(width/1350f,height/852f);
        ox=(width-1008*scale)*.5f;
        oy=(height-612*scale)*.5f;
        for(int i=0;i<6;i++)switches[i]=(enabled()>>i)&1;
    }
    private int row(double x,double y){
        if(x<22||x>=594||y<Y||y>=Y+6*ROW)return -1;
        return (int)((y-Y)/ROW);
    }
    private void play(boolean death,boolean audio){
        kill=death;
        testStart=(System.nanoTime()-opened)*1e-9;
        if(audio && page==3){
            var c=VConfig.get();
            StudioEffects.sound(kill?c.studioKillSound:c.studioHitSound);
        }
    }
    @Override protected boolean handlePress(double mx,double my,int button){
        if(button>2||scale<=0)return false;
        focus=-1;
        double x=(mx-ox)/scale,y=(my-oy)/scale;
        if(button==0 && drag<0 && inside(x,y,0,622,310,54)){LauncherLook.toggle();return true;}
        int i=row(x,y);
        if(i>=0) {
            if(page==0){toggle(i);return true;}
            var opt=StudioSettings.PAGES[page].items()[i];
            if(button==0 && opt.labels().length==0 && x>=RANGE-8 && x<=RANGE+LENGTH+8){
                drag=i;return handleDrag(mx,my);
            }
            if((page==1 || page==5) && i==2 && button==0 && x>=346 && x<581){
                StudioSettings.choose(page,2,(int)((x-346)/47));return true;
            }
            adjust(i,button==2?0:button==1 || (x>=311 && x<385)?-1:1);
            return true;
        }
        if(button!=0)return false;
        if(inside(x,y,954,-11,44,55)){close();return true;}
        for(i=0;i<6;i++)if(inside(x,y,78+i*145,-23,136,75)){select(i);return true;}
        for(i=0;i<3;i++)if(inside(x,y,206+i*129,103,124,40)){
            if(page==0)set(MASKS[i]);
            else {StudioSettings.apply(page,i);play(true,false);}
            return true;
        }
        for(i=0;i<6;i++)if(inside(x,y,18+162*i,543,160,52)){
            if(page==5){StudioNavigation.action(i);return true;}
            switch(i){
                case 0 -> {if(client.world!=null)client.setScreen(new HudEditorScreen(this));}
                case 1 -> client.setScreen(VisualCosmeticsScreen.oeffnen(this));
                case 2 -> ModuleRegistry.all(this).stream().filter(m->m.id.equals("minime"))
                          .findFirst().ifPresent(m->client.setScreen(new ModuleDetailScreen(this,m)));
                case 3 -> client.setScreen(VisualHomeScreen.eigeneModule(this));
                case 4,5 -> client.setScreen(new ModBrowserScreen(this,i==4?"resourcepack":"mod"));
            }
            return true;
        }
        if(page==5){
            if(StudioNavDraw.selectSlot(x,y))return true;
            if(inside(x,y,632,438,168,50))StudioNavigation.action(6);
            else if(inside(x,y,808,438,168,50))StudioNavigation.action(7);
            return true;
        }
        if(page==4)return true;
        if(inside(x,y,624,438,356,50)){
            if(page==0){
                if(client.world!=null)client.setScreen(new HudEditorScreen(this));
                else client.setScreen(VisualHomeScreen.eigeneModule(this));
            }else if(page==3 && client.world!=null){
                client.setScreen(null);
                StudioEffects.preview(x>=802);
            }else play(x>=802,true);
            return true;
        }
        if(inside(x,y,624,104,356,284)&&page>0){play(x>=802,true);return true;}
        return false;
    }
    @Override protected boolean handleScroll(double amount){
        if(page==0||hover<0||amount==0)return false;
        adjust(hover,amount<0?-1:1);
        return true;
    }
    @Override protected boolean handleDrag(double mx,double my){
        if(drag<0)return false;
        StudioSettings.range(page,drag,((float)(mx-ox)/scale-RANGE)/LENGTH);
        return true;
    }
    @Override protected boolean handleRelease(){
        if(drag<0)return false;
        int before=drag;
        drag=-1;
        VConfig.save();
        if(page==3 && before==4)StudioEffects.sound(Math.max(VConfig.get().studioHitSound,VConfig.get().studioKillSound));
        return true;
    }
    @Override public void removed(){handleRelease();super.removed();}
    @Override public void renderBackground(DrawContext ctx,int mx,int my,float delta){}
    @Override public void render(DrawContext ctx,int mx,int my,float delta){
        if(scale<=0)return;
        long stamp=System.nanoTime();
        double t=(stamp-opened)*1e-9;
        float speed=(float)(1-Math.exp((last-stamp)*2.1e-8));last=stamp;
        float px=(mx-ox)/scale,py=(my-oy)/scale;
        int prev=hover;
        hover=row(px,py);
        if(prev!=hover)focus=-1;
        if(client.world==null){
            skalieren(ctx,0,0,scale);
            new StudioCanvas(ctx,px,py,t).backdrop(Math.clamp(VConfig.get().titleScene,0,2),Math.round(width/scale),Math.round(height/scale),t);
            zurueckskalieren(ctx);
        }
        ctx.fill(0,0,width,height,0x50090515);
        float entry=(float)(14*Math.exp(-t*18));
        skalieren(ctx,ox,oy+entry*scale,scale);
        try{
            var b=new StudioCanvas(ctx,px,py,t);
            b.panel(0,-35,1008,99,19,CARD);
            b.icon(0,12,-16,48,ACCENT);
            b.face(13,32,51,13,403,384,400,99,PAPER);
            for(int i=0;i<6;i++){
                int x=78+i*145;
                boolean active=i==page,over=b.hit(x,-23,136,75);
                int y=-23-(over?2:0);
                b.round(x-2,y-2,140,79,13,active?ACCENT:over?PAPER:0xff393745);
                b.tabArt(i,x,y,136,75,over);
                b.face(x+1,y+8,134,65,208,384,64,64,0xff0a0817);
                b.round(x,y+43,136,32,11,active?ACCENT:0xec17151f);
                int color=active?INK:over?HOT:PAPER;
                String name=title(i);
                int size=measure(name,17)>99?15:17;
                int start=x+(136-28-measure(name,size))/2;
                b.icon(TABS[i],start,y+48,22,color);
                b.text(name,start+27,y+59,size,color);
            }
            if(b.hit(954,-11,44,55))b.round(954,-7,44,44,11,SLOT);
            b.icon(13,962,1,28,PAPER);
            b.panel(0,78,1008,534,18,CARD);
            b.rect(607,104,1,396,LINE);
            b.rect(22,524,964,1,LINE);
            int shift=(int)(9*Math.exp((change-stamp)*1.95e-8));
            b.text(title(page),36+shift,123,29,PAPER);
            for(int i=0;i<3;i++){
                int x=206+129*i;
                boolean selected=page==0?enabled()==MASKS[i]:StudioSettings.matches(page,i);
                String s=page==0?label(PRESETS[i]):StudioSettings.text(StudioSettings.PAGES[page].presets()[i].name());
                b.round(x,103,124,40,11,selected?0xff492d29:b.hit(x,103,124,40)?0xff343443:SLOT);
                b.center(s,x+62,123,measure(s,17)>113?15:17,selected?HOT:PAPER);
            }
            b.rect(30,157,552,1,LINE);
            for(int i=0;i<6;i++) drawRow(b,i,speed);
            LauncherLook.button(b,0,622,310,54,b.hit(0,622,310,54),true);
            b.round(320,622,688,54,14,0xe3201b27);
            b.round(904,634,88,30,8,SLOT);
            b.center("Esc / E",948,649,16,DIM);
            if(page==5)StudioNavDraw.mapWindow(b);
            else if(page==4)StudioNavDraw.focusWindow(b);
            else StudioPreview.draw(b,page,enabled(),t,testStart,kill,client.world!=null);
            if(page==5)return;
            for(int i=0;i<6;i++){
                int x=18+162*i;
                boolean over=b.hit(x,543,160,52);
                boolean dim=i==0&&client.world==null;
                if(over&&!dim)b.round(x,543,160,52,10,SLOT);
                String name=ui(SHORTCUTS[i]);
                int size=measure(name,17)>114?15:17, start=x+(160-measure(name,size)-34)/2;
                b.icon(ICONS[i],start,555,28,over&&!dim?ACCENT:dim?0xff626375:DIM);
                b.text(name,start+33,569,size,dim?0xff737480:PAPER);
            }
            String tip=b.hit(0,622,310,54)?ui("lookHint"):page==0?ui("hudTip"):ui("scroll")+"     /     R   "+ui("reset");
            b.center(tip,612,649,Math.min(16,16*548/Math.max(1,measure(tip,16))),PAPER);
        }finally{zurueckskalieren(ctx);}
    }
    private void drawRow(StudioCanvas b,int i,float speed) {
        int y=Y+i*ROW,cy=y+27;
        boolean over=i==hover||i==focus||i==drag;
        if(over)b.round(22,y+1,572,52,10,0x12ffffff);
        if(i<5)b.rect(36,y+55,540,1,LINE);
        b.round(36,cy-13,26,26,6,over?0x39ff895b:0x14ffffff);
        b.center(""+(i+1),49,cy,15,over?HOT:DIM);
        b.fit(item(page,i),78,cy,19,187,PAPER);
        if(page==0){
            boolean on=(enabled()&(1<<i))!=0;
            b.right(label(MODULES[i]+".info"),502,cy,16,DIM);
            switches[i]+=((on?1:0)-switches[i])*speed;
            b.round(524,cy-14,51,28,14,on?ACCENT:0xff414250);
            b.disc(538+Math.round(23*switches[i]),cy,10,on?INK:0xffe6e5ec);
            return;
        }
        var opt=StudioSettings.PAGES[page].items()[i];
        int value=StudioSettings.get(VConfig.get(),opt);
        String cap=opt.format(value);
        if((page==1||page==5)&&i==2){
            for(int j=0;j<5;j++){
                int x=369+47*j;
                if(value==j){b.disc(x,cy,17,PAPER);b.disc(x,cy,15,INK);}
                b.disc(x,cy,12,0xff000000|StudioEffects.TINT[j]);
                if(value==j)b.icon(22,x-11,cy-11,22,INK);
            }
        }else if(opt.labels().length==0){
            int fill=(value-opt.min())*LENGTH/(opt.max()-opt.min());
            b.round(RANGE,cy-3,LENGTH,6,3,0xff3d3d4c);
            if(fill>0)b.round(RANGE,cy-3,fill,6,3,ACCENT);
            b.disc(RANGE+fill,cy,over?10:8,PAPER);
            b.right(cap,574,cy,18,over?HOT:PAPER);
        }else{
            int x=333;
            b.icon(8,x,cy-14,28,b.hit(x-12,cy-22,58,44)?HOT:DIM);
            b.center(cap,455,cy,18,value==opt.initial()?DIM:HOT);
            b.icon(7,550,cy-14,28,b.hit(531,cy-22,54,44)?HOT:DIM);
        }
    }
    @Override public void close(){client.setScreen(parent);}
    @Override public boolean shouldPause(){return parent!=null&&parent.shouldPause();}
}
