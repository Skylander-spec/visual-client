package dev.visual.fabric;

/** Stable saved IDs for original cosmetic pets; no vanilla mob entities are created. */
public final class Begleiter {
    public static final String[] NAMEN = {"vc.val.ownskin", "vc.pet.kitten",
            "vc.pet.puppy", "vc.pet.foxlet", "vc.pet.bunny", "vc.pet.bird", "vc.pet.chick",
            "vc.val.crystaldragon", "vc.val.cloudspirit", "vc.pet.panda", "vc.pet.redpanda",
            "vc.pet.penguin", "vc.pet.mochi", "vc.pet.sprite", "vc.pet.bumble",
            "vc.pet.axolotl", "vc.pet.tortoise", "vc.pet.enderling"};
    public static boolean custom(int kind) { return kind > 0 && kind < NAMEN.length; }
    public static boolean flying(int kind) { return kind == 5 || kind == 7 || kind == 8 || kind == 13 || kind == 14; }
    private Begleiter() {}
}
