package dev.visual.fabric.ui;

import dev.visual.fabric.Begleiter;
import dev.visual.fabric.MiniAnimation;
import dev.visual.fabric.MiniMe;
import dev.visual.fabric.VConfig;
import java.util.function.Consumer;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.OverlayTexture;
import net.minecraft.client.render.VertexConsumerProvider;
import net.minecraft.client.render.entity.state.LivingEntityRenderState;
import net.minecraft.client.util.math.MatrixStack;
import net.minecraft.util.math.RotationAxis;
import net.minecraft.util.math.Vec3d;

/**
 * Der Begleiter in der Ich-Perspektive.
 *
 * Dort zeichnet Minecraft den eigenen Spieler nicht - und damit auch
 * nicht, was an seinem Renderer haengt. Deshalb zeichnet diese Klasse
 * den Begleiter nach den Entities selbst. Der Aufruf kommt aus Compat,
 * weil das Welt-Ereignis je Minecraft-Fassung anders heisst.
 *
 * Nur wenn er mitlaeuft ("folgt dir"): an derselben Stelle wie in der
 * dritten Person, schraeg links vor dir (CompanionMotion). Auf
 * Kopf/Schulter sitzt er ueberall fest.
 */
public final class MiniErsteSicht {
    /** Ein Modell je Begleiter, einmal gebaut. */
    private static final FantasyModel[] MODELLE = new FantasyModel[Begleiter.NAMEN.length];
    private static MiniAccessories zubehoer;

    private MiniErsteSicht() {}

    public static boolean noetig(MinecraftClient mc) {
        if (mc.player == null || mc.getCameraEntity() != mc.player) return false;
        if (!mc.options.getPerspective().isFirstPerson()) return false;
        // Auf Kopf/Schulter bleibt er dort - aus der eigenen Sicht unsichtbar,
        // wie ein Papagei. Gezeichnet wird er nur, wenn er mitlaeuft.
        return VConfig.get().miniMe && VConfig.get().miniMePos == 3;
    }

    /**
     * @param eigenerSkin zeichnet den Spieler-Renderer mit dem Zustand an der aktuellen Matrix
     *                    - je Fassung anders (Puffer oder Auftrag), deshalb von Compat
     */
    public static void zeichnen(MatrixStack m, VertexConsumerProvider abnehmer, LivingEntityRenderState zustand,
                                Vec3d spieler, Vec3d kamera, int licht,
                                Consumer<MatrixStack> eigenerSkin) {
        if (m == null || abnehmer == null || zustand == null || !MiniMe.beginnen(zustand)) return;
        m.push();
        try {
            VConfig c = MiniMe.config();
            int art = c.miniMeArt;
            // Dieselbe Stelle wie in F5 - der Kamerawechsel aendert nichts.
            m.translate(spieler.x - kamera.x, spieler.y - kamera.y, spieler.z - kamera.z);
            MiniMe.platzieren(m, zustand.bodyYaw);
            if (Begleiter.custom(art)) {
                if (MODELLE[art] == null) MODELLE[art] = new FantasyModel(art);
                FantasyModel modell = MODELLE[art];
                modell.capture(zustand);
                m.multiply(RotationAxis.POSITIVE_Y.rotationDegrees(MiniAnimation.modelYaw(zustand.bodyYaw)));
                m.scale(-1f, -1f, 1f);
                modell.setAngles(modell.pose);
                modell.teile().render(m, abnehmer.getBuffer(modell.getLayer(modell.texture)),
                        licht, OverlayTexture.DEFAULT_UV);
            } else {
                MiniMe.anziehen(zustand);
                try {
                    eigenerSkin.accept(m);
                } finally {
                    MiniMe.ausziehen(zustand);
                }
                zubehoer(zustand, m, abnehmer, licht);
            }
        } catch (Throwable fehler) {
            // Ein Fehler hier kaeme jedes Bild - lieber ohne Begleiter
        } finally {
            m.pop();
            MiniMe.beenden();
        }
    }

    /** Hut, Schal, Schuhe, Fluegel des eigenen Mini - wie im LivingEntityRendererMixin. */
    private static void zubehoer(LivingEntityRenderState zustand, MatrixStack m, VertexConsumerProvider abnehmer, int licht) {
        VConfig c = MiniMe.config();
        if (c.miniMeHut == 0 && c.miniMeScarf == 0 && c.miniMeShoes == 0 && !c.miniMeFluegel) return;
        if (zubehoer == null) zubehoer = new MiniAccessories();
        zubehoer.capture(zustand);
        m.push();
        try {
            m.multiply(RotationAxis.POSITIVE_Y.rotationDegrees(MiniAnimation.modelYaw(zustand.bodyYaw)));
            m.scale(-1, -1, 1);
            m.translate(0, -1.501, 0);
            zubehoer.setAngles(zubehoer.pose);
            zubehoer.teile().render(m, abnehmer.getBuffer(zubehoer.getLayer(MiniAccessories.TEXTURE)),
                    licht, OverlayTexture.DEFAULT_UV);
        } finally {
            m.pop();
        }
    }
}
