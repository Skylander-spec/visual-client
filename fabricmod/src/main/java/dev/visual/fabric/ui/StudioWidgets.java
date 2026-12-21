package dev.visual.fabric.ui;

import dev.visual.fabric.Compat;
import dev.visual.fabric.VConfig;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.GameMenuScreen;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.widget.*;
import net.minecraft.text.TranslatableTextContent;
import net.minecraft.util.Identifier;
import java.util.WeakHashMap;
import static dev.visual.fabric.ui.StudioCanvas.*;

/** A skin over live controls. Their actions, shortcuts, tooltips and narration stay intact. */
public final class StudioWidgets {
    private StudioWidgets(){}
    private static final long START=System.nanoTime();
    private static final WeakHashMap<ClickableWidget,Hover> hovers=new WeakHashMap<>();
    private static final class Hover {
        private float intensity;
        private long updated;
        float next(boolean active) {
            long now=System.nanoTime();
            float k=updated==0?1f:1f-(float)Math.exp((updated-now)*1.8e-8);
            updated=now;
            return intensity+=((active?1f:0f)-intensity)*k;
        }
    }
    private static int blend(int x,int y,float t){
        int r=(int)((x>>16&255)*(1-t)+(y>>16&255)*t);
        int g=(int)((x>>8&255)*(1-t)+(y>>8&255)*t);
        int b=(int)((x&255)*(1-t)+(y&255)*t);
        return 0xff000000|r<<16|g<<8|b;
    }
    static String key(ClickableWidget w){
        return w.getMessage().getContent() instanceof TranslatableTextContent t ? t.getKey() : "";
    }
    static int icon(String key){
        return switch(key){
            case "menu.returnToGame","selectWorld.select","selectServer.select" -> 16;
            case "gui.advancements" -> 18;
            case "gui.stats" -> 19;
            case "menu.options","options.title" -> 3;
            case "menu.shareToLan","selectServer.direct","menu.server_links" -> 2;
            case "menu.playerReporting" -> 4;
            case "menu.sendFeedback","menu.feedback" -> 30;
            case "menu.reportBugs" -> 20;
            case "gui.done","gui.proceed","gui.yes" -> 22;
            case "gui.back","gui.cancel","gui.toMenu","gui.no" -> 8;
            case "menu.disconnect","menu.returnToMenu" -> 6;
            case "selectServer.add","selectWorld.create" -> 24;
            case "selectServer.refresh","controls.reset" -> 14;
            case "options.language" -> 5;
            case "options.video","options.graphics" -> 9;
            case "options.sounds" -> 29;
            case "options.controls","options.accessibility" -> 15;
            case "options.resourcepack" -> 27;
            case "options.skinCustomisation","options.skinCustomisation.title","options.skinCustomization" -> 10;
            case "options.chat","options.chat.title" -> 4;
            case "options.online","options.online.title" -> 2;
            case "options.credits","credits_and_attribution.button" -> 30;
            case "options.telemetry","telemetry_info.button" -> 19;
            default -> -1;
        };
    }
    private static boolean primary(String key) {
        return switch(key){
            case "menu.returnToGame","gui.done","gui.yes","gui.proceed","selectWorld.select","selectServer.select","selectWorld.create" -> true;
            default -> false;
        };
    }
    private static boolean destructive(String key){
        return key.equals("menu.disconnect")||key.equals("menu.returnToMenu")||key.endsWith(".delete")||key.endsWith(".deleteButton");
    }
    private static StudioCanvas begin(DrawContext ctx,int x,int y){
        Compat.hudPush(ctx);
        Compat.hudTranslate(ctx,x,y);
        Compat.hudScale(ctx,1f/3);
        return new StudioCanvas(ctx,-1,-1,(System.nanoTime()-START)*1.e-9);
    }
    // Preserve arbitrary wrapped text and accessibility labels. Only the screen heading is restyled.
    public static boolean heading(ClickableWidget w,DrawContext ctx){
        if(!VConfig.get().clientMenues||w.getY()>42)return false;
        Screen current=MinecraftClient.getInstance().currentScreen;
        if(current==null||current instanceof GameMenuScreen||w.getWidth()<=0)return false;
        String s=w.getMessage().getString();
        if(s.isBlank()||!s.equals(current.getTitle().getString())||!StudioCanvas.supports(s))return false;
        int x=w.getX()*3,y=w.getY()*3,mid=w.getWidth()*3/2;
        if(Math.abs(x+mid-current.width*1.5)>16 || measure(s,28)>current.width*3-64)return false;
        StudioCanvas b=begin(ctx,0,0);
        try{
            int cx=x+mid,cy=y+w.getHeight()*3/2;
            b.center(s,cx,cy,28,PAPER);
            int wing=measure(s,28)/2+16;
            if(cx>wing+30){
                b.round(cx-wing-30,cy-1,30,3,1,ACCENT);
                b.round(cx+wing,cy-1,30,3,1,ACCENT);
            }
        }finally{Compat.hudPop(ctx);}
        return true;
    }
    public static boolean control(ClickableWidget w,DrawContext ctx,double value){
        if(!VConfig.get().clientMenues || w.getWidth()<8 || w.getHeight()<8)return false;
        String key=key(w);
        boolean slider=value>=0, tab=w instanceof TabButtonWidget;
        boolean menu=StudioPause.isQuick(w);
        boolean pause=MinecraftClient.getInstance().currentScreen instanceof GameMenuScreen;
        if(!slider && !tab && !menu) {
            // Keep icon-only controls and the custom content of extensions.
            if(!(w instanceof ButtonWidget || w instanceof CyclingButtonWidget))return false;
            if(w instanceof TexturedButtonWidget||w instanceof TextIconButtonWidget&&w.getWidth()<=w.getHeight()+6)return false;
            if(!w.getClass().getName().startsWith("net.minecraft."))return false;
        }
        String label=menu?VText.t("studio.menu"):w.getMessage().getString().replace('‑','-').replace('\u00a0',' ').replace('\u2010','-');
        if(label.isBlank()||!StudioCanvas.supports(label))return false;
        if(key.equals("menu.returnToGame"))label=VText.t("studio.resume");
        boolean current=tab&&((TabButtonWidget)w).isCurrentTab();
        boolean light=w.active&&(current||primary(key));
        boolean danger=destructive(key);
        int width=3*w.getWidth(),height=3*w.getHeight();
        int mark=menu?15:icon(key);
        int font=Math.min(pause?26:25,height/2);
        while(font>16 && measure(label,font)>width-22)font--;
        // Retain full scrolling labels for long key bindings and translated options.
        if(measure(label,font)>width-10 && !slider)return false;
        float over=hovers.computeIfAbsent(w,k->new Hover()).next(w.active&&w.isSelected());
        StudioCanvas b=begin(ctx,w.getX(),w.getY());
        try {
            int color=!w.active?0xff92909f:light?INK:danger?0xffffa7a5:PAPER;
            int fill=!w.active?0xff201f29:light?blend(ACCENT,HOT,over):
                    danger?blend(0xff36232f,0xff603039,over):
                    menu?blend(0xff432e30,0xff64403b,over):blend(0xff272733,0xff403644,over);
            int radius=Math.min(14,(height-4)/3);
            int border=w.isFocused()||over>.2f?HOT:light?HOT:menu?0xff925c4b:w.active?0xff494451:0xff312f3a;
            b.round(0,0,width,height,radius,border);
            int edge=w.isFocused()?3:2;
            b.round(edge,edge,width-2*edge,height-2*edge,radius-edge,fill);
            int center=height/2-(slider?6:0);
            if(slider) {
                int travel=width-24, stop=12+(int)Math.round(Math.clamp(value,0d,1d)*travel);
                int y=height-12;
                b.round(12,y-2,travel,4,2,0xff514e5d);
                b.round(12,y-2,stop-12,4,2,w.active?ACCENT:DIM);
                b.disc(stop,y,over>.3f?8:6,w.active?PAPER:DIM);
                int size=Math.min(font,22);
                if(measure(label,size)>width-14)b.fit(label,8,center,size,width-16,color);
                else b.center(label,width/2,center,size,color);
            } else if(!tab && mark>=0 && width>=measure(label,font)+61 && height>31){
                int group=measure(label,font)+36;
                int x=(width-group)/2;
                b.icon(mark,x,center-14-Math.round(2*over),28,menu?HOT:color);
                b.text(label,x+36,center,font,color);
            }else b.center(label,width/2,center,font,color);
        }finally{Compat.hudPop(ctx);}
        return true;
    }

    /** Fields, checkboxes and image buttons share GUI sprites across game versions. */
    public static boolean surface(DrawContext ctx,Identifier id,int x,int y,int w,int h){
        String path=id.getPath();
        if(!path.startsWith("widget/") || !id.getNamespace().equals("minecraft") || w<4 || h<4
                || !VConfig.get().clientMenues)return false;
        boolean field=path.equals("widget/text_field")||path.equals("widget/text_field_highlighted");
        boolean checkbox=path.startsWith("widget/checkbox");
        boolean button=path.equals("widget/button")||path.equals("widget/button_disabled")||path.equals("widget/button_highlighted");
        if(!field&&!checkbox&&!button)return false;
        boolean active=path.endsWith("_highlighted"),checked=checkbox&&path.contains("_selected");
        int width=w*3,height=h*3,r=Math.min(13,height/3);
        var b=begin(ctx,x,y);
        try{
            b.round(0,0,width,height,r,active?HOT:checked?ACCENT:0xff4a4857);
            b.round(2,2,width-4,height-4,r-2,checked?ACCENT:field?0xff171620:
                    path.endsWith("_disabled")?0xff201f29:active?0xff48343c:0xff272733);
            if(checked)b.icon(22,4,4,Math.min(width,height)-8,INK);
        }finally{Compat.hudPop(ctx);}
        return true;
    }
    public static void background(Screen screen,DrawContext ctx){
        boolean world=MinecraftClient.getInstance().world!=null;
        var b=begin(ctx,0,0);
        try{
            int w=screen.width*3,h=screen.height*3;
            if(!world)b.backdrop(Math.clamp(VConfig.get().titleScene,0,2),w,h,b.now);
            b.rect(0,0,w,h,world?0x9b0a0915:0xb0110d1d);
        }finally{Compat.hudPop(ctx);}
    }
}
