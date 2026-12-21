package dev.visual.fabric.ui;

import dev.visual.fabric.Begleiter;

/** 1.21.11: builds and animates every pet without a window or OpenGL context. */
public final class PetModelCheck {
    public static void main(String[] args) {
        if (Begleiter.custom(0) || Begleiter.custom(-1) || Begleiter.custom(Begleiter.NAMEN.length))
            throw new AssertionError("Invalid pet ID accepted");
        for (int kind = 1; kind < Begleiter.NAMEN.length; kind++) {
            if (!Begleiter.custom(kind)) throw new AssertionError("Vanilla pet remains: " + kind);
            FantasyModel model = new FantasyModel(kind);
            boolean sawOpen = false, sawClosed = false;
            for (int mode = 0; mode < 3; mode++) for (int tick = 0; tick < 200; tick++) {
                model.pose.age = tick;
                model.pose.step = tick * .7f;
                model.pose.seated = mode == 0;
                model.pose.flying = mode == 2;
                model.pose.movement = mode == 1 ? .5f : 0;
                model.setAngles(model.pose);
                model.getRootPart().traverse().forEach(part -> {
                    if (!Float.isFinite(part.pitch) || !Float.isFinite(part.yaw) || !Float.isFinite(part.roll))
                        throw new AssertionError("Non-finite animation");
                });
                if (kind != 8) {
                    boolean open = model.getRootPart().getChild("head").getChild("eyes").visible;
                    sawOpen |= open; sawClosed |= !open;
                }
            }
            if (kind != 8 && !(sawOpen && sawClosed)) throw new AssertionError("Missing blink: " + kind);
            System.out.println("PASS pet " + kind + ": animation poses");
        }
    }
}
