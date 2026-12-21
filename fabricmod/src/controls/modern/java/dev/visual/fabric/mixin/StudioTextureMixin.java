package dev.visual.fabric.mixin;
import dev.visual.fabric.ui.StudioWidgets;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.util.Identifier;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(DrawContext.class)
public abstract class StudioTextureMixin {
    @Inject(method="drawGuiTexture(Lcom/mojang/blaze3d/pipeline/RenderPipeline;Lnet/minecraft/util/Identifier;IIII)V",
        at=@At("HEAD"),cancellable=true)
    private void visualsfabric$surface(com.mojang.blaze3d.pipeline.RenderPipeline layer,Identifier id,int x,int y,int w,int h,CallbackInfo ci){
        if(StudioWidgets.surface((DrawContext)(Object)this,id,x,y,w,h))ci.cancel();
    }
    @Inject(method="drawGuiTexture(Lcom/mojang/blaze3d/pipeline/RenderPipeline;Lnet/minecraft/util/Identifier;IIIII)V",
        at=@At("HEAD"),cancellable=true)
    private void visualsfabric$tint(com.mojang.blaze3d.pipeline.RenderPipeline layer,Identifier id,int x,int y,int w,int h,int color,CallbackInfo ci){
        if(StudioWidgets.surface((DrawContext)(Object)this,id,x,y,w,h))ci.cancel();
    }
}
