package dev.visual.fabric.ui;

import dev.visual.fabric.StudioSettings;
import dev.visual.fabric.StudioSettings.Module;
import dev.visual.fabric.VConfig;
import java.util.Locale;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;
import static dev.visual.fabric.StudioSettings.PAGES;
import static dev.visual.fabric.ui.StudioCanvas.*;
import static org.lwjgl.glfw.GLFW.*;

/** The non-pausing in-game sheet. Input and drawing share the exact same tile positions.
 * Only the filtered indices and current drag are kept here, never a copy of the game settings. */
final class StudioDock {
    private static final int W=920,H=550,TOP=80,END=478,CARD_W=342,BASE=88,GAP=12,ROW=45;
    private static final int MUTED=0xffa7a6aa, ORANGE=0xffff6c28,LIGHT=0xffff9c66;
    private static final int[] NAV={12,9,15,20,30}, TABS={1,0,0,0,2,3,1,2,0};
    private static final float[] SIZES={1,1.16f,.88f};
    private static final String[] PERCENT={"100%","116%","88%"};
    private static final String[][] LABELS={
        {"Visuals","Visuals","Визуалы"},{"HUD","HUD","Интерфейс"},{"Werkzeuge","Tools","Утилиты"},
        {"Marken","Markers","Метки"},{"Favoriten","Favourites","Избранное"}
    };
    private static final Module[] CARDS=PAGES[0].modules();
    private static final String[] SEARCH=buildIndex();
    private final VisualQuickMenu menu;
    private final int[] visible=new int[CARDS.length], y=new int[CARDS.length], h=new int[CARDS.length];
    private final int[] memory=new int[CARDS.length];
    private static float anchorX=.5f,anchorY=.5f;
    private int liked=-1;
    private long likedAt;
    private int count,tab,oldTab,expanded=-1,pulse=-1,limit,actionsY;
    private float from,at;
    private long scrolled,changed,unfold,flipped,ignoreCharUntil;
    private String query="";
    boolean typing;
    private enum Drag { NONE, PEEK, WINDOW, THUMB, VALUE }
    private Drag dragging=Drag.NONE;
    private float grabX,grabY,k,ox,oy,dx,dy;
    private int sliderPage,slider;

    StudioDock(VisualQuickMenu screen){menu=screen;}
    static String t(String de,String en,String ru){
        String l=MinecraftClient.getInstance().options.language;
        return l.startsWith("de")?de:l.startsWith("ru")?ru:en;
    }
    private static String[] buildIndex(){
        String[] result=new String[CARDS.length];
        for(int i=0;i<result.length;i++){
            Module c=CARDS[i];
            StringBuilder str=new StringBuilder(c.tags()).append(' ').append(String.join(" ",c.name()))
                .append(' ').append(String.join(" ",c.hint()));
            if(c.page()!=0)for(int slot:c.slots()){
                var item=PAGES[c.page()].items()[slot];
                str.append(' ').append(String.join(" ",item.name()));
                for(String[] name:item.labels())str.append(' ').append(String.join(" ",name));
            }
            result[i]=str.toString().toLowerCase(Locale.ROOT);
        }
        return result;
    }
    private boolean favourite(int id){return (VConfig.get().studioStars & (1<<id))!=0;}
    private int current(Module c){
        if(c.page()==0)return (VisualQuickMenu.enabled() >> c.slots()[0])&1;
        return StudioSettings.get(VConfig.get(),PAGES[c.page()].items()[c.slots()[0]]);
    }
    private static float ease(double seconds){return (float)(1-Math.pow(1-Math.clamp(seconds,0.,1.),3));}
    private static float progress(long stamp,double seconds){
        return stamp==0||!StudioMotionView.active()?1:ease((System.nanoTime()-stamp)*1e-9*StudioMotionView.rate()/seconds);
    }
    private float offset(){return from+(at-from)*progress(scrolled,.16);}
    private static int size(){return Math.clamp(VConfig.get().studioSize,0,2);}
    private void frame(){
        k=Math.min(menu.width/1640f,menu.height/920f)*SIZES[size()];
        dx=menu.width-W*k;dy=menu.height-H*k;
        ox=anchorX*dx;oy=anchorY*dy;
    }
    private static int col(int i){return 202+(i%2)*354;}
    private void layout(boolean settled){
        int shift=settled?0:Math.round(offset());
        float factor=settled?1:progress(unfold,.20);
        int a=TOP-shift,b=a;
        for(int i=0;i<count;i++){
            int id=visible[i];
            y[i]=i%2==0?a:b;
            h[i]=BASE+(id==expanded?Math.round(factor*ROW*CARDS[id].slots().length):0);
            if(i%2==0)a+=h[i]+GAP;else b+=h[i]+GAP;
        }
        actionsY=Math.max(a,b)+2;
        if(settled)limit=Math.max(0,Math.max(a,b)-GAP+8-END);
    }
    private void rebuild(){
        expanded=-1;at=from=0;scrolled=0;count=0;
        String[] words=query.toLowerCase(Locale.ROOT).strip().split("\\s+");
        outer: for(int id=0;id<CARDS.length;id++){
            if(query.isBlank()){
                if(tab==4?!favourite(id):CARDS[id].tab()!=tab)continue;
            }else for(String word:words)if(!SEARCH[id].contains(word))continue outer;
            visible[count++]=id;
        }
        layout(true);
    }
    private void category(int next){
        oldTab=tab;tab=next;changed=System.nanoTime();
        typing=false;query="";rebuild();
    }
    void open(int page){
        dragging=Drag.NONE;pulse=-1;liked=-1;
        category(TABS[page]);oldTab=tab;changed=0;
    }
    void follow(int page){
        category(TABS[page]);
        for(int n=0;n<count;n++)if(CARDS[visible[n]].page()==page){
            scroll((n/2)*(BASE+GAP),false);
            if(page==2||page==3||page==6||page==7||page==8)expand(n);
            break;
        }
    }
    private void scroll(float to,boolean animate){
        from=offset();at=Math.clamp(to,0,limit);scrolled=animate?System.nanoTime():0;
    }
    private void expand(int index){
        int id=visible[index];
        expanded=expanded==id?-1:id;
        unfold=System.nanoTime();
        layout(true);
        float to=at;
        if(y[index]-at<TOP)to=y[index]-TOP;
        else if(y[index]+h[index]-at>END)to=y[index]+h[index]-END+4;
        scroll(to,true);
    }
    private void flip(int id){
        Module c=CARDS[id];int slot=c.slots()[0];
        pulse=id;flipped=System.nanoTime();
        if(c.page()==0){menu.toggle(slot);return;}
        int old=current(c);
        if(old!=0)memory[id]=old;
        int n=old==0?(memory[id]>0?memory[id]:c.on()):0;
        StudioSettings.choose(c.page(),slot,n);
        if(c.page()==3&&(slot==2||slot==3)&&n>0)dev.visual.fabric.StudioEffects.sound(n);
    }
    boolean key(int key){
        if(typing){
            if(key==GLFW_KEY_ESCAPE){typing=false;query="";rebuild();}
            else if(key==GLFW_KEY_ENTER||key==GLFW_KEY_KP_ENTER||key==GLFW_KEY_TAB)typing=false;
            else if(key==GLFW_KEY_BACKSPACE&&!query.isEmpty()){
                query=query.substring(0,query.offsetByCodePoints(query.length(),-1));rebuild();
            }
            // GLFW emits text separately. Consume every physical shortcut while the field owns focus.
            return true;
        }
        if(dragging!=Drag.NONE&&key!=GLFW_KEY_ESCAPE&&key!=GLFW_KEY_E)return true;
        if(key==GLFW_KEY_F){typing=true;ignoreCharUntil=System.nanoTime()+50_000_000L;return true;}
        if(key==GLFW_KEY_ESCAPE&&!query.isEmpty()){query="";rebuild();return true;}
        if(key==GLFW_KEY_PAGE_UP||key==GLFW_KEY_PAGE_DOWN){
            scroll(at+(key==GLFW_KEY_PAGE_UP?-295:295),true);return true;
        }
        return false;
    }
    boolean type(String text){
        if(!typing)return false;
        // The F that focused the field also produces a char callback in the same event poll.
        if(System.nanoTime()<ignoreCharUntil){ignoreCharUntil=0;return true;}
        text.codePoints().filter(c->!Character.isISOControl(c)).limit(Math.max(0,28-query.codePointCount(0,query.length())))
            .forEach(c->query+=Character.toString(c));
        rebuild();return true;
    }
    boolean press(double mx,double my,int button){
        release();frame();layout(false);
        float x=(float)(mx-ox)/k,y0=(float)(my-oy)/k;
        boolean right=button==1;
        typing=inside(x,y0,478,15,312,40);
        if(typing){
            if(right||x>=752&&!query.isEmpty()){query="";rebuild();}
            return true;
        }
        if(inside(x,y0,868,13,42,44)){menu.close();return true;}
        if(inside(x,y0,799,13,62,44)){VConfig.get().studioSize=right?0:(size()+1)%3;VConfig.save();return true;}
        if(inside(x,y0,0,0,470,68)){
            if(right)anchorX=anchorY=.5f;
            else{dragging=Drag.WINDOW;grabX=x;grabY=y0;}
            return true;
        }
        for(int i=0;i<5;i++)if(inside(x,y0,13,90+54*i,157,46)){
            category(i);
            if(i<4)menu.select(switch(i){case 0->1;case 1->0;case 2->4;default->5;});
            return true;
        }
        if(inside(x,y0,14,362,154,42)){if(button==0)dragging=Drag.PEEK;return true;}
        if(inside(x,y0,14,412,154,44)){LauncherLook.toggle();return true;}
        if(inside(x,y0,12,482,158,55)||inside(x,y0,202,489,196,55)){menu.switchView();return true;}
        for(int i=0;i<3;i++)if(inside(x,y0,406+166*i,495,157,39)){menu.preset(i);return true;}
        if(y0<TOP||y0>=END)return true;
        if(inside(x,y0,900,TOP,20,END-TOP)&&limit>0){
            float span=END-TOP,thumb=span*span/(span+limit);
            float over=y0-TOP-(span-thumb)*offset()/limit;
            dragging=Drag.THUMB;grabY=over>=0&&over<thumb?over:thumb*.5f;
            return drag(mx,my);
        }
        if(tab==3&&query.isEmpty()){
            if(inside(x,y0,202,actionsY,342,49)){StudioNavigation.action(6);return true;}
            if(inside(x,y0,556,actionsY,342,49)){menu.select(5);menu.switchView();return true;}
        }
        for(int i=0;i<count;i++){
            int left=col(i),id=visible[i];
            if(!inside(x,y0,left,y[i],CARD_W,h[i]))continue;
            float u=x-left,v=y0-y[i];Module c=CARDS[id];
            if(v<BASE&&u>=222&&u<260){
                VConfig.get().studioStars^=1<<id;
                liked=favourite(id)?id:-1;likedAt=System.nanoTime();
                if(tab==4)rebuild();
                VConfig.save();return true;
            }
            menu.select(c.page());
            if(v<BASE){
                if(c.page()==3&&c.slots()[0]<2&&u>=181&&u<222){
                    menu.testEffect(c.slots()[0]==1);
                    return true;
                }
                if(c.page()==0||c.on()>0&&u>=260&&u<311&&!right)flip(id);
                else expand(i);
                return true;
            }
            int j=(int)((v-BASE)/ROW);
            if(j>=c.slots().length)return true;
            int slot=c.slots()[j];
            var item=PAGES[c.page()].items()[slot];
            if(item.labels().length==0&&!right&&button!=2){
                dragging=Drag.VALUE;sliderPage=c.page();slider=slot;grabX=left+139;
                return drag(mx,my);
            }
            menu.adjust(slot,button==2?0:right||u<191?-1:1);
            return true;
        }
        return true;
    }
    boolean drag(double mx,double my){
        frame();
        switch(dragging){
            case WINDOW->{
                anchorX=Math.clamp((float)(mx-k*grabX)/Math.max(1,dx),0,1);
                anchorY=Math.clamp((float)(my-k*grabY)/Math.max(1,dy),0,1);
            }
            case THUMB->{float span=END-TOP;scroll(((float)(my-oy)/k-TOP-grabY)*(span+limit)/span,false);}
            case VALUE->StudioSettings.range(sliderPage,slider,((float)(mx-ox)/k-grabX)/180);
            default->{}
        }
        return true;
    }
    boolean release(){
        if(dragging==Drag.VALUE){
            VConfig.save();
            if(sliderPage==3&&slider==4)dev.visual.fabric.StudioEffects.sound(Math.max(VConfig.get().studioHitSound,VConfig.get().studioKillSound));
        }
        dragging=Drag.NONE;return true;
    }
    boolean wheel(double amount){
        if(dragging==Drag.NONE&&Double.isFinite(amount)&&amount!=0)scroll(at-(float)Math.clamp(73*amount,-288.,288.),true);
        return true;
    }
    // The light follows the outside of the frame. Only the opening and the brief
    // favourite confirmation animate here. Neither changes the hit areas.
    private static void trace(StudioCanvas b,double t){
        VConfig c=VConfig.get();
        if(t<=0||c.motionMenu<2||c.motionGlow==0)return;
        boolean epic=c.motionMenu==3;
        double travel=t/(epic?.94:.70);
        if(travel>=1)return;
        double arc=23*Math.PI*.5, length=W-40+H-40+2*arc, head=travel*length;
        double strength=Math.min(1,Math.min(travel*11,(1-travel)*8))*c.motionGlow*.01;
        int n=epic?32:19;
        for(int i=n;i>=0;i--){
            double d=head-i*6;
            if(d<0)continue;
            double x,y,angle;
            if(d<440){x=460+d;y=-3;angle=0;}
            else if(d<440+arc){angle=(d-440)/23;x=900+23*Math.sin(angle);y=20-23*Math.cos(angle);}
            else if(d<950+arc){x=923;y=20+d-440-arc;angle=Math.PI*.5;}
            else if(d<950+2*arc){angle=Math.PI*.5+(d-950-arc)/23;x=900+23*Math.sin(angle);y=530-23*Math.cos(angle);}
            else{x=460+length-d;y=553;angle=Math.PI;}
            double a=strength*Math.pow(1-i/(n+1.),1.6);
            int tint=epic?StudioMotionView.light(240*a):((int)(255*a)<<24)|(ORANGE&0xffffff);
            for(int side=0;side<2;side++){
                int px=(int)Math.round(side==0?x:W-x),py=(int)Math.round(y);
                b.light(px,py,epic?22:14,(tint&0xffffff)|((int)(75*a)<<24));
                b.spin(px,py,(float)(side==0?angle:-angle),-4,-1,8,2,134,390,2,2,tint);
                if(i==0){
                    b.light(px,py,37,tint);
                    b.disc(px,py,3,((int)(255*strength)<<24)|0xffffff);
                    if(epic)for(int j=0;j<2;j++)
                        b.spin(px,py,(float)(5*t+j*Math.PI*.5),-1,-10,2,20,134,390,2,2,tint);
                }
            }
        }
    }
    private void heart(StudioCanvas b,int id,int x,int y,int color){
        int grow=0;
        if(liked==id&&StudioMotionView.active()){
            double t=(System.nanoTime()-likedAt)*1e-9*StudioMotionView.rate()/.38;
            if(t<1){
                grow=(int)Math.round(4*Math.sin(t*Math.PI));
                for(int j=0;j<6;j++){
                    double a=Math.PI*j/3+t*.52,r=10+13*ease(t);
                    b.disc(x+(int)Math.round(Math.cos(a)*r),y+(int)Math.round(Math.sin(a)*r),
                        t<.58?2:1,((int)(245*(1-t))<<24)|(LIGHT&0xffffff));
                }
            }
        }
        b.icon(30,x-9-grow,y-9-grow,19+grow*2,color);
    }
    private void drawHeader(StudioCanvas b){
        float u=progress(changed,.26);
        for(int i=1;i<=5;i++){
            int r=Math.round(i*3.5f);
            b.round(-r,4-r,W+2*r,H+2*r,20+r,0x0b040408);
        }
        b.round(-1,-1,W+2,H+2,21,0x38ffffff);
        b.round(0,0,W,H,20,0xfc141315);
        b.round(0,0,181,H,20,0xff18171a);
        b.rect(151,0,30,H,0xff18171a);
        b.rect(181,0,1,H,0x12ffffff);
        b.rect(182,68,W-182,1,0x12ffffff);
        b.light(42,35,44,0x30ff6a3b);
        b.icon(0,21,17,38,ORANGE);b.text("Visual",67,36,25,PAPER);
        int anchor=Math.round(90+54*(oldTab+(tab-oldTab)*u));
        b.light(95,anchor+22,74,0x23ff6a35);
        b.round(13,anchor,157,46,13,ORANGE);
        b.round(14,anchor+1,155,21,11,0x0effffff);
        for(int i=0;i<5;i++){
            int top=90+54*i;
            boolean over=b.hit(13,top,157,46);
            if(over&&i!=tab)b.round(13,top,157,46,13,0x0fffffff);
            int color=i==tab||over?PAPER:0xffcbcbcf;
            b.icon(NAV[i],25,top+12,22,color);
            b.fit(StudioSettings.text(LABELS[i]),55,top+23,18,108,color);
        }
        boolean peek=b.hit(14,362,154,42);
        if(peek)b.round(14,362,154,42,11,0x16ffffff);
        b.icon(21,22,373,20,peek?LIGHT:MUTED);
        b.fit(t("Blick halten","Hold to peek","Мир (зажми)"),51,383,16,110,peek?PAPER:MUTED);
        b.round(14,412,154,44,11,b.hit(14,412,154,44)?0x19ffffff:0x09ffffff);
        b.disc(32,434,5,LauncherLook.enabled()?ORANGE:MUTED);
        b.fit(t("Spiel-Design","Game theme","Стиль игры"),45,434,15,95,PAPER);
        b.center("L",151,434,15,MUTED);b.rect(19,470,142,1,0x16ffffff);
        b.icon(27,24,494,28,b.hit(12,482,158,55)?LIGHT:PAPER);
        b.text(t("Studio","Studio","Студия"),61,508,19,PAPER);
        b.round(133,496,24,24,6,0x12ffffff);b.center("V",145,508,14,MUTED);
        String title=query.isEmpty()?StudioSettings.text(LABELS[tab]):t("Treffer","Results","Результаты");
        b.text(title,205+Math.round((1-u)*8),35,22,PAPER);
        int n=205+measure(title,22)+16;
        b.round(n,23,37,24,8,0x0fffffff);
        b.center(Integer.toString(count),n+19,35,15,MUTED);
        b.round(478,15,312,40,11,typing?ORANGE:0x16ffffff);
        b.round(479,16,310,38,10,0xff201f21);
        b.icon(28,490,25,20,typing?LIGHT:MUTED);
        if(query.isEmpty()&&!typing){
            b.text(t("Suchen","Search","Поиск"),522,35,17,MUTED);
            b.center("F",769,35,15,MUTED);
        }else{
            int font=fitSize(query,17,221);
            b.text(query,522,35,font,PAPER);
            if(typing&&(int)(b.now*2)%2==0)b.rect(525+measure(query,font),26,2,18,LIGHT);
            if(!query.isEmpty())b.icon(13,759,26,18,MUTED);
        }
        b.round(799,15,62,40,11,b.hit(799,13,62,44)?0x24ffffff:0x0dffffff);
        b.center(PERCENT[size()],830,35,16,MUTED);
        b.icon(13,877,23,24,b.hit(868,13,42,44)?LIGHT:MUTED);
    }
    private static int fitSize(String text,int size,int max){
        return Math.max(1,Math.min(size,size*max/Math.max(1,measure(text,size))));
    }
    private void drawFooter(StudioCanvas b){
        int page=menu.currentPage();
        b.rect(182,485,W-182,1,0x14ffffff);
        b.icon(15,204,504,22,b.hit(202,489,196,55)?LIGHT:MUTED);
        b.fit(StudioSettings.text(PAGES[page].title()),237,515,17,152,PAPER);
        for(int i=0;i<3;i++){
            int x=406+166*i;
            boolean on=page==0?VisualQuickMenu.enabled()==VisualQuickMenu.MASKS[i]:StudioSettings.matches(page,i);
            String label=page==0?VisualQuickMenu.label(VisualQuickMenu.PRESETS[i]):StudioSettings.text(PAGES[page].presets()[i].name());
            b.round(x,495,157,39,10,on?0x30ff6b38:b.hit(x,495,157,39)?0x20ffffff:0x0cffffff);
            b.center(Integer.toString(i+7),x+19,515,14,on?LIGHT:MUTED);
            b.center(label,x+90,515,fitSize(label,16,116),on?LIGHT:PAPER);
        }
    }
    private void drawCard(StudioCanvas b,int i,int shift){
        int id=visible[i],x=col(i),top=y[i];
        Module c=CARDS[id];boolean open=expanded==id;
        boolean over=b.my>=TOP&&b.my<END&&b.hit(x,top,CARD_W,h[i]);
        boolean on=c.on()>0&&current(c)!=0;
        if(open)b.round(x-1,top-1,CARD_W+2,h[i]+2,14,0x55ff7733);
        b.round(x,top,CARD_W,h[i],13,over?0xff272528:open?0xff232224:0xff1f1e20);
        boolean preview=c.page()==3&&c.slots()[0]<2;
        if(preview){
            boolean hot=over&&b.hit(x+181,top,41,BASE);
            b.round(x+184,top+13,37,29,9,hot?0x54ff783d:0x13ffffff);
            b.icon(16,x+188,top+20,15,hot?PAPER:LIGHT);
            b.center(c.slots()[0]==0?"H":"K",x+211,top+28,13,hot?PAPER:MUTED);
        }
        b.fit(StudioSettings.text(c.name()),x+16+shift,top+28,19,preview?158:203,PAPER);
        b.fit(StudioSettings.text(c.hint()),x+16+shift,top+60,16,307,MUTED);
        heart(b,id,x+240,top+27,favourite(id)?LIGHT:over&&b.hit(x+222,top,38,BASE)?PAPER:0xff646267);
        if(c.on()>0){
            float flip=pulse==id?progress(flipped,.18):1;
            if(on)b.light(x+284,top+28,25,0x24ff6a3b);
            b.round(x+263,top+17,42,22,11,on?ORANGE:0xff464347);
            b.disc(x+274+Math.round(20*(on?flip:1-flip)),top+28,9,on?PAPER:0xffc2c2c7);
        }
        if(c.page()==0)return;
        for(int j=-5;j<=5;j++)b.rect(x+320+j,top+27+(open?-1:1)*Math.round(2-Math.abs(j)*.85f),2,2,over?PAPER:MUTED);
        if(!open)return;
        for(int j=0;j<c.slots().length;j++){
            int cy=top+BASE+j*ROW+ROW/2;
            if(cy+16>top+h[i])break;
            if(cy+ROW/2<TOP||cy-ROW/2>=END)continue;
            var option=PAGES[c.page()].items()[c.slots()[j]];
            int n=StudioSettings.get(VConfig.get(),option);
            String label=option.format(n);
            b.rect(x+15,cy-ROW/2,CARD_W-30,1,0x10ffffff);
            b.fit(StudioSettings.text(option.name()),x+16,cy,16,115,b.hit(x,cy-ROW/2,CARD_W,ROW)?PAPER:0xffd2d2d5);
            if(option.labels().length==0){
                int length=Math.round(180f*(n-option.min())/(option.max()-option.min()));
                b.right(label,x+319,cy-9,15,LIGHT);
                b.round(x+139,cy+6,180,4,2,0xff464549);
                b.round(x+139,cy+6,length,4,2,ORANGE);
                b.disc(x+139+length,cy+8,7,PAPER);
            }else{
                b.icon(8,x+149,cy-9,18,MUTED);b.icon(7,x+307,cy-9,18,MUTED);
                b.center(label,x+237,cy,fitSize(label,16,126),n==0?MUTED:LIGHT);
            }
        }
    }
    private void drawCards(StudioCanvas b){
        if(count==0){
            b.icon(query.isEmpty()?30:28,523,213,54,LIGHT);
            String label=query.isEmpty()?t("Herz anklicken, um etwas zu merken","Tap a heart to save a favourite","Нажми на сердечко, чтобы добавить в избранное")
                :t("Keine Treffer","No matches","Ничего не найдено");
            b.center(label,550,303,fitSize(label,20,640),PAPER);
        }
        int shift=Math.round(6*(1-progress(changed,.26)));
        for(int i=0;i<count;i++)if(y[i]<END&&y[i]+h[i]>TOP)drawCard(b,i,shift);
        if(tab==3&&query.isEmpty()){
            for(int i=0;i<2;i++){
                int x=202+354*i;
                String label=i==0?t("Hier markieren","Mark here","Отметить здесь"):t("Karte öffnen","Open map","Открыть карту");
                b.round(x,actionsY,CARD_W,49,11,b.hit(x,actionsY,CARD_W,49)?0x32ff773d:0x0effffff);
                b.icon(i==0?24:20,x+18,actionsY+13,23,LIGHT);
                b.center(label,x+171,actionsY+24,17,PAPER);
            }
            b.right(Integer.toString(StudioNavigation.size()),878,actionsY+24,16,MUTED);
        }
        if(limit>0){
            float span=END-TOP,thumb=span*span/(span+limit);
            b.round(908,TOP,3,END-TOP,1,0x0fffffff);
            b.round(908,TOP+Math.round((span-thumb)*Math.clamp(offset(),0,limit)/limit),3,Math.round(thumb),1,ORANGE);
        }
    }
    void draw(DrawContext ctx,int mx,int my,double t){
        if(dragging==Drag.PEEK)return;
        frame();layout(false);
        float y0=oy+k*13*(StudioMotionView.active()?1-ease(t/.25):0);
        ctx.fill(0,0,menu.width,menu.height,0x27030408);
        StudioCanvas b=new StudioCanvas(ctx,(mx-ox)/k,(my-oy)/k,t);
        menu.skalieren(ctx,ox,y0,k);
        try{drawHeader(b);drawFooter(b);trace(b,t);}finally{menu.zurueckskalieren(ctx);}
        // Apply the scissor in screen space, before the matrix. Older versions ignore
        // the current transform when establishing a scissor, later versions use it.
        ctx.enableScissor((int)ox,Math.round(y0+TOP*k),(int)Math.ceil(ox+W*k),Math.round(y0+END*k));
        menu.skalieren(ctx,ox,y0,k);
        try{drawCards(b);}finally{menu.zurueckskalieren(ctx);ctx.disableScissor();}
    }
}
