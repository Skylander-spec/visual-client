package dev.visual.fabric.ui;

import net.minecraft.client.network.AbstractClientPlayerEntity;
import net.minecraft.util.Identifier;

/** Reuse the game's current player texture without starting another skin request. */
final class StudioPlayerFace {
    private StudioPlayerFace() {}
    static Identifier texture(AbstractClientPlayerEntity player){return player.getSkin().body().texturePath();}
}
