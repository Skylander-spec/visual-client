// Authoring tool, run with JDK 21. No font loading or icon generation in the render loop.
// See docs/visual-studio-art.md for the two pinned font weights and reproduction steps.
import java.awt.*;
import java.awt.geom.*;
import java.awt.image.BufferedImage;
import java.io.*;
import java.nio.file.*;
import java.util.*;
import javax.imageio.ImageIO;

public final class BuildStudioFace {
    private static final BufferedImage image = new BufferedImage(1024, 640, BufferedImage.TYPE_INT_ARGB);
    private static final Graphics2D g = image.createGraphics();
    private static final Color W = Color.WHITE;
    private static void line(int... p) {
        Path2D.Float path = new Path2D.Float();
        path.moveTo(p[0],p[1]);
        for(int i=2;i<p.length;i+=2) path.lineTo(p[i],p[i+1]);
        g.draw(path);
    }
    private static void fill(int rgb,int... p) {
        g.setColor(new Color(rgb));
        var poly=new Polygon();
        for(int i=0;i<p.length;i+=2) poly.addPoint(p[i],p[i+1]);
        g.fill(poly);
    }
    private static void icon(int i) {
        g.setTransform(AffineTransform.getTranslateInstance(i%16*64+8,256+i/16*64+8));
        g.setColor(W);
        g.setStroke(new BasicStroke(3.6f,BasicStroke.CAP_ROUND,BasicStroke.JOIN_ROUND));
        switch(i) {
        case 0 -> { // Split compass V
            fill(0xffffff,0,6,12,6,27,34,22,44);
            fill(0xffffff,22,22,31,6,45,6,28,34);
        }
        case 1 -> {line(24,4,43,14,43,34,24,44,5,34,5,14,24,4);line(6,14,24,24,42,14);line(24,24,24,44);}
        case 2 -> {g.drawOval(5,5,38,38);g.drawOval(16,5,16,38);line(5,24,43,24);}
        case 3 -> {g.drawOval(17,17,14,14);for(int k=0;k<8;k++){line(17,10,19,4,29,4,31,10);g.rotate(Math.PI/4,24,24);}}
        case 4 -> {g.drawOval(8,6,16,16);g.drawArc(2,29,29,20,0,180);g.drawArc(24,6,14,16,-75,155);g.drawArc(21,29,24,20,0,77);}
        case 5 -> {line(3,10,28,10);line(15,4,15,10);g.drawArc(-6,-2,31,33,-75,63);line(9,17,17,27,23,30);line(23,42,32,18,35,18,44,42);line(27,34,40,34);}
        case 6 -> {line(24,4,24,22);g.drawArc(6,6,36,36,125,290);}
        case 7 -> line(17,9,32,24,17,39);
        case 8 -> line(31,9,16,24,31,39);
        case 9 -> {g.drawRoundRect(4,6,40,29,5,5);line(17,42,31,42);line(24,35,24,42);line(11,14,21,14);line(11,20,16,20);}
        case 10 -> {line(8,14,17,5,31,5,41,14,45,27,36,30,35,23,35,43,13,43,13,23,12,30,3,27,8,14);g.drawArc(17,1,14,12,180,180);}
        case 11 -> {line(12,26,32,6,43,5,42,16,22,36);line(7,22,26,41);line(5,43,16,32);line(4,39,9,44);}
        case 12 -> {line(20,5,24,20,39,25,24,30,20,44,15,30,2,25,15,20,20,5);line(36,4,36,15);line(30,10,42,10);}
        case 13 -> {line(11,11,37,37);line(11,37,37,11);}
        case 14 -> {g.drawArc(7,7,34,34,152,290);line(7,4,7,17,20,17);}
        case 15 -> {line(8,9,41,9);line(8,24,41,24);line(8,39,41,39);g.fillRoundRect(14,3,7,12,4,4);g.fillRoundRect(28,18,7,12,4,4);g.fillRoundRect(18,33,7,12,4,4);}
        case 16 -> {line(14,6,14,42,41,24,14,6);}
        case 17 -> {g.drawRoundRect(7,8,34,32,6,6);g.fillRoundRect(13,20,6,9,3,3);g.fillRoundRect(29,20,6,9,3,3);}
        case 18 -> {g.drawArc(6,18,36,22,0,-180);line(6,29,6,10,16,18,32,18,42,10,42,29);line(17,26,17,28);line(31,26,31,28);}
        case 19 -> {for(int v=5;v<46;v+=22)for(int u=5;u<46;u+=22)g.drawRoundRect(u,v,15,15,4,4);}
        case 20 -> {line(7,4,7,44);line(8,7,39,7,33,18,39,29,8,29);}
        case 21 -> {line(6,33,20,16,29,27,35,21,43,33);g.drawRoundRect(3,6,42,36,7,7);g.drawOval(28,11,6,6);}
        case 22 -> {line(5,23,18,36,43,11);}
        case 23 -> {line(18,4,39,4,25,20,41,20,13,44,20,27,7,27,18,4);}
        case 24 -> {line(8,24,40,24);line(24,8,24,40);}
        case 25 -> line(8,24,40,24);
        case 26 -> {g.drawRoundRect(7,5,34,26,5,5);line(14,19,24,13,34,19);line(5,42,43,42);line(18,32,18,41);line(30,32,30,41);}
        case 27 -> {line(24,5,43,15,24,25,5,15,24,5);line(5,24,24,34,43,24);line(5,33,24,43,43,33);}
        case 28 -> {g.drawOval(6,6,30,30);line(32,32,43,43);}
        case 29 -> {line(3,18,12,18,24,7,24,41,12,30,3,30,3,18);g.drawArc(20,13,15,22,-65,130);g.drawArc(19,5,24,38,-62,124);}
        case 30 -> {line(7,22,24,40,41,22);g.drawArc(5,7,19,19,0,222);g.drawArc(24,7,19,19,-42,222);}
        case 31 -> {g.drawOval(16,16,16,16);line(24,3,24,12);line(24,36,24,45);line(3,24,12,24);line(36,24,45,24);}
        }
    }
    public static void main(String[] args) throws Exception {
        Path out=Paths.get(args[2]);
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING,RenderingHints.VALUE_ANTIALIAS_ON);
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING,RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        g.setRenderingHint(RenderingHints.KEY_FRACTIONALMETRICS,RenderingHints.VALUE_FRACTIONALMETRICS_ON);
        g.setFont(Font.createFont(Font.TRUETYPE_FONT,new File(args[0])).deriveFont(26f));
        var codes=new ArrayList<Integer>();
        for(int i=32;i<127;i++)codes.add(i);
        for(int i=1040;i<=1103;i++)codes.add(i);
        "ЁёÄÖÜäöüß°·–—…×∞«»".chars().forEach(codes::add);
        var widths=new ArrayList<Integer>();
        for(int i=0;i<codes.size();i++) {
            var c=(char)codes.get(i).intValue();
            if (!g.getFont().canDisplay(c)) throw new IllegalStateException("Missing glyph "+c);
            var v=g.getFont().createGlyphVector(g.getFontRenderContext(),new char[]{c});
            widths.add(Math.round(v.getGlyphMetrics(0).getAdvance()*100));
            var bounds=v.getPixelBounds(g.getFontRenderContext(),0,0);
            if(bounds.x + bounds.width >31 || bounds.x < -2)throw new IllegalStateException("Glyph too large "+c+" "+bounds);
            g.drawGlyphVector(v,i%32*32+2,i/32*40+30);
        }
        Files.createDirectories(out);
        Files.writeString(out.resolve("visual-face.json"),"{\"codes\":"+codes+",\"widths\":"+widths+"}\n");
        for(int i=0;i<32;i++)icon(i);
        g.setTransform(new AffineTransform());
        g.setColor(W);
        g.fillRoundRect(0,384,64,64,48,48);
        g.fillOval(64,384,64,64);
        g.fillRect(131,387,10,10);
        g.setPaint(new GradientPaint(144,384,W,208,384,new Color(255,255,255,0)));
        g.fillRect(144,384,64,64);
        g.setPaint(new GradientPaint(208,384,new Color(255,255,255,0),208,448,W));
        g.fillRect(208,384,64,64);
        g.setPaint(new RadialGradientPaint(336,448,64,new float[]{0f,.3f,1f},
                      new Color[]{W,new Color(255,255,255,128),new Color(255,255,255,0)}));
        g.fillOval(272,384,128,128);
        g.setColor(W);
        g.setFont(Font.createFont(Font.TRUETYPE_FONT,new File(args[1])).deriveFont(111f));
        g.drawString("VISUAL",405,473);
        // Pixel-forged crystal blade used in the live equipment preview. Pivot at 50,148.
        g.translate(882,394);
        fill(0x101d36,50,0,66,23,66,119,92,111,97,128,65,141,56,141,56,166,63,179,50,193,37,179,44,166,44,141,35,141,3,128,8,111,34,119,34,23);
        fill(0x3e97ff,50,6,62,24,62,121,50,132,38,121,38,24);
        fill(0x53ebff,50,6,50,128,38,121,38,24);
        fill(0xe4fdff,50,6,43,26,43,110,38,117,38,24);
        fill(0xffc15d,10,116,43,126,50,121,57,126,90,116,93,125,62,136,38,136,7,125);
        fill(0xffeba2,10,116,43,126,50,121,57,126,90,116,79,123,50,133,19,123);
        fill(0x6ab8e9,50,125,56,131,50,137,44,131);
        fill(0xffc269,50,168,58,178,50,187,42,178);
        fill(0x9888de,46,142,54,139,54,161,46,164);
        g.setTransform(new AffineTransform());
        // Small blossom, sparkle and petal masks.
        g.setColor(W); g.translate(39,546);
        for(int j=0;j<5;j++){g.fillOval(-9,-32,18,31);g.rotate(Math.PI*2/5);}
        g.translate(79,0);fill(0xffffff,0,-34,6,-6,32,0,6,6,0,34,-6,6,-32,0,-6,-6);
        g.translate(78,0);g.fillOval(-20,-11,42,24);g.dispose();
        ImageIO.write(image,"png",out.resolve("visual-face.png").toFile());
    }
}
