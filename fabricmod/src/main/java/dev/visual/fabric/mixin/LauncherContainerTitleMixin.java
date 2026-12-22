package dev.visual.fabric.mixin;

import dev.visual.fabric.ui.LauncherLook;
import dev.visual.fabric.ui.StudioWidgets;
import net.minecraft.client.gui.screen.ingame.CreativeInventoryScreen;
import net.minecraft.client.gui.screen.ingame.HandledScreen;
import net.minecraft.client.gui.screen.ingame.InventoryScreen;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.Constant;
import org.spongepowered.asm.mixin.injection.ModifyConstant;

/** Inventory and creative tabs override the base container caption. */
@Mixin({HandledScreen.class,InventoryScreen.class,CreativeInventoryScreen.class})
public abstract class LauncherContainerTitleMixin {
    @ModifyConstant(method="drawForeground",constant={@Constant(intValue=4210752),@Constant(intValue=-12566464)})
    private int visualsfabric$labels(int original){
        return LauncherLook.enabled() && StudioWidgets.stylesInventory((HandledScreen<?>)(Object)this)
            ? 0xfff7f6fb : original;
    }
}
