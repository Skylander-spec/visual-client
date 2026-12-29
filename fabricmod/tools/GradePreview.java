import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.File;
import javax.imageio.ImageIO;

/** Generate the small preview LUT strip used by all three menus, once at build time.
 * Run with java fabricmod/tools/GradePreview.java from the project root.
 * The two runtime shaders work on the live scene instead of sampling this strip. */
public final class GradePreview {
    private static final int W=344, H=230;
    private static final double[][] PALETTES={
        {0,0,0,0,0,0,1.0},
        {-.027,.008,.061, .079,.051,-.009,1.26},
        {.002,-.018,.061, .161,.061,-.073,1.22},
        {-.052,.041,.113, -.026,.058,.079,1.10},
        {.048,-.039,.113, .121,.021,.045,1.17}
    };

    static double smooth(double a, double b, double x) {
        double f=Math.clamp((x-a)/(b-a),0,1);
        return f*f*(3-2*f);
    }

    static int sample(int rgb, int mode, int x, int y) {
        double[] p=PALETTES[mode];
        double l=(.2126*(rgb>>16&255)+.7152*(rgb>>8&255)+.0722*(rgb&255))/255.;
        double arc=4*l*(1-l),lit=smooth(.20,.86,l);
        double dx=(x+.5)/W*2-1,dy=(y+.5)/H*2-1;
        double vignette=1-.13*smooth(.4,1.95,dx*dx+dy*dy);
        int pixel=0;
        for(int i=0;i<3;i++){
            double channel=(rgb>>(16-8*i)&255)/255.;
            double value=l+(channel-l)*p[6]+arc*(p[i]+(p[i+3]-p[i])*lit+.22*(l-.4));
            pixel=pixel<<8|(int)Math.round(255*Math.clamp(value*vignette,0,1));
        }
        return pixel;
    }

    public static void main(String[] args) throws Exception {
        var src=ImageIO.read(new File("launcher/src/renderer/src/assets/visual-summit.png"));
        var image=new BufferedImage(5*W,H,BufferedImage.TYPE_INT_RGB);
        var g=image.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            int crop=src.getHeight()*W/H,x=(src.getWidth()-crop)/2;
            g.drawImage(src,0,0,W,H,x,0,x+crop,src.getHeight(),null);
        } finally { g.dispose(); }
        for(int m=1;m<=4;m++)for(int y=0;y<H;y++)for(int x=0;x<W;x++)
            image.setRGB(m*W+x,y,sample(image.getRGB(x,y),m,x,y));
        File file=new File("launcher/src/shared/art/visual-grades.png");
        if(args.length!=0&&args[0].equals("--check")){
            var expected=ImageIO.read(file);
            for(int y=0;y<H;y++)for(int x=0;x<W*5;x++)if(image.getRGB(x,y)!=expected.getRGB(x,y))
                throw new AssertionError("Outdated preview strip "+x+"/"+y);
        } else if(!ImageIO.write(image,"png",file)) throw new IllegalStateException("PNG codec");
        System.out.println("Five world previews OK");
    }
}
