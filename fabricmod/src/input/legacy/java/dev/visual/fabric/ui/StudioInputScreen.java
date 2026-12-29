package dev.visual.fabric.ui;

import net.minecraft.text.Text;

/** The text callback receives characters from the current keyboard layout. */
abstract class StudioInputScreen extends VMouseScreen {
    StudioInputScreen(Text name) { super(name); }
    protected abstract boolean typeInSearch(String text);
    @Override public boolean charTyped(char ch,int modifiers) {
        return typeInSearch(Character.toString(ch)) || super.charTyped(ch,modifiers);
    }
}
