package dev.visual.fabric;

import com.google.gson.Gson;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.texture.NativeImage;
import net.minecraft.util.Identifier;

import java.io.ByteArrayInputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.*;

/** Optional shared cosmetics. Minecraft access tokens only ever go to Mojang. */
public final class CosmeticsSync {
    private static final Gson JSON = new Gson();
    private static final ExecutorService IO = Executors.newSingleThreadExecutor(task -> {
        Thread thread = new Thread(task, "Visual cosmetics sync");
        thread.setDaemon(true);
        return thread;
    });
    private static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).build();
    private static final Map<UUID, Remote> REMOTE = new HashMap<>();
    /** Wann ein Spieler zuletzt abgefragt wurde - jeder hoechstens alle 30 s, das schont das Kontingent des Dienstes. */
    private static final Map<UUID, Long> ABGEFRAGT = new HashMap<>();
    /** Bestaetigte, kuerzlich aktive Clients aus der aktuellen Tab-Liste. Nur auf dem Spielthread. */
    private static final Map<UUID, Long> NUTZER = new HashMap<>();
    private static final Map<UUID, Long> NUTZER_ABGEFRAGT = new HashMap<>();
    /** Nach einem Fehlschlag erst nach einer Minute wieder anmelden - nicht alle 5 s bei Mojang anklopfen. */
    private static volatile long naechsterVersuch;
    private static String token, authenticatedUuid, lastPublished;
    private static long lastUpload, nextHeartbeat;
    private static long nextPoll;
    private static volatile boolean busy;
    private static volatile String status = "ui.syncUnconfigured";
    private static String usedEndpoint;
    private static Object world;
    private static String activeEndpoint;
    private static UUID activeAccount;
    private static long generation;

    private static long textureRevision;
    private record Remote(VConfig config, Identifier[] capes, Identifier skin, String signature) {}
    private record Download(UUID uuid, VConfig config, NativeImage[] capes, NativeImage skin, String signature) {
        void close() {
            for (NativeImage frame : capes) frame.close();
            if (skin != null) skin.close();
        }
    }
    private CosmeticsSync() {}

    public static boolean hasRemoteCompanions() {
        for (Remote remote : REMOTE.values()) if (remote.config.miniMe && remote.config.miniMePos == 3) return true;
        return false;
    }

    public static String status() { return status; }

    /** Spielt dieser Spieler mit Visual Client? Man selbst immer. */
    public static boolean nutztVisual(UUID uuid) {
        var mc = MinecraftClient.getInstance();
        if (uuid == null) return false;
        if (mc.getSession().getUuidOrNull() != null && uuid.equals(mc.getSession().getUuidOrNull())) return true;
        return NUTZER.getOrDefault(uuid, 0L) > System.currentTimeMillis();
    }

    /** Der gemeinsame Dienst aller Visual-Client-Spieler (cosmetics-server/, Cloudflare Worker). */
    private static final String STANDARD_URL = "https://visual-cosmetics.visual-cosmetics-service.workers.dev";

    private static String endpoint() {
        String url = System.getProperty("visual.cosmetics.url",
                System.getenv().getOrDefault("VISUAL_COSMETICS_URL", STANDARD_URL)).strip().replaceAll("/+$", "");
        if (url.isEmpty()) return "";
        URI uri = URI.create(url);
        boolean local = uri.getHost() != null && Set.of("localhost", "127.0.0.1", "[::1]").contains(uri.getHost());
        if ((!"https".equals(uri.getScheme()) && !(local && "http".equals(uri.getScheme())))
                || uri.getHost() == null || uri.getUserInfo() != null || uri.getQuery() != null || uri.getFragment() != null)
            throw new IllegalArgumentException("Cosmetics endpoint requires HTTPS");
        return url;
    }

    public static void tick(MinecraftClient mc) {
        if (world != mc.world) { clear(mc); world = mc.world; }
        if (mc.world == null || mc.player == null || busy || System.nanoTime() < nextPoll) return;
        nextPoll = System.nanoTime() + 5_000_000_000L;
        final String url;
        try { url = endpoint(); } catch (Exception error) { status = "ui.syncUnavailable"; return; }
        if (url.isEmpty()) { status = "ui.syncUnconfigured"; return; }
        UUID account = mc.getSession().getUuidOrNull();
        if (!Objects.equals(url, activeEndpoint) || !Objects.equals(account, activeAccount)) {
            clear(mc); activeEndpoint = url; activeAccount = account;
        }
        // Snapshot game-owned state before starting background work.
        Object requestedWorld = mc.world;
        long requestedGeneration = generation;
        String uuid = account == null ? "" : account.toString().replace("-", "");
        String username = mc.getSession().getUsername();
        String accessToken = mc.getSession().getAccessToken();
        // Ohne echtes Konto (Offline-Name) kann man nichts veroeffentlichen -
        // sehen, was andere tragen, und das Tab-Zeichen gehen trotzdem.
        boolean darfVeroeffentlichen = account != null && accessToken != null && accessToken.length() >= 20;
        List<UUID> nearby = mc.world.getPlayers().stream().map(p -> p.getUuid())
                .filter(id -> !id.equals(mc.player.getUuid())).toList();
        Set<UUID> tabPlayers = new HashSet<>();
        if (mc.getNetworkHandler() != null) for (var entry : mc.getNetworkHandler().getPlayerList()) {
            UUID id = Compat.profilId(entry);
            if (id != null && !id.equals(account)) tabPlayers.add(id);
        }
        REMOTE.keySet().removeIf(id -> {
            if (nearby.contains(id)) return false;
            release(mc, REMOTE.get(id)); return true;
        });
        long jetzt = System.currentTimeMillis();
        ABGEFRAGT.keySet().retainAll(nearby);
        List<UUID> faellig = nearby.stream().filter(id -> jetzt - ABGEFRAGT.getOrDefault(id, 0L) > 30_000)
                .sorted(Comparator.comparingLong(id -> ABGEFRAGT.getOrDefault(id, 0L))).limit(32).toList();
        faellig.forEach(id -> ABGEFRAGT.put(id, jetzt));
        NUTZER_ABGEFRAGT.keySet().retainAll(tabPlayers);
        NUTZER.entrySet().removeIf(e -> !tabPlayers.contains(e.getKey()) || e.getValue() <= jetzt);
        List<UUID> tabFaellig = tabPlayers.stream().filter(id -> jetzt - NUTZER_ABGEFRAGT.getOrDefault(id, 0L) > 30_000)
                .sorted(Comparator.comparingLong(id -> NUTZER_ABGEFRAGT.getOrDefault(id, 0L))).limit(32).toList();
        tabFaellig.forEach(id -> NUTZER_ABGEFRAGT.put(id, jetzt));
        JsonObject appearance = new JsonObject();
        VConfig config = VConfig.get();
        appearance.addProperty("miniMe", config.miniMe);
        appearance.addProperty("miniMeArt", config.miniMeArt);
        appearance.addProperty("miniMePos", config.miniMePos);
        appearance.addProperty("miniMeSize", config.miniMeSize);
        appearance.addProperty("miniMeSitzt", config.miniMeSitzt);
        appearance.addProperty("miniMeHut", config.miniMeHut);
        appearance.addProperty("miniMeFluegel", config.miniMeFluegel);
        appearance.addProperty("miniMeFlight", config.miniMeFlight);
        appearance.addProperty("miniMeScarf", config.miniMeScarf);
        appearance.addProperty("miniMeShoes", config.miniMeShoes);
        String skinName = config.miniMeSkin;
        Map<UUID, String> signatures = new HashMap<>();
        REMOTE.forEach((id, remote) -> signatures.put(id, remote.signature));
        busy = true;
        IO.execute(() -> {
            List<Download> downloads = new ArrayList<>();
            boolean handedOff = false;
            try {
                boolean veroeffentlicht = darfVeroeffentlichen && veroeffentlichen(url, uuid, username, accessToken, appearance, skinName);
                if (!faellig.isEmpty()) {
                    String ids = String.join(",", faellig.stream().map(id -> id.toString().replace("-", "")).toList());
                    JsonObject found = request(url + "/appearances?ids=" + ids, "GET", null, null);
                    for (UUID id : faellig) {
                        var item = found.get(id.toString().replace("-", ""));
                        JsonObject value = item != null && item.isJsonObject() ? item.getAsJsonObject() : null;
                        if (value != null && value.toString().equals(signatures.get(id))) continue;
                        try { downloads.add(prepare(id, value)); }
                        catch (Exception ignored) { /* Keep the last valid appearance; retry on the next poll. */ }
                    }
                }
                Set<UUID> neu = new HashSet<>();
                if (!tabFaellig.isEmpty()) {
                    String ids = String.join(",", tabFaellig.stream().map(id -> id.toString().replace("-", "")).toList());
                    var liste = request(url + "/users?ids=" + ids, "GET", null, null).getAsJsonArray("users");
                    if (liste != null) for (var e : liste) {
                        String s = e.getAsString();
                        if (s.matches("[0-9a-f]{32}")) neu.add(UUID.fromString(s.replaceFirst(
                                "(.{8})(.{4})(.{4})(.{4})(.{12})", "$1-$2-$3-$4-$5")));
                    }
                }
                mc.execute(() -> {
                    if (mc.world != requestedWorld || generation != requestedGeneration || !Objects.equals(account, mc.getSession().getUuidOrNull())) {
                        downloads.forEach(Download::close); return;
                    }
                    for (UUID id : tabFaellig) {
                        if (neu.contains(id)) NUTZER.put(id, System.currentTimeMillis() + 90_000);
                        else NUTZER.remove(id);
                    }
                    for (Download download : downloads) apply(mc, download);
                });
                handedOff = true;
                status = veroeffentlicht ? "ui.syncConnected" : darfVeroeffentlichen ? "ui.syncUnavailable" : "ui.syncLogin";
            } catch (Exception error) {
                status = "ui.syncUnavailable";
                // No access token or profile data in logs. Retrying a bad/expired session is safe.
            } finally {
                if (!handedOff) downloads.forEach(Download::close);
                busy = false;
            }
        });
    }

    /** Anmelden (ueber Mojang) und das eigene Aussehen hochladen. false, wenn es nicht klappt. */
    private static boolean veroeffentlichen(String url, String uuid, String username, String accessToken,
                                            JsonObject appearance, String skinName) {
        try {
            if (!url.equals(usedEndpoint) || !uuid.equals(authenticatedUuid)) {
                token = null; lastPublished = null; usedEndpoint = url; authenticatedUuid = uuid;
                nextHeartbeat = 0; naechsterVersuch = 0;
            }
            if (System.currentTimeMillis() < naechsterVersuch) return false;
            if (token == null) {
                status = "ui.syncConnecting";
                JsonObject challengeResponse = request(url + "/challenge?uuid=" + uuid, "GET", null, null);
                String challenge = challengeResponse.get("serverId").getAsString();
                JsonObject join = new JsonObject();
                join.addProperty("accessToken", accessToken);
                join.addProperty("selectedProfile", uuid);
                join.addProperty("serverId", challenge);
                request("https://sessionserver.mojang.com/session/minecraft/join", "POST", join, null);
                JsonObject login = new JsonObject();
                login.addProperty("uuid", uuid); login.addProperty("username", username);
                login.addProperty("serverId", challenge);
                login.add("expires", challengeResponse.get("expires"));
                login.add("proof", challengeResponse.get("proof"));
                token = request(url + "/session", "POST", login, null).get("token").getAsString();
                authenticatedUuid = uuid;
            }
            var data = CapeManager.datenOrdner();
            if (data != null) addImage(appearance, "cape", data.resolve("cosmetics/cape.png"));
            if (skinName != null && !skinName.isBlank()) addImage(appearance, "skin", MiniSkin.datei(skinName));
            String signature = appearance.toString();
            // Refresh unchanged appearances daily so active users never lose the KV entry.
            if (!signature.equals(lastPublished) || System.currentTimeMillis() - lastUpload > 86_400_000) {
                request(url + "/appearance", "PUT", appearance, token);
                lastPublished = signature; lastUpload = System.currentTimeMillis();
            }
            if (System.currentTimeMillis() >= nextHeartbeat) {
                request(url + "/presence", "PUT", new JsonObject(), token);
                nextHeartbeat = System.currentTimeMillis() + 60_000;
            }
            return true;
        } catch (Exception error) {
            naechsterVersuch = System.currentTimeMillis() + 60_000;
            return false;
        }
    }

    private static void addImage(JsonObject body, String key, java.nio.file.Path path) throws java.io.IOException {
        if (path != null && Files.isRegularFile(path) && Files.size(path) <= 256_000)
            body.addProperty(key, Base64.getEncoder().encodeToString(Files.readAllBytes(path)));
    }

    private static JsonObject request(String url, String method, JsonObject body, String bearer) throws Exception {
        HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(10));
        if (bearer != null) builder.header("Authorization", "Bearer " + bearer);
        if (body != null) builder.header("Content-Type", "application/json");
        builder.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body.toString()));
        HttpResponse<String> response = HTTP.send(builder.build(), HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() == 401) { token = null; lastPublished = null; }
        if (response.statusCode() < 200 || response.statusCode() >= 300) throw new java.io.IOException("Cosmetics HTTP " + response.statusCode());
        if (response.body().length() > 24_000_000) throw new java.io.IOException("Cosmetics response too large");
        return response.body().isBlank() ? new JsonObject() : JsonParser.parseString(response.body()).getAsJsonObject();
    }

    /** PNG decoding and animated-cape slicing belong on IO, not the render thread. */
    private static Download prepare(UUID uuid, JsonObject appearance) throws Exception {
        if (appearance == null) return new Download(uuid, null, new NativeImage[0], null, "");
        VConfig config = JSON.fromJson(appearance, VConfig.class);
        if (config.miniMeArt < 0 || config.miniMeArt >= Begleiter.NAMEN.length || config.miniMePos < 0 || config.miniMePos > 3
                || config.miniMeSize < 15 || config.miniMeSize > 80 || config.miniMeHut < 0 || config.miniMeHut >= MiniMe.HUT_NAMEN.length
                || config.miniMeFlight < 0 || config.miniMeFlight > 2
                || config.miniMeScarf < 0 || config.miniMeScarf > 3 || config.miniMeShoes < 0 || config.miniMeShoes > 3)
            throw new java.io.IOException("Invalid appearance");
        NativeImage[] capes = new NativeImage[0];
        try {
            NativeImage cape = decode(appearance, "cape");
            if (cape != null) capes = CapeManager.zerlegen(cape);
            NativeImage skin = decode(appearance, "skin");
            return new Download(uuid, config, capes, skin, appearance.toString());
        } catch (Exception error) {
            for (NativeImage frame : capes) frame.close();
            throw error;
        }
    }

    private static void apply(MinecraftClient mc, Download download) {
        Remote old = REMOTE.get(download.uuid);
        if (download.config == null) {
            release(mc, old); REMOTE.remove(download.uuid); return;
        }
        String prefix = "remote/" + download.uuid + "/" + (++textureRevision) + "/";
        Identifier[] capes = new Identifier[download.capes.length];
        Identifier skin = null;
        int uploaded = 0;
        try {
            for (; uploaded < capes.length; uploaded++) {
                capes[uploaded] = Identifier.of("visualsfabric", prefix + "cape_" + uploaded);
                Compat.registerTexture(mc, capes[uploaded], download.capes[uploaded]);
            }
            if (download.skin != null) {
                Identifier id = Identifier.of("visualsfabric", prefix + "skin");
                Compat.registerTexture(mc, id, download.skin);
                skin = id;
            }
            REMOTE.put(download.uuid, new Remote(download.config, capes, skin, download.signature));
            release(mc, old);
        } catch (Exception error) {
            for (int i = 0; i < uploaded; i++) mc.getTextureManager().destroyTexture(capes[i]);
            for (int i = uploaded; i < capes.length; i++) download.capes[i].close();
            if (skin != null) mc.getTextureManager().destroyTexture(skin);
            else if (download.skin != null) download.skin.close();
        }
    }

    private static NativeImage decode(JsonObject appearance, String key) throws Exception {
        var value = appearance.get(key);
        if (value == null || value.isJsonNull()) return null;
        String encoded = value.getAsString();
        if (encoded.length() > 342_000) throw new java.io.IOException("Image too large");
        byte[] bytes = Base64.getDecoder().decode(encoded);
        if (bytes.length < 33 || bytes.length > 256_000) throw new java.io.IOException("Invalid PNG");
        java.nio.ByteBuffer header = java.nio.ByteBuffer.wrap(bytes);
        if (header.getLong() != 0x89504e470d0a1a0aL || header.getInt(12) != 0x49484452) throw new java.io.IOException("Invalid PNG");
        int w = header.getInt(16), h = header.getInt(20);
        if (w <= 0 || h <= 0 || w > 1024 || h > 4096 || (long) w * h > 1_048_576) throw new java.io.IOException("Image too large");
        return NativeImage.read(new ByteArrayInputStream(bytes));
    }

    public static VConfig config(UUID uuid) {
        var mc = MinecraftClient.getInstance();
        if (mc.player != null && uuid.equals(mc.player.getUuid())) return VConfig.get();
        Remote remote = REMOTE.get(uuid);
        return remote == null || !nutztVisual(uuid) ? null : remote.config;
    }
    public static Identifier cape(UUID uuid) {
        Remote r = REMOTE.get(uuid);
        if (r == null || r.capes.length == 0 || !nutztVisual(uuid)) return null;
        return r.capes[(int) ((System.currentTimeMillis() / 100) % r.capes.length)];
    }
    public static Identifier skin(UUID uuid) { Remote r = REMOTE.get(uuid); return r == null || !nutztVisual(uuid) ? null : r.skin; }
    private static void release(MinecraftClient mc, Remote remote) {
        if (remote == null) return;
        for (Identifier frame : remote.capes) mc.getTextureManager().destroyTexture(frame);
        if (remote.skin != null) mc.getTextureManager().destroyTexture(remote.skin);
    }
    private static void clear(MinecraftClient mc) {
        REMOTE.values().forEach(r -> release(mc, r)); REMOTE.clear();
        ABGEFRAGT.clear();
        NUTZER.clear(); NUTZER_ABGEFRAGT.clear(); generation++;
    }
}
