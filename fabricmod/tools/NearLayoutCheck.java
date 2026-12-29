package dev.visual.fabric.ui;

/** Run with NearLayout.java using only a JDK. Does not launch Minecraft. */
public final class NearLayoutCheck {
    private static void check(boolean ok,String message){
        if(!ok)throw new AssertionError(message);
    }
    public static void main(String[] args){
        NearLayout layout=new NearLayout();
        layout.reserve(480,0,160,17);
        layout.place(640,360,124,100,1);
        check(layout.x==511&&layout.y==21,"leave the demo clock visible");

        layout.reserve(572,24,62,14);
        layout.reserve(514,78,120,14);
        layout.reserve(490,120,150,108);
        layout.place(640,360,124,100,1);
        check(layout.y>=232||layout.x+124<=486,"avoid coordinates, counters and sidebar");
        layout.clear();
        layout.reserve(6,230,92,92);
        layout.reserve(6,340,80,15);
        layout.place(640,360,124,100,2);
        check(layout.y+100<=226||layout.x>=102,"avoid bottom radar and watermark");

        int samples=0;
        for(int sw:new int[]{320,427,640,854,1280})
        for(int sh:new int[]{180,240,360,480,720})
        for(int corner=0;corner<4;corner++)
        for(int mode=1;mode<=3;mode++)
        for(int n=1;n<=5;n++){
            float scale=Math.min(.46f,Math.min(sw/840f,sh/570f));
            int w=(int)Math.ceil(((mode&1)==0?180:268)*scale);
            int h=(int)Math.ceil((44+((mode&1)==0?0:32*n)+((mode&2)==0?0:141))*scale);
            layout.clear();
            layout.place(sw,sh,w,h,corner);
            int x=layout.x,y=layout.y;
            check(x==((corner&1)==0?5:sw-5-w)&&y==(corner<2?5:sh-5-h),"requested corner");
            layout.reserve(x,y,w,h);
            layout.place(sw,sh,w,h,corner);
            check(layout.x>=5&&layout.y>=5&&layout.x+w<=sw-5&&layout.y+h<=sh-5,"screen bounds");
            check(layout.x+w<=x||layout.x>=x+w||layout.y+h<=y||layout.y>=y+h,"obstruction");
            samples++;
        }
        System.out.println("Near layout OK: "+samples+" screen, corner, mode and count combinations");
    }
}
