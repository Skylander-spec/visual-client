package dev.visual.fabric.ui;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import dev.visual.fabric.Compat;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.texture.NativeImage;
import net.minecraft.util.Identifier;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;

import static dev.visual.fabric.ui.StudioCanvas.*;

/** A local snapshot from the launcher. Only this in-game control writes the shared switch. */
public final class LauncherLook {
    private LauncherLook() {}
    private static Path directory() {
        try {
            // The Windows java launcher can replace characters outside the
            // system code page with '?'. Accept UTF-8 through an ASCII option.
            String encoded=System.getProperty("visual.lookDir64");
            if(encoded!=null && encoded.length()<65536){
                Path dir=Path.of(new String(java.util.Base64.getUrlDecoder().decode(encoded),StandardCharsets.UTF_8));
                if(dir.isAbsolute())return dir;
            }
        } catch(IllegalArgumentException ignored) {}
        return FabricLoader.getInstance().getGameDir().resolve("visual-look");
    }
    private static final Path DIR=directory();
    private static final Path SWITCH=DIR.resolve("enabled.txt");
    private record Palette(int accent,int bright,boolean motion,String scene) {}
    private static final Palette PALETTE=palette();
    private static boolean active=readSwitch();
    private static boolean attempted;
    private static boolean panoramic;
    static boolean panoramic(){return panoramic;}
    private static Identifier texture;
    private static long errorUntil;

    private static int rgb(JsonObject o,String key,int fallback){
        if(!o.has(key))return fallback;
        long value=o.get(key).getAsLong();
        return value>=0 && value<=0xffffff ? (int)value|0xff000000 : fallback;
    }
    private static Palette palette(){
        try{
            Path f=DIR.resolve("appearance.json");
            if(Files.size(f)<=2048){
                var o=JsonParser.parseString(Files.readString(f)).getAsJsonObject();
                String scene=o.has("scene")?o.get("scene").getAsString():"sakura";
                return new Palette(rgb(o,"accent",0xffad82ff),rgb(o,"bright",0xffd2b7ff),
                    !o.has("motion") || o.get("motion").getAsBoolean(),
                    switch(scene){case "village","sunset","panorama"->scene;default->"sakura";});
            }
        }catch(IOException|RuntimeException ignored){}
        return new Palette(0xffad82ff,0xffd2b7ff,true,"sakura");
    }
    private static boolean readSwitch(){
        try{return Files.size(SWITCH)<=8 && Files.readString(SWITCH).equals("1");}
        catch(IOException|RuntimeException ignored){return false;}
    }
    public static boolean enabled(){return active;}
    public static boolean motion(){return !active || PALETTE.motion;}
    public static int accent(){return PALETTE.accent;}
    public static int bright(){return PALETTE.bright;}
    public static boolean menus(){return active || dev.visual.fabric.VConfig.get().clientMenues;}
    public static int tint(int alpha){return alpha<<24 | (PALETTE.accent & 0x00ffffff);}

    static void toggle(){
        try{
            Files.createDirectories(DIR);
            Path tmp=Files.createTempFile(DIR,"switch-", ".tmp");
            try{
                Files.writeString(tmp,active?"0":"1", StandardCharsets.US_ASCII);
                try{Files.move(tmp,SWITCH,StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);}
                catch(AtomicMoveNotSupportedException e){Files.move(tmp,SWITCH,StandardCopyOption.REPLACE_EXISTING);}
                active=!active;
                VStyle.refreshPalette();
                errorUntil=0;
            }finally{Files.deleteIfExists(tmp);}
        }catch(IOException|RuntimeException failure){
            errorUntil=System.nanoTime()+3_000_000_000L;
        }
    }

    // Decode at most once, on the render thread, using the client's texture manager.
    // The launcher bounds and normalizes both the size and the dimensions.
    static Identifier image(){
        if(!active)return null;
        if(attempted)return texture;
        attempted=true;
        try{
            Path path=DIR.resolve(PALETTE.scene+".png");
            long len=Files.size(path);
            boolean panorama=PALETTE.scene.equals("panorama");
            if(len<33 || len>(panorama?12:6)*1024*1024)return null;
            byte[] data=Files.readAllBytes(path);
            ByteBuffer header=ByteBuffer.wrap(data);
            int width=header.getInt(16);
            if(header.getLong()!=0x89504e470d0a1a0aL || header.getInt(20)!=810 ||
                (width!=1440 && !(panorama && width==3840)))return null;
            NativeImage img=NativeImage.read(data);
            try{
                var id=Identifier.of("visualsfabric","launcher/background");
                Compat.registerTexture(MinecraftClient.getInstance(),id,img);
                panoramic=width==3840;
                texture=id;
            }catch(RuntimeException failure){img.close();throw failure;}
        }catch(IOException|RuntimeException ignored){}
        return texture;
    }
    /** Studio palette only. User-defined crosshair, armor and item colors pass through. */
    public static int color(int c){
        if(!active)return c;
        return switch(c){
            case ACCENT -> PALETTE.accent;
            case 0x39ff895b -> tint(63);
            case 0xff39292b -> tint(41);
            case 0xff414250,0xff3d3d4c,0xff343443 -> 0xff424353;
            case HOT,0xffffded4,0xffffba85,0xffb7a3ff -> PALETTE.bright;
            case PAPER -> 0xfff7f6fb;
            case DIM -> 0xffb6b5c7;
            case INK -> 0xff101018;
            case LINE -> 0x1bd7d7ff;
            case 0xff37282a,0xff39333e,0xff322837 -> 0xff2a293a;
            case 0xfa14141d,0xf6171520,0xf5181624 -> 0xfa171721;
            case CARD,0xcd131224 -> 0xf9171721;
            case SLOT,0xff272733,0xff43363f,0xff432e30 -> 0xff20202d;
            case 0xff403644,0xff492d29,0xff2d2543,0xff48343c,0xff64403b -> 0xff2a293a;
            case 0xff201f29,0xff241d21,0xff171620 -> 0xff171721;
            case 0xff494451,0xff925c4b -> 0xff383849;
            case 0xff312f3a -> 0xff262634;
            case 0xffffa7a5 -> 0xffff8e9f;
            case 0xff92909f -> 0xff9291a7;
            case 0xff514e5d -> 0xff404054;
            case 0xe7191624,0xd913121f,0xd3131224,0xe3201b27 -> 0xef171721;
            case 0x75ffd0be,0x33ff6946 -> tint(c>>>24);
            default -> c;
        };
    }

    static void button(StudioCanvas b,int x,int y,int w,int h,boolean hover,boolean key){
        int cy=y+h/2;
        b.round(x,y,w,h,14,hover?HOT:active?tint(145):0x42ffffff);
        b.round(x+2,y+2,w-4,h-4,12,hover?SLOT:CARD);
        if(active)b.round(x+2,y+2,w-4,h-4,12,tint(30));
        b.icon(0,x+12,cy-15,30,active||hover?HOT:PAPER);
        boolean error=errorUntil!=0 && System.nanoTime()<errorUntil;
        b.fit(VText.t(error?"studio.lookError":"studio.launcherLook"),x+50,cy,19,w-(key?151:119),error?0xffff8e9f:PAPER);
        if(key){
            b.round(x+w-96,cy-12,24,24,6,0x22ffffff);
            b.center("L",x+w-84,cy,15,hover?PAPER:DIM);
        }
        int track=x+w-60;
        b.round(track,cy-12,44,24,12,active?ACCENT:0xff585764);
        b.disc(track+(active?32:12),cy,9,active?INK:PAPER);
    }
}
