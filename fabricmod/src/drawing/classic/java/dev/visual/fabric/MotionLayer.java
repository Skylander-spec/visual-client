package dev.visual.fabric;

public final class MotionLayer {
    private MotionLayer() {}
    public static net.minecraft.client.sound.SoundInstance cue(net.minecraft.sound.SoundEvent sound,float volume) {
        return net.minecraft.client.sound.PositionedSoundInstance.master(sound,1f,volume);
    }
    public static net.minecraft.client.render.RenderLayer quads() {
        return net.minecraft.client.render.RenderLayer.getDebugQuads();
    }
}
