package dev.visual.fabric.mixin;

import dev.visual.fabric.ui.LauncherLook;
import net.minecraft.client.gui.screen.world.LevelLoadingScreen;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.Constant;
import org.spongepowered.asm.mixin.injection.ModifyConstant;

@Mixin(LevelLoadingScreen.class)
public abstract class LauncherTerrainMixin {
    // The chunk status colors carry information. Only skin the progress bar above the map.
    @ModifyConstant(method="drawLoadingBar",constant=@Constant(intValue=0xff000000),require=0)
    private int visualsfabric$track(int original){
        return LauncherLook.enabled()?0xff302d40:original;
    }

    @ModifyConstant(method="drawLoadingBar",constant=@Constant(intValue=0xff00ff00),require=0)
    private int visualsfabric$barColor(int original){
        return LauncherLook.enabled()?LauncherLook.accent():original;
    }
}
