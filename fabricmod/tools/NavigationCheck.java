import static dev.visual.fabric.NavigationData.*;

/** Stand-alone Java 21 tests. No game, API key or connection to a public server required. */
public class NavigationCheck {
    private static int checked;
    private static void test(boolean ok){
        if(!ok)throw new AssertionError("Navigation case "+(checked+1));
        checked++;
    }
    private static boolean near(double value,double expected){return Math.abs(value-expected)<1e-8;}
    public static void main(String[] args){
        Area a=Area.from(25,-3,-5,-22);
        test(a.valid()&&a.equals(new Area(-5,-22,25,-3)));
        test(a.contains(-5,-22)&&a.contains(25.99,-2.01));
        test(!a.contains(26,-3)&&!a.contains(-5,-2)&&!a.contains(-5.001,-21));
        test(near(a.edge(10,-12),10)&&near(a.edge(25.5,-8),.5));
        test(near(a.edge(29,2),5)&&near(a.edge(-8,-22),3));
        test(near(Area.from(3,3,3,3).edge(3.5,3.5),.5));
        test(Area.from(30000001,0,0,0)==null&&Area.from(0,0,0,Integer.MIN_VALUE)==null);
        test(!new Area(1,2,-1,2).valid());
        test(new Pin(-30000000,320,234,6,0).valid()&&!new Pin(1,Integer.MIN_VALUE,2,6,4).valid());
        test(!new Pin(1,1,1,7,0).valid()&&!new Pin(1,1,1,1,5).valid());
        for(String host:new String[]{"ReallyWorld.RU","mc.reallyworld.me.:25565","playrw.ru:25565","reallyworld.online","a.b.reallyworld.org"})
            test(reallyWorld(host));
        for(String host:new String[]{null,"localhost","fake-reallyworld.ru","playrw.ru.org","mc..reallyworld.ru","reallyworld.ru@foo","a@reallyworld.ru","https://reallyworld.me","real lyworld.org","reallyworld.ru/file"})
            test(!reallyWorld(host));
        for(String c:new String[]{"rg info","/RG i","region info home_123","rg info дом"})test(query(c));
        for(String c:new String[]{null,"","msg rg info","/rg flag","rg info a b","rg info; spawn","rg info "+"a".repeat(90)})test(!query(c));
        test(awaiting(true,false,1000,999)&&!awaiting(false,false,1000,999)&&!awaiting(true,true,1000,999));
        test(!awaiting(true,false,1000,1000)&&!awaiting(true,false,1000,1001)&&!awaiting(true,false,0,-1));
        String en="Bounds: (-5, -64, -22) -> (25, 319, -3)";
        test(a.equals(reported(en)));
        test(a.equals(reported("§aГраницы региона: (25, 6, -3) → (-5, 5, -22)")));
        test(a.equals(reported("Title\n- Grenzen: [-5, 0, -3] bis [25, 1, -22]\nFlags")));
        for(String s:new String[]{null,"","<player> "+en,"Random coords (1,2,3) (4,5,6)",en+"\n"+en,en+" x",en.replace("25","30000001"),en+" ".repeat(2048)})
            test(reported(s)==null);
        test(near(heading(180),0)&&near(heading(0),180)&&near(heading(-450),90));
        test(near(forward(0,1,0),1)&&near(right(-1,0,0),1));
        test(near(forward(5,0,-90),5)&&near(right(0,4,-90),4));
        System.out.println("Navigation: "+checked+" checks passed");
    }
}
