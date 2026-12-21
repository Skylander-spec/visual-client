package dev.visual.fabric.ui

import net.minecraft.client.MinecraftClient
import org.polyfrost.oneconfig.api.config.v1.Config
import org.polyfrost.oneconfig.api.ui.v1.ModCardType
import org.polyfrost.oneconfig.api.ui.v1.ModCardTypes

/**
 * Jede Funktion eine eigene Karte in OneConfigs Mod-Liste.
 *
 * Vorher stand dort genau ein Eintrag "Visual Client", und darin steckte
 * alles durcheinander. Jetzt kommt jedes Modul aus [ModuleRegistry] als
 * eigene Karte mit Symbol und Beschreibung, gebuendelt unter der Gruppe
 * "Visual Client". Ein Klick oeffnet direkt die Seite dieses Moduls.
 *
 * Angemeldet wird erst beim ersten Oeffnen des Menues: dann ist die
 * Sprache geladen, und die Titel stehen nicht als Schluessel da.
 */
object ModulKarten {
    private const val GRUPPE = "visualclient"
    private var fertig = false

    private class Karte(id: String, titel: String, kategorie: Config.Category) :
        Config("visualclient-$id.json", titel, kategorie)

    @JvmStatic
    fun anmelden() {
        if (fertig) return
        fertig = true
        // ModCardTypes gibt es erst in neueren OneConfig-Fassungen; ohne
        // Gruppe stehen die Karten eben einzeln da.
        val gruppen = runCatching {
            ModCardTypes.register(ModCardType(GRUPPE, "Visual Client", VModulesScreen.symbolFuer("watermark"), 100))
        }.isSuccess
        for (m in ModuleRegistry.all(null)) {
            runCatching {
                val karte = Karte(m.id, m.title, kategorie(m.id))
                karte.preload()
                val baum = karte.tree ?: return@runCatching
                if (!m.description.isNullOrBlank()) baum.addMetadata("mod_card_description", m.description)
                baum.addMetadata("mod_card_icon_path", VModulesScreen.symbolFuer(m.id))
                baum.addMetadata("on_click", Runnable { oeffnen(m.id) })
                if (gruppen) ModCardTypes.assign(karte.id, GRUPPE)
            }.onFailure { System.err.println("[visualsfabric] Karte ${m.id} uebersprungen: $it") }
        }
    }

    private fun kategorie(id: String): Config.Category = when {
        VModulesScreen.RUBRIK["kampf"]!!.contains(id) -> Config.Category.COMBAT
        VModulesScreen.RUBRIK["hud"]!!.contains(id) -> Config.Category.HUD
        VModulesScreen.RUBRIK["sicht"]!!.contains(id) -> Config.Category.VISUALS
        VModulesScreen.RUBRIK["cosmetics"]!!.contains(id) -> Config.Category.VISUALS
        else -> Config.Category.QOL
    }

    /** Aktionen (HUD-Editor, Cosmetics ...) direkt ausfuehren, sonst die Modulseite. */
    private fun oeffnen(id: String) {
        val mc = MinecraftClient.getInstance()
        val zurueck = mc.currentScreen
        val m = ModuleRegistry.all(zurueck).firstOrNull { it.id == id } ?: return
        val aktion = m.action
        if (aktion != null) aktion.run() else mc.setScreen(VModulesScreen(id, zurueck))
    }
}
