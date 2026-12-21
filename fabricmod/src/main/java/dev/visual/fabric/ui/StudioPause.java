package dev.visual.fabric.ui;

import dev.visual.fabric.Compat;
import dev.visual.fabric.VConfig;
import net.fabricmc.fabric.api.client.screen.v1.Screens;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.GameMenuScreen;
import net.minecraft.client.gui.widget.ButtonWidget;
import net.minecraft.client.gui.widget.ClickableWidget;
import java.lang.ref.WeakReference;
import java.util.ArrayList;
import static dev.visual.fabric.ui.StudioCanvas.*;

/** Lay out the game's real buttons, including server links and any extra controls. */
public final class StudioPause {
    private StudioPause(){}
    private static WeakReference<ButtonWidget> quick=new WeakReference<>(null);
    private static long opened;
    public static void register(ButtonWidget button) {
        quick=new WeakReference<>(button);
        opened=System.nanoTime();
    }
    static boolean isQuick(ClickableWidget w){return w==quick.get();}
    public static boolean draw(GameMenuScreen screen,DrawContext ctx,int mx,int my,float delta){
        if(!VConfig.get().clientMenues || !screen.shouldShowMenu())return false;
        var buttons=Screens.getButtons(screen);
        var menu=quick.get();
        if(menu==null || !buttons.contains(menu))return false;
        var cells=new ArrayList<ClickableWidget>();
        var icons=new ArrayList<ClickableWidget>();
        ClickableWidget resume=null,exit=null;
        for(var widget:buttons){
            if(!widget.visible || widget==menu || widget instanceof net.minecraft.client.gui.widget.AbstractTextWidget)continue;
            String key=StudioWidgets.key(widget);
            if(key.equals("menu.returnToGame"))resume=widget;
            else if(key.equals("menu.returnToMenu")||key.equals("menu.disconnect"))exit=widget;
            else if(widget.getWidth()<=24||widget.getMessage().getString().isBlank())icons.add(widget);
            else cells.add(widget);
        }
        if(resume==null)return false;
        cells.add(0,menu);
        int cols=2, gap=4, rows=1+(cells.size()+cols-1)/cols+(icons.isEmpty()?0:1)+(exit!=null?1:0);
        int bw=Math.min(272,screen.width-36);
        int bh=Math.min(26,(screen.height-58)/rows-gap);
        if(bw<158||bh<14||icons.size()*(bh+gap)>bw+gap)return false;
        int ph=rows*(bh+gap)+40;
        int x=(screen.width-bw)/2, y=(screen.height-ph)/2;
        var mc=MinecraftClient.getInstance();
        double t=(System.nanoTime()-opened)*1e-9;
        var b=new StudioCanvas(ctx,mx,my,t);
        b.rect(0,0,screen.width,screen.height,0x77090614);
        Compat.hudPush(ctx);
        Compat.hudScale(ctx,1f/3);
        try{
            b.panel((x-10)*3,y*3,(bw+20)*3,ph*3,24,0xf6171520);
            b.icon(0,3*x,(y+8)*3,46,ACCENT);
            b.text(VText.t("studio.pause"),3*x+56,3*y+47,30,PAPER);
            String mode=VText.t(mc.isInSingleplayer()?"studio.offline":"studio.online");
            if(measure(mode,20)<bw*3-200)b.right(mode,(x+bw)*3-4,y*3+47,20,DIM);
            b.rect(3*x,3*y+88,3*bw,1,LINE);
        }finally{Compat.hudPop(ctx);}
        int top=y+34;
        resume.setDimensionsAndPosition(bw,bh,x,top);
        top+=bh+gap;
        int half=(bw-gap)/2;
        for(int i=0;i<cells.size();i++){
            int col=i%cols;
            boolean full=i==cells.size()-1&&col==0;
            cells.get(i).setDimensionsAndPosition(full?bw:half,bh,x+col*(half+gap),top+(i/cols)*(bh+gap));
        }
        top+=(cells.size()+cols-1)/cols*(bh+gap);
        if(!icons.isEmpty()){
            int cx=x+(bw+gap-icons.size()*(bh+gap))/2;
            for(var widget:icons){widget.setDimensionsAndPosition(bh,bh,cx,top);cx+=bh+gap;}
            top+=bh+gap;
        }
        if(exit!=null)exit.setDimensionsAndPosition(bw,bh,x,top);
        for(var widget:buttons)if(widget.visible && !(widget instanceof net.minecraft.client.gui.widget.AbstractTextWidget))widget.render(ctx,mx,my,delta);
        return true;
    }
}
