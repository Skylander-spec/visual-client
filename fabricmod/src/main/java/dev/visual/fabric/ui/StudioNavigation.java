package dev.visual.fabric.ui;

import com.google.gson.Gson;
import dev.visual.fabric.*;
import dev.visual.fabric.NavigationData.Area;
import dev.visual.fabric.NavigationData.Pin;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.option.KeyBinding;
import net.minecraft.util.WorldSavePath;
import net.minecraft.util.hit.BlockHitResult;
import net.minecraft.util.hit.HitResult;
import net.minecraft.util.math.BlockPos;
import net.fabricmc.fabric.api.client.message.v1.ClientReceiveMessageEvents;
import net.fabricmc.fabric.api.client.message.v1.ClientSendMessageEvents;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.ArrayList;
import java.util.UUID;
import java.util.concurrent.Executors;
import static org.lwjgl.glfw.GLFW.*;

/** Client-only, bounded state for each account, save/server and dimension. */
public final class StudioNavigation {
    private StudioNavigation(){}
    private static KeyBinding pinKey;
    private static Object world;
    private static boolean really,dead;
    private static Path file;
    private static final Gson JSON=new Gson();
    private static final java.util.concurrent.ExecutorService writer=Executors.newSingleThreadExecutor(r->{
        var thread=new Thread(r,"Visual map");thread.setDaemon(true);return thread;
    });
    private static volatile Path writeError;
    static String notice="";
    static long until,waiting,expiry;
    private static Pin corner,deleted;
    private static int deletedIndex=-1;
    static Area reported;
    private static boolean readError;
    private static final class State {
        ArrayList<Pin> pins=new ArrayList<>();
        int active;
        Area manual;
    }
    private static State state=new State();
    public static void register(){
        pinKey=Compat.registerPinKey();
        // This only observes an explicit player command. No chat or packets are sent here.
        ClientSendMessageEvents.COMMAND.register(command->{
            if(really && NavigationData.query(command)){
                waiting=System.nanoTime()+15_000_000_000L;
                reported=null;
                show("wait");
            }
        });
        ClientReceiveMessageEvents.GAME.register((message,overlay)->{
            if(!NavigationData.awaiting(really,overlay,waiting,System.nanoTime()))return;
            var bounds=NavigationData.reported(message.getString());
            if(bounds==null)return;
            reported=bounds;waiting=0;expiry=System.nanoTime()+120_000_000_000L;
            if(VConfig.get().navBoundary==0){VConfig.get().navBoundary=1;VConfig.save();}
            show("server");
        });
    }
    public static boolean precision(){
        var mc=MinecraftClient.getInstance();
        return mc!=null&&mc.isWindowFocused()&&mc.getOverlay()==null&&Compat.isKeyDown(mc,GLFW_KEY_LEFT_ALT);
    }
    public static void tick(MinecraftClient mc){
        if(world!=mc.world||mc.world!=null&&mc.player!=null&&file==null)enter(mc);
        while(pinKey!=null && pinKey.wasPressed()){
            if(mc.player!=null&&mc.currentScreen==null&&mc.getOverlay()==null&&mc.isWindowFocused()
                    &&!Compat.isKeyDown(mc,GLFW_KEY_F3)&&!Compat.isKeyDown(mc,GLFW_KEY_LEFT_CONTROL)
                    &&!Compat.isKeyDown(mc,GLFW_KEY_RIGHT_CONTROL))
                action(precision()?7:6);
        }
        if(mc.player==null||mc.world==null)return;
        if(waiting!=0&&System.nanoTime()>waiting){waiting=0;show("unknown");}
        if(reported!=null&&expiry-System.nanoTime()<=0){reported=null;show("refresh");}
        if(!dead&&!mc.player.isAlive()&&VConfig.get().navDeath!=0){
            var p=mc.player.getBlockPos();
            state.pins.removeIf(m->m.kind()==6);
            if(state.pins.size()<24)add(new Pin(p.getX(),p.getY(),p.getZ(),6,3));
            else show("full");
        }
        dead=!mc.player.isAlive();
    }
    private static void enter(MinecraftClient mc){
        world=mc.world;
        state=new State();reported=null;corner=deleted=null;
        really=dead=readError=false;file=null;waiting=until=0;
        if(mc.player==null||mc.world==null)return;
        var server=mc.getCurrentServerEntry();
        really=server!=null&&NavigationData.reallyWorld(server.address);
        var local=mc.getServer();
        String key=local!=null?"local/"+local.getSavePath(WorldSavePath.ROOT).normalize().getFileName():
                server!=null?"server/"+server.address.toLowerCase(java.util.Locale.ROOT):"session/"+UUID.randomUUID();
        key+="/"+mc.player.getUuid()+"/"+mc.world.getRegistryKey().getValue();
        String slug=UUID.nameUUIDFromBytes(key.getBytes(StandardCharsets.UTF_8)).toString();
        file=mc.runDirectory.toPath().resolve("config").resolve("visual-markers").resolve(slug+".json");
        if(Files.notExists(file))return;
        try{
            if(Files.size(file)>65536)throw new IllegalArgumentException();
            var loaded=JSON.fromJson(Files.readString(file),State.class);
            if(loaded==null||loaded.pins==null||loaded.pins.size()>24||
                    loaded.pins.stream().anyMatch(p->p==null||!p.valid())||
                    loaded.manual!=null&&!loaded.manual.valid())throw new IllegalArgumentException();
            loaded.active=Math.clamp(loaded.active,0,Math.max(0,loaded.pins.size()-1));
            state=loaded;
        }catch(Exception e){readError=true;show("error");}
    }
    private static void save(){
        if(file==null||readError)return;
        final var dest=file;
        String bytes=JSON.toJson(state);
        writer.execute(()->{
            try{
                Files.createDirectories(dest.getParent());
                Path temp=Files.createTempFile(dest.getParent(),"pin-",".tmp");
                try{
                    Files.writeString(temp,bytes);
                    try{Files.move(temp,dest,StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);}
                    catch(AtomicMoveNotSupportedException e){Files.move(temp,dest,StandardCopyOption.REPLACE_EXISTING);}
                }finally{Files.deleteIfExists(temp);}
                if(dest.equals(writeError))writeError=null;
            }catch(Exception e){writeError=dest;}
        });
    }
    static String tr(String key){return VText.t("nav."+key);}
    private static void show(String key){notice=key;until=System.nanoTime()+2_500_000_000L;}
    static String message(){
        if(readError||file!=null&&file.equals(writeError))return tr("error");
        return until>System.nanoTime()?tr(notice):"";
    }
    static Pin pin(){return state.pins.isEmpty()?null:state.pins.get(state.active);}
    private static void add(Pin pin){
        if(!pin.valid()||state.pins.size()>=24){show("full");return;}
        deleted=null;
        state.pins.add(pin); state.active=state.pins.size()-1;
        VConfig c=VConfig.get();
        if(c.navTracker==0){c.navTracker=1;VConfig.save();}
        show("placed");save();
    }
    static boolean canUndo(){return deleted!=null&&deletedIndex>=0;}
    static Pin at(int index){return state.pins.get(index);}
    static void select(int index){
        if(index<0||index>=size())return;
        state.active=index;
        deleted=null;
        if(VConfig.get().navTracker==0){VConfig.get().navTracker=1;VConfig.save();}
        save();
    }
    static int index(){return state.active+1;}
    static int size(){return state.pins.size();}
    static boolean real(){return really;}
    static Area area(){return reported!=null?reported:state.manual;}
    static String pinName(Pin pin){
        return pin.kind()==6?StudioSettings.text(StudioSettings.PAGES[5].items()[3].name()):
                StudioSettings.PAGES[5].items()[1].format(pin.kind());
    }
    static void action(int n){
        var mc=MinecraftClient.getInstance();
        if(mc.world==null||mc.player==null){show("noWorld");return;}
        if(world!=mc.world||file==null)enter(mc);
        if(n!=1)deleted=null;
        BlockPos p=mc.player.getBlockPos();
        VConfig c=VConfig.get();
        switch(n){
            case 0,6 -> {
                if(n==0){
                    if(!(mc.crosshairTarget instanceof BlockHitResult block)||block.getType()!=HitResult.Type.BLOCK){show("empty");return;}
                    p=block.getBlockPos();
                }
                add(new Pin(p.getX(),p.getY(),p.getZ(),c.navKind,c.navColor));return;
            }
            case 1 -> {
                if(canUndo()){
                    state.pins.add(Math.min(deletedIndex,size()),deleted);
                    state.active=Math.min(deletedIndex,size()-1);deleted=null;
                }else if(!state.pins.isEmpty()){
                    deletedIndex=state.active;deleted=state.pins.remove(state.active);
                    state.active=Math.min(state.active,Math.max(0,size()-1));
                }else{show("none");return;}
            }
            case 2 -> {corner=new Pin(p.getX(),p.getY(),p.getZ(),0,0);show("chooseB");return;}
            case 3,4 -> {
                int x=p.getX(),z=p.getZ(),r=c.navSpan;
                if(n==3&&corner==null){show("chooseA");return;}
                Area next=n==4?Area.from(x-r,z-r,x+r,z+r):Area.from(corner.x(),corner.z(),x,z);
                if(next==null){show("error");return;}
                state.manual=next;corner=null;reported=null;waiting=0;
                if(c.navBoundary==0){c.navBoundary=2;VConfig.save();}
                show("manual");
            }
            case 5 -> {state.manual=null;reported=null;corner=null;waiting=0;until=0;}
            case 7 -> {
                if(size()==0){show("none");return;}
                select((state.active+1)%size());return;
            }
            default -> {return;}
        }
        save();
    }
}
