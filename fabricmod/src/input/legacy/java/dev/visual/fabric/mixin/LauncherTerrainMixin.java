package dev.visual.fabric.mixin;

import dev.visual.fabric.ui.LauncherLook;
import net.minecraft.client.gui.screen.world.LevelLoadingScreen;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.Constant;
import org.spongepowered.asm.mixin.injection.ModifyConstant;

@Mixin(LevelLoadingScreen.class)
public abstract class LauncherTerrainMixin {
    // Older versions have a border instead of a separate progress bar.
    @ModifyConstant(method="drawChunkMap",constant=@Constant(intValue=-16772609),require=0)
    private static int visualsfabric$mapBorder(int original){
        return LauncherLook.enabled()?LauncherLook.accent():original;
    }
}
