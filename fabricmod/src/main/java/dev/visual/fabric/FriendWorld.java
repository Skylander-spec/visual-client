package dev.visual.fabric;

import dev.visual.fabric.mixin.FriendWorldAccess;
import dev.visual.fabric.ui.VisualTitleScreen;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.TitleScreen;
import net.minecraft.client.gui.screen.multiplayer.ConnectScreen;
import net.minecraft.client.network.ServerAddress;
import net.minecraft.client.network.ServerInfo;
import net.minecraft.server.integrated.IntegratedServer;
import net.minecraft.text.Text;

import java.io.FileDescriptor;
import java.io.FileOutputStream;
import java.io.IOException;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.nio.charset.StandardCharsets;

/**
 * An explicitly requested, single-world session. The launcher owns the
 * invitation and the device keys. This client sees only a loopback address.
 */
final class FriendWorld {
    private static final String SIGNAL = System.getProperty("visual.friendHost", "");
    private static final boolean HOST = SIGNAL.matches("[a-f0-9]{32}");
    private static final int GUEST = Integer.getInteger("visual.friendJoin", 0);
    private static final FileOutputStream OUTPUT = HOST ? new FileOutputStream(FileDescriptor.out) : null;
    private static boolean claimed;
    private static IntegratedServer active;

    private FriendWorld() {}

    private static void signal(String data) {
        try {
            // Fixed ASCII framing independent of log4j, shell locale and chat.
            OUTPUT.write(("VISUAL_FRIEND_" + SIGNAL + " " + data + "\n").getBytes(StandardCharsets.US_ASCII));
            OUTPUT.flush();
        } catch (IOException ignored) {
            // An exited launcher cannot grant any more remote access.
        }
    }

    static void tick(MinecraftClient client) {
        if (!HOST) {
            if (!claimed && GUEST >= 1024 && GUEST <= 65535 && client.world == null && client.getOverlay() == null &&
                    (client.currentScreen instanceof TitleScreen || client.currentScreen instanceof VisualTitleScreen)) {
                claimed = true;
                String address = "127.0.0.1:" + GUEST;
                ServerInfo server = new ServerInfo("Visual Friend Hub", address, ServerInfo.ServerType.LAN);
                ConnectScreen.connect(client.currentScreen, client, ServerAddress.parse(address), server, false, null);
            }
            return;
        }
        IntegratedServer server = client.getServer();
        if (active != null && active != server) {
            active = null;
            signal("END");
        }
        if (claimed || server == null || client.world == null || client.player == null) return;
        claimed = true;
        active = server;
        // Never call openToLan: it binds wildcard interfaces and broadcasts
        // an announcement. Keep Minecraft's normal integrated session handling.
        server.execute(() -> {
            try {
                if (server.isRemote()) throw new IOException("Already published");
                FriendWorldAccess access = (FriendWorldAccess) (Object) server;
                InetAddress loopback = InetAddress.getByAddress(new byte[]{127,0,0,1});
                int port;
                try (ServerSocket free = new ServerSocket(0, 1, loopback)) {
                    port = free.getLocalPort();
                }
                server.getNetworkIo().bind(loopback, port);
                server.getPlayerManager().setCheatsAllowed(false);
                access.visual$setPrivatePort(port);
                client.execute(() -> {
                    if (client.getServer() != server || active != server) return;
                    signal(Integer.toString(port));
                    if (client.player != null) client.player.sendMessage(Text.translatable("vc.friends.ready"), false);
                });
            } catch (Exception failure) {
                signal("ERROR");
            }
        });
    }
}
