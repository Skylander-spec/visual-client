package dev.visual.fabric.mixin;

import net.minecraft.server.integrated.IntegratedServer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;

/** Marks only our local integrated world as shared (no pause while guests play). */
@Mixin(IntegratedServer.class)
public interface FriendWorldAccess {
    @Accessor("lanPort")
    void visual$setPrivatePort(int port);
}
