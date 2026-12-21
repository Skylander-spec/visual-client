package dev.visual.fabric;

import java.util.Locale;
import java.util.regex.Pattern;

/** Numeric values only. Never persist messages, player names or remote addresses. */
public final class NavigationData {
    private NavigationData(){}
    public record Pin(int x,int y,int z,int kind,int color){
        public boolean valid(){
            return coord(x,z)&&Math.abs((long)y)<=30_000_000&&kind>=0&&kind<=6&&color>=0&&color<5;
        }
    }
    private static boolean coord(int x,int z){
        return Math.abs((long)x)<=30_000_000 && Math.abs((long)z)<=30_000_000;
    }
    /** Inclusive block bounds, measured from the outside faces, with no change to protection. */
    public record Area(int minX,int minZ,int maxX,int maxZ){
        public static Area from(int ax,int az,int bx,int bz) {
            if(!coord(ax,az)||!coord(bx,bz))return null;
            return new Area(Math.min(ax,bx),Math.min(az,bz),Math.max(ax,bx),Math.max(az,bz));
        }
        public boolean valid(){return minX<=maxX && minZ<=maxZ && coord(minX,minZ)&&coord(maxX,maxZ);}
        public boolean contains(double x,double z){return x>=minX&&x<maxX+1&&z>=minZ&&z<maxZ+1;}
        public double edge(double x,double z){
            if(contains(x,z))return Math.min(Math.min(x-minX,maxX+1-x),Math.min(z-minZ,maxZ+1-z));
            return Math.hypot(x-Math.clamp(x,(double)minX,maxX+1d),z-Math.clamp(z,(double)minZ,maxZ+1d));
        }
    }
    public static boolean reallyWorld(String address){
        if(address==null||address.length()>260)return false;
        String host=address.trim().toLowerCase(Locale.ROOT).replaceFirst(":[0-9]{1,5}$","").replaceFirst("\\.$","");
        if(host.length()>253||host.isEmpty())return false;
        for(String label:host.split("\\.",-1)) {
            if(label.isEmpty()||label.length()>63||label.startsWith("-")||label.endsWith("-")||!label.matches("[a-z0-9-]+"))return false;
        }
        for(String base:new String[]{"reallyworld.ru","reallyworld.me","reallyworld.org","reallyworld.online","playrw.ru"})
            if(host.equals(base)||host.endsWith("."+base))return true;
        return false;
    }
    public static boolean query(String command){
        return command!=null && command.length()<=100 && command.trim().matches("(?i)^/?(?:region|rg)\\s+(?:info|i)(?:\\s+[\\p{L}\\p{N}_-]{1,64})?$");
    }
    private static final String TRIPLE="[\\[(]\\s*(-?\\d{1,8})\\s*[,]\\s*-?\\d{1,8}\\s*[,]\\s*(-?\\d{1,8})\\s*[\\])]";
    private static final Pattern BOUNDS=Pattern.compile("(?imu)^\\h*(?:[-*•»]\\h*)?(?:bounds|границы(?: региона)?|координаты(?: региона)?|grenzen|bereich)\\h*[:=]\\h*"
            +TRIPLE+"\\h*(?:->|→|—|–|-|to|до|bis)\\h*"+TRIPLE+"\\h*$");
    public static Area reported(String systemLine) {
        if(systemLine==null||systemLine.length()>2048)return null;
        var found=BOUNDS.matcher(systemLine.replaceAll("§.",""));
        if(!found.find())return null;
        Area area=Area.from(Integer.parseInt(found.group(1)),Integer.parseInt(found.group(2)),
                Integer.parseInt(found.group(3)),Integer.parseInt(found.group(4)));
        return found.find()?null:area;
    }
    public static boolean awaiting(boolean really,boolean overlay,long waitUntil,long now){
        return really&&!overlay&&waitUntil!=0&&waitUntil-now>0;
    }
    public static double heading(double yaw){return ((yaw+180)%360+360)%360;}
    /** Minecraft faces south at yaw 0. Return right and forward offsets in local space. */
    public static double right(double dx,double dz,double yaw){
        double r=Math.toRadians(yaw);
        return -dx*Math.cos(r)-dz*Math.sin(r);
    }
    public static double forward(double dx,double dz,double yaw){
        double r=Math.toRadians(yaw);
        return -dx*Math.sin(r)+dz*Math.cos(r);
    }
}
