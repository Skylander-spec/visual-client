package dev.visual.fabric.ui;

/** Keeps Near clear of the HUD without changing any saved widget positions.
 * All coordinates are GUI pixels. The render thread reuses the same small buffers. */
final class NearLayout {
    private static final int GAP=4, MARGIN=5, CAPACITY=32;
    private final int[] left=new int[CAPACITY], top=new int[CAPACITY],
            right=new int[CAPACITY], bottom=new int[CAPACITY];
    private int count;
    int x,y;

    void clear(){count=0;}
    void reserve(int px,int py,int width,int height){
        if(count==CAPACITY||width<=0||height<=0)return;
        left[count]=px-GAP;
        top[count]=py-GAP;
        right[count]=px+width+GAP;
        bottom[count]=py+height+GAP;
        count++;
    }

    private int overlap(int px,int py,int w,int h){
        int area=0;
        for(int i=0;i<count;i++){
            int dx=Math.min(px+w,right[i])-Math.max(px,left[i]);
            if(dx<=0)continue;
            int dy=Math.min(py+h,bottom[i])-Math.max(py,top[i]);
            if(dy>0)area+=dx*dy;
        }
        return area;
    }

    void place(int sw,int sh,int w,int h,int corner){
        int maxX=Math.max(MARGIN,sw-w-MARGIN), maxY=Math.max(MARGIN,sh-h-MARGIN);
        boolean west=corner%2==0,north=corner<2;
        int homeX=west?MARGIN:maxX,homeY=north?MARGIN:maxY;
        x=homeX;y=homeY;
        int best=overlap(x,y,w,h),travel=0;
        if(best==0)return;
        // Test the nearest free edges before trying the opposite side.
        // Never tuck the panel under the crosshair to escape a large scoreboard.
        for(int i=-1;i<=count;i++){
            int px=i==-1?homeX:i==count?(west?maxX:MARGIN):west?right[i]:left[i]-w;
            if(px<MARGIN||px>maxX||(px<sw/2+12&&px+w>sw/2-12))continue;
            for(int j=-1;j<count;j++){
                int py=j==-1?homeY:north?bottom[j]:top[j]-h;
                if(py<MARGIN||py>maxY)continue;
                int distance=2*Math.abs(px-homeX)+Math.abs(py-homeY);
                if(best==0&&distance>=travel)continue;
                int cost=overlap(px,py,w,h);
                if(cost<best||cost==best&&distance<travel){
                    best=cost;travel=distance;x=px;y=py;
                }
            }
        }
    }
}
