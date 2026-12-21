package dev.visual.fabric.ui

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.visual.fabric.Begleiter
import dev.visual.fabric.MiniMe
import dev.visual.fabric.VConfig
import net.minecraft.client.resource.language.I18n
import org.polyfrost.oneconfig.internal.ui.components.IconButton
import org.polyfrost.oneconfig.internal.ui.components.Text
import org.polyfrost.oneconfig.internal.ui.components.onClick
import org.polyfrost.oneconfig.internal.ui.components.rememberInteractionSource
import org.polyfrost.oneconfig.internal.ui.components.settings.SliderControl
import org.polyfrost.oneconfig.internal.ui.components.settings.SwitchControl
import org.polyfrost.oneconfig.internal.ui.themes.LocalTheme
import kotlin.math.roundToInt

/**
 * Die Mini-Me-Seite: statt einer Liste aus Pfeil-Schaltern sieht man,
 * was man waehlt - den Begleiter als Bild, den Platz als kleine Figur,
 * die Groesse als Regler, Zubehoer als Chips.
 *
 * Geschrieben wird direkt in VConfig (wie ModuleRegistry.set es tut),
 * CosmeticsSync liest von dort.
 */
@Composable
fun MiniMeSeite(modul: VModule, e: Dp, begleiterWaehlen: () -> Unit, modifier: Modifier = Modifier) {
    val theme = LocalTheme.current
    val c = VConfig.get()
    var rev by remember { mutableIntStateOf(0) }
    fun setze(tun: () -> Unit) { tun(); VConfig.save(); rev++ }
    val uhr by rememberInfiniteTransition().animateFloat(0f, 1f, infiniteRepeatable(tween(4200, easing = LinearEasing)))

    Column(modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(e * .42f)) {
        @Suppress("UNUSED_VARIABLE") val stand = rev

        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(modul.title, color = theme.textColor, fontSize = (e.value * .48f).sp, fontWeight = FontWeight.SemiBold)
                Text(modul.description, color = theme.textColorSecondary, fontSize = (e.value * .27f).sp)
            }
            SwitchControl(c.miniMe) { v -> setze { c.miniMe = v } }
        }

        // Der Begleiter, gross als Bild
        Kasten(e) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                PetPortrait(c.miniMeArt, uhr, Modifier.width(e * 2.6f).height(e * 2.2f))
                Column(Modifier.weight(1f).padding(start = e * .4f)) {
                    Text(VText.t("set.companion"), color = theme.textColorSecondary, fontSize = (e.value * .26f).sp)
                    Text(I18n.translate(if (c.miniMeArt == 0) "vc.val.ownskin" else Begleiter.NAMEN[c.miniMeArt]),
                        color = theme.textColor, fontSize = (e.value * .42f).sp, fontWeight = FontWeight.SemiBold)
                }
                Knopf(VText.t("mm.change"), e, begleiterWaehlen)
            }
        }

        // Wo er ist
        Ueberschrift(VText.t("set.seat"), e)
        Row(horizontalArrangement = Arrangement.spacedBy(e * .25f)) {
            for (platz in 0..3) PlatzKachel(platz, c.miniMePos == platz, e, Modifier.weight(1f)) {
                setze { c.miniMePos = platz }
            }
        }

        // Groesse
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(VText.t("set.size"), color = theme.textColor, fontSize = (e.value * .32f).sp, modifier = Modifier.weight(1f))
            Text("${c.miniMeSize} %", color = theme.textColorSecondary, fontSize = (e.value * .3f).sp)
        }
        SliderControl(c.miniMeSize.toFloat(), { v ->
            val neu = v.roundToInt().coerceIn(15, 80)
            if (neu != c.miniMeSize) setze { c.miniMeSize = neu }
        }, 15f, 80f, 5f, Modifier.fillMaxWidth())

        // Bewegung und Haltung
        Ueberschrift(VText.t("pet.travel"), e)
        ChipReihe(listOf("pet.auto", "pet.walk", "pet.fly"), c.miniMeFlight, e) { i -> setze { c.miniMeFlight = i } }
        SchalterZeile(VText.t("set.sitting"), c.miniMeSitzt, e) { v -> setze { c.miniMeSitzt = v } }

        // Zubehoer - der Hut passt auf jede Figur, der Rest nur auf den eigenen Skin
        Ueberschrift(VText.t("mm.accessories"), e)
        Text(VText.t("set.hat"), color = theme.textColorSecondary, fontSize = (e.value * .27f).sp)
        for (reihe in MiniMe.HUT_NAMEN.indices.chunked(6)) {
            Row(horizontalArrangement = Arrangement.spacedBy(e * .2f)) {
                for (i in reihe) Chip(VText.t(MiniMe.HUT_NAMEN[i]), c.miniMeHut == i, e, Modifier.weight(1f)) {
                    setze { c.miniMeHut = i }
                }
            }
        }
        if (c.miniMeArt == 0) {
            Text(VText.t("pet.scarf"), color = theme.textColorSecondary, fontSize = (e.value * .27f).sp)
            ChipReihe(listOf("val.nohat", "pet.pink", "pet.blue", "pet.mint"), c.miniMeScarf, e) { i -> setze { c.miniMeScarf = i } }
            Text(VText.t("pet.shoes"), color = theme.textColorSecondary, fontSize = (e.value * .27f).sp)
            ChipReihe(listOf("val.nohat", "pet.pink", "pet.blue", "pet.bunnyslippers"), c.miniMeShoes, e) { i -> setze { c.miniMeShoes = i } }
            SchalterZeile(VText.t("set.wings"), c.miniMeFluegel, e) { v -> setze { c.miniMeFluegel = v } }

            // Eigener Skin: Datei waehlen und importieren - die Zeilen kommen aus ModuleRegistry
            Ueberschrift(VText.t("set.ownskin"), e)
            val skinZeilen = setOf(VText.t("set.ownskin"), VText.t("pet.importskin"), VText.t("pet.importstatus"))
            for (s in modul.settings) if (s.label in skinZeilen) Row(
                Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(e * .3f)
            ) {
                Text(s.label, color = theme.textColor, fontSize = (e.value * .3f).sp, modifier = Modifier.weight(1f))
                when (s) {
                    is VSetting.Stepper -> {
                        IconButton("/assets/visualsfabric/ico/arrow-left.svg", Modifier.size(e * .6f)) { s.prev.run(); rev++ }
                        Text(s.display.get(), color = theme.textColor, fontSize = (e.value * .3f).sp)
                        IconButton("/assets/visualsfabric/ico/chevron-right.svg", Modifier.size(e * .6f)) { s.next.run(); rev++ }
                    }
                    is VSetting.Action -> Knopf(VText.t("mm.choose"), e) { s.run.run(); rev++ }
                    is VSetting.Info -> Text(s.value.get(), color = theme.textColorSecondary, fontSize = (e.value * .28f).sp)
                    else -> {}
                }
            }
        }
    }
}

@Composable
private fun Kasten(e: Dp, inhalt: @Composable () -> Unit) {
    val theme = LocalTheme.current
    val form = RoundedCornerShape(e * .3f)
    Box(Modifier.fillMaxWidth().background(theme.modCardBackground, form).border(1.dp, theme.borderColor, form).padding(e * .35f)) {
        inhalt()
    }
}

@Composable
private fun Ueberschrift(text: String, e: Dp) {
    Text(text.uppercase(), color = LocalTheme.current.textColorSecondary, fontSize = (e.value * .26f).sp,
        modifier = Modifier.padding(top = e * .2f))
}

@Composable
private fun Knopf(text: String, e: Dp, tun: () -> Unit) {
    val theme = LocalTheme.current
    val form = RoundedCornerShape(e * .5f)
    Box(Modifier.background(theme.accentTextColor, form).onClick(rememberInteractionSource(), tun)
        .padding(horizontal = e * .45f, vertical = e * .18f)) {
        Text(text, color = theme.pageBackground, fontSize = (e.value * .3f).sp)
    }
}

@Composable
private fun Chip(text: String, aktiv: Boolean, e: Dp, modifier: Modifier = Modifier, tun: () -> Unit) {
    val theme = LocalTheme.current
    val form = RoundedCornerShape(e * .5f)
    Box(modifier.height(e * .78f).background(if (aktiv) theme.accentTextColor else theme.chipBackground, form)
        .onClick(rememberInteractionSource(), tun).padding(horizontal = e * .2f),
        contentAlignment = Alignment.Center) {
        Text(text, color = if (aktiv) theme.pageBackground else theme.textColor, fontSize = (e.value * .25f).sp)
    }
}

@Composable
private fun ChipReihe(schluessel: List<String>, gewaehlt: Int, e: Dp, waehlen: (Int) -> Unit) {
    Row(horizontalArrangement = Arrangement.spacedBy(e * .2f)) {
        schluessel.forEachIndexed { i, k -> Chip(VText.t(k), gewaehlt == i, e, Modifier.weight(1f)) { waehlen(i) } }
    }
}

@Composable
private fun SchalterZeile(text: String, an: Boolean, e: Dp, setzen: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(text, color = LocalTheme.current.textColor, fontSize = (e.value * .32f).sp, modifier = Modifier.weight(1f))
        SwitchControl(an, setzen)
    }
}

/** Kachel mit kleiner Figur von hinten; der Punkt zeigt, wo der Begleiter sitzt. */
@Composable
private fun PlatzKachel(platz: Int, aktiv: Boolean, e: Dp, modifier: Modifier, tun: () -> Unit) {
    val theme = LocalTheme.current
    val form = RoundedCornerShape(e * .3f)
    val punkt = Color(0xFFFFC857)
    Column(modifier.background(if (aktiv) Color(0xFF253D50) else theme.modCardBackground, form)
        .border(if (aktiv) 2.dp else 1.dp, if (aktiv) Color(0xFFABDFFF) else theme.borderColor, form)
        .onClick(rememberInteractionSource(), tun).padding(e * .2f),
        horizontalAlignment = Alignment.CenterHorizontally) {
        Canvas(Modifier.fillMaxWidth().height(e * 1.6f)) {
            val u = size.height / 20f
            val ox = size.width / 2 - (if (platz == 3) 7f else 4f) * u
            fun r(x: Float, y: Float, w: Float, h: Float, f: Color) =
                drawRoundRect(f, Offset(ox + x * u, y * u), Size(w * u, h * u), CornerRadius(u * .8f, u * .8f))
            val haut = Color(0xFFC9A27E); val hemd = Color(0xFF5B8DD6); val hose = Color(0xFF3B4A6B)
            r(2f, 4f, 4f, 4f, haut)           // Kopf
            r(1f, 8f, 6f, 6f, hemd)           // Rumpf
            r(-1f, 8f, 2f, 5f, hemd); r(7f, 8f, 2f, 5f, hemd)   // Arme
            r(1.5f, 14f, 2.4f, 5f, hose); r(4.1f, 14f, 2.4f, 5f, hose)  // Beine
            when (platz) {
                0 -> r(2.5f, 1f, 3f, 3f, punkt)
                1 -> r(-1.2f, 5.5f, 3f, 3f, punkt)
                2 -> r(7.2f, 5.5f, 3f, 3f, punkt)
                else -> { r(11f, 15f, 3.5f, 3.5f, punkt); r(9.6f, 17.5f, .9f, .9f, punkt.copy(alpha = .5f)) }
            }
        }
        Text(VText.t(arrayOf("val.head", "val.leftshoulder", "val.rightshoulder", "val.follow")[platz]),
            color = if (aktiv) Color.White else theme.textColor, fontSize = (e.value * .24f).sp)
    }
}
