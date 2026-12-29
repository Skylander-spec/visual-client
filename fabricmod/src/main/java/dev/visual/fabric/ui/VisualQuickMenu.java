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
public final class VisualQuickMenu extends StudioInputScreen {
    private static final String[] MODULES = {"fps", "cps", "keys", "coords", "zoom", "cross"};
    static final String[] PRESETS = {"combat", "explore", "minimal"};
    // Bits in MODULES order. A preset touches only the six switches shown here.
    static final int[] MASKS = {0b110111, 0b011001, 0b010000};
    private final Screen parent;
    private final StudioDock dock = new StudioDock(this);
    private boolean compact, initialized;
    int currentPage(){return page;}
    public boolean searchFocused(){return compact && dock.typing;}
    @Override protected boolean typeInSearch(String text){return compact && dock.type(text);}
    void switchView(){
        if(client.world==null)return;
        handleRelease();
        compact=!compact;
        if(compact)dock.open(page);
        hover=focus=-1;
        fromPage=page;
        opened=change=last=System.nanoTime();
        testStart=-10;
    }


    public VisualQuickMenu(Screen parent) {
        super(Text.literal("Visual Client"));
        this.parent = parent;
        this.page = fromPage = previousPage;
    }

    static int enabled() {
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
    private static boolean visited;
    private static final String[] SHORTCUTS={"hudedit","cosmetics","pet","modules","packs","mods"};
    private static final int[] ICONS={15,10,18,19,27,1};
    private int fromPage,pulseRow=-1;
    private long pulseAt;
    private void pulse(int row){pulseRow=row;pulseAt=System.nanoTime();}
    private static final int ROW=56, Y=168, RANGE=270, LENGTH=226;
    private static String ui(String key){return VText.t("studio."+key);}
    static String label(String key){return VText.t("quick."+key);}
    private final float[] switches=new float[6];
    private int page,hover=-1,drag=-1,focus=-1;
    private long opened=System.nanoTime(),change=opened,last=opened;
    private double testStart=-10;
    private boolean kill=true;
    private float scale,ox,oy;
    private static String item(int p,int i){return p==0?label(MODULES[i]):StudioSettings.text(StudioSettings.PAGES[p].items()[i].name());}

    public boolean hotkey(int key) {
        if(compact && dock.key(key))return true;
        if(key==GLFW_KEY_V && client.world!=null){switchView();return true;}
        if(key>=GLFW_KEY_1 && key<=GLFW_KEY_6){toggle(key-GLFW_KEY_1);return true;}
        if(drag<0 && key>=GLFW_KEY_7 && key<=GLFW_KEY_9){preset(key-GLFW_KEY_7);return true;}
        if(drag<0 && (page==3||page==7) && (key==GLFW_KEY_H||key==GLFW_KEY_K)){
            testEffect(key==GLFW_KEY_K);return true;
        }
        if(key==GLFW_KEY_L && drag<0){LauncherLook.toggle();return true;}
        if(key==GLFW_KEY_ESCAPE || key==GLFW_KEY_E){close();return true;}
        if(key==GLFW_KEY_Q || key==GLFW_KEY_TAB){
            select(Math.floorMod(page+(key==GLFW_KEY_Q?-1:1),StudioSettings.PAGES.length));
            if(compact)dock.follow(page);
            return true;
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
    void select(int value) {
        if(value==page)return;
        handleRelease();
        fromPage=page;
        pulseRow=-1;
        previousPage=page=value;
        hover=focus=-1;
        change=System.nanoTime();
        testStart=-10;
    }
    void adjust(int i,int direction){
        StudioSettings.adjust(page,i,direction);
        pulse(i);
        if(!StudioMotionView.active()){testStart=-10;return;}
        if(page==7)play(i!=1,false);
        if(page==3 && i<=1)play(i==1,false);
        if(page==2 && i==5)play(false,false);
    }
    public void toggle(int i){
        if(i<0||i>5)return;
        if(page==0){set(enabled() ^ (1<<i));pulse(i);}
        else adjust(i,1);
    }
    @Override protected boolean festeGroesse(){return false;}
    @Override protected void init(){
        if(!initialized){
            initialized=true;
            compact=client.world!=null;
            if(compact && !visited)page=fromPage=previousPage=1;
            visited=true;
            if(compact)dock.open(page);
        }
        scale=Math.min(width/1450f,height/818f);
        ox=(width-802*scale)*.5f;
        oy=(height-692*scale)*.5f;
        for(int i=0;i<6;i++)switches[i]=(enabled()>>i)&1;
    }
    private int row(double x,double y){
        if(x<22||x>=594||y<Y||y>=Y+6*ROW)return -1;
        return (int)((y-Y)/ROW);
    }
    void preset(int index){
        pulse(6+index);
        if(page==0){set(MASKS[index]);return;}
        StudioSettings.apply(page,index);
        if(StudioMotionView.active())play(true,false);
        else testStart=-10;
    }
    void testEffect(boolean death){
        if(page==3 && client.world!=null){
            client.setScreen(null);
            StudioEffects.preview(death);
        }else play(death,true);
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
        if(compact)return dock.press(mx,my,button);
        double x=(mx-ox)/scale,y=(my-oy)/scale;
        if(client.world!=null && inside(x,y,804,14,125,33)){switchView();return true;}
        if(button==0 && drag<0 && inside(x,y,0,622,310,54)){LauncherLook.toggle();return true;}
        int i=row(x,y);
        if(i>=0) {
            if(page==0){toggle(i);return true;}
            var opt=StudioSettings.PAGES[page].items()[i];
            if(button==0 && opt.labels().length==0 && x>=RANGE-8 && x<=RANGE+LENGTH+8){
                drag=i;return handleDrag(mx,my);
            }
            if((page==1 || page==5 || page==7) && i==2 && button==0 && x>=346 && x<581){
                StudioSettings.choose(page,2,(int)((x-346)/47));pulse(2);return true;
            }
            adjust(i,button==2?0:button==1 || (x>=311 && x<385)?-1:1);
            return true;
        }
        if(button!=0)return false;
        if(inside(x,y,949,22,44,44)){close();return true;}
        for(i=0;i<StudioSettings.PAGES.length;i++)if(inside(x,y,StudioMotionView.LEFT,StudioMotionView.TOP+i*StudioMotionView.PITCH,StudioMotionView.TILE,StudioMotionView.H)){select(i);return true;}
        for(i=0;i<3;i++)if(inside(x,y,206+i*129,103,124,40)){
            preset(i);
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
        if(page==8){
            if(inside(x,y,632,438,344,50)){
                if(x<804)adjust(0,1);
                else close();
            }else if(inside(x,y,632,152,344,230))adjust(0,1);
            return true;
        }
        if(page==6){
            if(inside(x,y,632,438,344,50)){StudioSettings.choose(6,0,VConfig.get().nearMode==0?3:0);pulse(0);}
            return true;
        }
        if(inside(x,y,624,438,356,50)){
            if(page==0){
                if(client.world!=null)client.setScreen(new HudEditorScreen(this));
                else client.setScreen(VisualHomeScreen.eigeneModule(this));
            }else testEffect(x>=802);
            return true;
        }
        if(inside(x,y,624,104,356,284)&&page>0){play(x>=802,true);return true;}
        return false;
    }
    @Override protected boolean handleScroll(double amount){
        if(compact)return dock.wheel(amount);
        if(page==0||hover<0||amount==0)return false;
        adjust(hover,amount<0?-1:1);
        return true;
    }
    @Override protected boolean handleDrag(double mx,double my){
        if(compact)return dock.drag(mx,my);
        if(drag<0)return false;
        StudioSettings.range(page,drag,((float)(mx-ox)/scale-RANGE)/LENGTH);
        return true;
    }
    @Override protected boolean handleRelease(){
        if(compact)return dock.release();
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
        boolean moving=StudioMotionView.active();
        double tempo=StudioMotionView.rate();
        double clock=(stamp-opened)*1e-9;
        double t=moving?clock*tempo:0;
        if(compact){
            dock.draw(ctx,mx,my,t);
            return;
        }
        double progress=moving?Math.min(1,(stamp-change)*1e-9*tempo/.31):1;
        double glow=VConfig.get().motionGlow*.01;
        double playAge=(clock-testStart)*tempo;
        float speed=moving?(float)(1-Math.exp((last-stamp)*2.1e-8*tempo)):1f;last=stamp;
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
        skalieren(ctx,ox,oy,scale);
        try{
            var b=new StudioCanvas(ctx,px,py,t);
            StudioMotionView.header(b,page,fromPage,progress,t);
            if(client.world!=null){
                b.round(804,14,125,33,9,SLOT);
                b.center(StudioDock.t("Klein · V","Compact · V","Мини · V"),866,31,16,PAPER);
            }
            int tint=StudioMotionView.light(255);
            b.light(837,341,174,StudioMotionView.light(glow*31));
            b.round(615,99,378,404,17,0x08ffffff);
            b.rect(22,524,964,1,LINE);
            b.text(VText.t("studio.presets"),27,123,19,DIM);
            for(int i=0;i<3;i++){
                int x=206+129*i;
                boolean selected=page==0?enabled()==MASKS[i]:StudioSettings.matches(page,i);
                String s=page==0?label(PRESETS[i]):StudioSettings.text(StudioSettings.PAGES[page].presets()[i].name());
                boolean over=b.hit(x,103,124,40);
                b.round(x,103,124,40,12,selected?StudioMotionView.light(45):over?0x25ffffff:0x10ffffff);
                if(selected)b.round(x+40,140,44,3,1,tint);
                b.center(s,x+62,123,measure(s,17)>113?15:17,selected?tint:PAPER);
            }
            for(int i=0;i<6;i++) drawRow(b,i,speed);
            LauncherLook.button(b,0,622,310,54,b.hit(0,622,310,54),true);
            b.round(320,622,688,54,14,0x08ffffff);
            b.round(904,634,88,30,8,SLOT);
            b.center("Esc / E",948,649,16,DIM);
            if(page==5)StudioNavDraw.mapWindow(b);
            else if(page==4)StudioNavDraw.focusWindow(b);
            else if(page==6)StudioNear.preview(b,t);
            else if(page==7)StudioMotionView.preview(b,t,playAge,kill);
            else if(page==8)StudioWorldView.preview(b,t);
            else StudioPreview.draw(b,page,enabled(),t,t-playAge,kill,client.world!=null);
            if(page==5)return;
            for(int i=0;i<6;i++){
                int x=18+162*i;
                boolean over=b.hit(x,543,160,52);
                boolean dim=i==0&&client.world==null;
                b.round(x+3,543,154,52,12,over&&!dim?StudioMotionView.light(42):0x0dffffff);
                String name=ui(SHORTCUTS[i]);
                int size=measure(name,17)>114?15:17, start=x+(160-measure(name,size)-34)/2;
                b.icon(ICONS[i],start,555,28,over&&!dim?tint:dim?0xff626375:DIM);
                b.text(name,start+33,569,size,dim?0xff737480:PAPER);
            }
            String tip=b.hit(0,622,310,54)?ui("lookHint"):
                    StudioMotionView.message(page==0?"hud":page==3||page==7?"bindings":"controls");
            b.center(tip,612,649,Math.min(16,16*548/Math.max(1,measure(tip,16))),PAPER);
        }finally{zurueckskalieren(ctx);}
    }
    private void drawRow(StudioCanvas b,int i,float speed) {
        int y=Y+i*ROW,cy=y+27;
        boolean over=i==hover||i==focus||i==drag;
        int tint=StudioMotionView.light(255);
        b.round(22,y+2,572,50,12,over?0x18ffffff:0x0cffffff);
        if(StudioMotionView.active()&&(pulseRow==i||pulseRow>5)){
            double u=(last-pulseAt)*1e-9*StudioMotionView.rate()*4.5;
            if(u>=0&&u<1)b.round(22,y+1,572,52,10,StudioMotionView.light(52*Math.sin(Math.PI*u)));
        }
        if(over)b.round(22,cy-12,3,24,1,tint);
        b.round(35,cy-13,26,26,8,over?StudioMotionView.light(45):0x0effffff);
        b.center(""+(i+1),48,cy,15,over?tint:DIM);
        double u=StudioMotionView.active()?Math.clamp((last-change)*1e-9*StudioMotionView.rate()*1.35/.31-i*.065,0,1):1;
        int slide=(int)(25*Math.pow(1-u,3));
        b.fit(item(page,i),78+slide,cy,19,180-slide,PAPER);
        if(page==0){
            boolean on=(enabled()&(1<<i))!=0;
            b.right(label(MODULES[i]+".info"),502,cy,16,DIM);
            switches[i]+=((on?1:0)-switches[i])*speed;
            b.round(524,cy-14,51,28,14,on?tint:0xff414250);
            b.disc(538+Math.round(23*switches[i]),cy,10,on?INK:0xffe6e5ec);
            return;
        }
        var opt=StudioSettings.PAGES[page].items()[i];
        int value=StudioSettings.get(VConfig.get(),opt);
        String cap=opt.format(value);
        if((page==1||page==5||page==7)&&i==2){
            for(int j=0;j<5;j++){
                int x=369+47*j;
                if(value==j){b.disc(x,cy,17,PAPER);b.disc(x,cy,15,INK);}
                b.disc(x,cy,12,0xff000000|StudioEffects.TINT[j]);
                if(value==j)b.icon(22,x-11,cy-11,22,INK);
            }
        }else if(opt.labels().length==0){
            int fill=(value-opt.min())*LENGTH/(opt.max()-opt.min());
            b.round(RANGE,cy-3,LENGTH,6,3,0xff3d3d4c);
            if(fill>0)b.round(RANGE,cy-3,fill,6,3,tint);
            if(over)b.light(RANGE+fill,cy,30,StudioMotionView.light(VConfig.get().motionGlow*1.46));
            b.disc(RANGE+fill,cy,over?10:8,PAPER);
            b.right(cap,574,cy,18,over?tint:PAPER);
        }else{
            int x=333;
            b.round(324,cy-18,262,36,9,0x51080a12);
            b.icon(8,x,cy-14,28,b.hit(x-12,cy-22,58,44)?HOT:DIM);
            b.center(cap,455,cy,18,value==opt.initial()?PAPER:tint);
            b.icon(7,550,cy-14,28,b.hit(531,cy-22,54,44)?HOT:DIM);
        }
    }
    @Override public void close(){client.setScreen(parent);}
    @Override public boolean shouldPause(){return parent!=null&&parent.shouldPause();}
}
