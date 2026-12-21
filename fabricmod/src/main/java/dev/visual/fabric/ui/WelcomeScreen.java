package dev.visual.fabric.ui;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import dev.visual.fabric.OnboardingState;
import dev.visual.fabric.VConfig;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.screen.TitleScreen;
import static org.lwjgl.glfw.GLFW.*;
import static dev.visual.fabric.ui.StudioCanvas.*;
import net.minecraft.particle.ParticlesMode;
import net.minecraft.text.Text;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;

/** A keyboard-accessible first-run flow without a dependency on OneConfig startup. */
public final class WelcomeScreen extends VMouseScreen {
    private static boolean offered;
    private final Screen parent;
    private final JsonObject words;
    private int step;
    private int preset = -1;
    private final boolean[] enabled;
    private static final String[] MODULES = {"fpsHud", "keystrokes", "zoom", "hitSound", "miniMe"};
    private String error = "";

    public WelcomeScreen(Screen parent) {
        super(Text.literal("Visual Client"));
        this.parent = parent;
        var c = VConfig.get();
        enabled = new boolean[]{c.fps, c.keystrokes, c.zoom, c.studioHitSound!=0, c.miniMe};
        words = translations();
    }

    public static void tick(MinecraftClient mc) {
        if (offered || mc.getOverlay() != null || mc.currentScreen == null || mc.world != null) return;
        String name = mc.currentScreen.getClass().getName();
        if (!(mc.currentScreen instanceof TitleScreen) && !name.equals("dev.visual.fabric.ui.VTitleScreen")
                && !name.equals("dev.visual.fabric.ui.VisualTitleScreen")) return;
        offered = true;
        if (!OnboardingState.completed(stateFile(mc), mc.getGameVersion())) mc.setScreen(new WelcomeScreen(mc.currentScreen));
    }

    private static Path stateFile(MinecraftClient mc) {
        return mc.runDirectory.toPath().resolve("config/visual-welcome.properties");
    }

    private JsonObject translations() {
        var mc = MinecraftClient.getInstance();
        String language = mc.options.language;
        try {
            var file = mc.runDirectory.toPath().resolve("config/visual-launcher.json");
            if (Files.isRegularFile(file)) language = JsonParser.parseString(Files.readString(file)).getAsJsonObject().get("language").getAsString();
        } catch (Exception ignored) { }
        String code = Map.of("de", "de_de", "ru", "ru_ru", "en", "en_us").getOrDefault(language, language);
        if (!java.util.Set.of("de_de", "ru_ru", "en_us").contains(code)) code = "en_us";
        try (var input = getClass().getResourceAsStream("/assets/visualsfabric/lang/" + code + ".json")) {
            return JsonParser.parseReader(new java.io.InputStreamReader(input, java.nio.charset.StandardCharsets.UTF_8)).getAsJsonObject();
        } catch (Exception ignored) { return new JsonObject(); }
    }

    private String t(String key) {
        var value = words.get("vc.welcome." + key);
        return value == null ? VText.t("welcome."+key) : value.getAsString();
    }
    private static final String[] CHOICES={"fps","balanced","quality","keep"};
    private final long started=System.nanoTime();
    private int focus=-1;
    private float scale,ox,oy;
    @Override protected boolean festeGroesse(){return false;}
    @Override protected void init(){
        scale=Math.min(width/1220f,height/760f);
        ox=(width-970*scale)*.5f; oy=(height-568*scale)*.5f;
    }
    private int rows(){return step==0?0:step==1?4:5;}
    private void choose(int i){
        if(i==rows()){
            if(step==0)close();else{step--;focus=-1;}
        }else if(i==rows()+1){
            if(step==2)finish();else{step++;focus=-1;}
        }else if(i>=0&&i<rows()){
            if(step==1)preset=i==3?-1:i;
            if(step==2)enabled[i]=!enabled[i];
        }
    }
    public boolean hotkey(int key){
        if(key==GLFW_KEY_ENTER||key==GLFW_KEY_KP_ENTER||key==GLFW_KEY_SPACE){
            choose(focus<0?rows()+1:focus);return true;
        }
        if(key==GLFW_KEY_TAB||key==GLFW_KEY_DOWN||key==GLFW_KEY_RIGHT){focus=(focus+1)%(rows()+2);return true;}
        if(key==GLFW_KEY_UP||key==GLFW_KEY_LEFT){focus=Math.floorMod((focus<0?0:focus)-1,rows()+2);return true;}
        return false;
    }
    private int hit(double x,double y){
        if(inside(x,y,402,478,173,54))return rows();
        if(inside(x,y,712,478,215,54))return rows()+1;
        for(int i=0;i<rows();i++)if(inside(x,y,402,160+i*54,526,48))return i;
        return -1;
    }
    @Override protected boolean handlePress(double x,double y,int button){
        if(button!=0||scale==0)return false;
        int picked=hit((x-ox)/scale,(y-oy)/scale);
        if(picked<0)return false;
        focus=-1;choose(picked);return true;
    }

    private void finish() {
        var mc = MinecraftClient.getInstance();
        var options = mc.options;
        if (preset >= 0) {
            options.getViewDistance().setValue(new int[]{8, 12, 16}[preset]);
            options.getSimulationDistance().setValue(new int[]{5, 8, 10}[preset]);
            options.getEntityDistanceScaling().setValue(new double[]{0.6, 0.85, 1.0}[preset]);
            options.getParticles().setValue(new ParticlesMode[]{ParticlesMode.MINIMAL, ParticlesMode.DECREASED, ParticlesMode.ALL}[preset]);
            options.write();
        }
        var c = VConfig.get();
        c.fps = enabled[0]; c.keystrokes = enabled[1]; c.zoom = enabled[2]; c.studioHitSound = enabled[3]?Math.max(1,c.studioHitSound):0; c.miniMe = enabled[4];
        VConfig.save();
        try { OnboardingState.complete(stateFile(mc), mc.getGameVersion()); }
        catch (Exception failure) { error = t("saveError"); return; }
        close();
    }

    @Override public void close() {
        MinecraftClient.getInstance().setScreen(parent);
    }

    @Override public void renderBackground(DrawContext ctx,int mx,int my,float delta){}
    @Override public void render(DrawContext ctx,int mx,int my,float delta){
        if(scale<=0)return;
        double time=(System.nanoTime()-started)*1e-9;
        var b=new StudioCanvas(ctx,(mx-ox)/scale,(my-oy)/scale,time);
        int hover=hit(b.mx,b.my);
        int w=Math.round(width/scale)+2,h=Math.round(height/scale)+2;
        skalieren(ctx,0,0,scale);
        try{
            b.image(-1,-1,w,h,time,true);
            b.petals(w,h,time); b.rect(-1,-1,w,h,0x990c0917);
        }finally{zurueckskalieren(ctx);}
        skalieren(ctx,ox,oy,scale);
        try{
            b.panel(0,0,970,568,22,0xfa14141d);
            b.image(16,16,342,536,time,true);
            b.face(16,260,342,292,208,384,64,64,0xf4090612);
            b.icon(0,47,436,86,ACCENT);
            b.face(130,456,181,45,403,384,400,99,PAPER);
            b.center("C   L   I   E   N   T",185,520,16,0xffffded4);
            for(int i=0;i<3;i++)b.round(402+i*43,40,36,6,3,i<=step?ACCENT:SLOT);
            b.right((step+1)+"   /   3",926,43,16,DIM);
            b.fit(t(new String[]{"title","performance","modules"}[step]),402,88,31,525,PAPER);
            b.fit(t(new String[]{"intro","performanceHint","modulesHint"}[step]),402,128,18,525,DIM);
            if(step==0) {
                for(int i=0;i<3;i++){
                    int y=176+i*89;
                    b.tex(ART,402,y,94,64,i==1?768:0,i==2?512:0,768,512,1536,1024,PAPER);
                    b.fit(t(new String[]{"introPlay","introPets","introMenu"}[i]),518,y+32,19,407,PAPER);
                }
            }else{
                for(int i=0;i<rows();i++){
                    int y=160+i*54;
                    boolean on=step==1?(i==3?-1:i)==preset:enabled[i];
                    boolean hot=hover==i||focus==i;
                    b.round(402,y,526,48,11,hot?0xff39333e:on?0xff37282a:SLOT);
                    b.text(t(step==1?CHOICES[i]:MODULES[i]),422,y+24,18,on?HOT:PAPER);
                    if(step==1){
                        b.disc(898,y+24,10,on?ACCENT:0xff484755);
                        b.disc(898,y+24,7,INK);
                        if(on)b.disc(898,y+24,5,HOT);
                    }else{
                        b.round(861,y+11,49,26,13,on?ACCENT:0xff494957);
                        b.disc(on?897:874,y+24,9,on?INK:PAPER);
                    }
                }
                if(step==1)b.fit(t("preset"+preset),404,408,17,521,HOT);
            }
            if(!error.isEmpty())b.fit(error,402,448,17,526,0xffff9a9a);
            b.round(402,478,173,54,13,hover==rows()||focus==rows()?0xff414150:SLOT);
            b.center(t(step==0?"later":"back"),488,505,18,PAPER);
            b.round(712,478,215,54,13,hover==rows()+1||focus==rows()+1?HOT:ACCENT);
            b.center(t(step==2?"finish":"next"),803,505,19,INK);
            b.icon(7,877,490,30,INK);
        }finally{zurueckskalieren(ctx);}
    }
}
