package dev.visual.fabric;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Properties;

/** Completion is local to an instance AND Minecraft version, never shared with other profiles. */
public final class OnboardingState {
    private OnboardingState() {}

    public static boolean completed(Path file, String version) {
        return "true".equals(read(file).getProperty("done." + version));
    }

    private static Properties read(Path file) {
        Properties state = new Properties();
        if (Files.isRegularFile(file)) try (var input = Files.newInputStream(file)) {
            state.load(input);
        } catch (IOException | IllegalArgumentException ignored) { }
        return state;
    }

    public static void complete(Path file, String version) throws IOException {
        Properties state = read(file);
        state.setProperty("done." + version, "true");
        Files.createDirectories(file.getParent());
        Path temporary = Files.createTempFile(file.getParent(), "visual-welcome-", ".tmp");
        try {
            try (var output = Files.newOutputStream(temporary)) { state.store(output, "Visual Client welcome"); }
            try { Files.move(temporary, file, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING); }
            catch (java.nio.file.AtomicMoveNotSupportedException ignored) {
                Files.move(temporary, file, StandardCopyOption.REPLACE_EXISTING);
            }
        } finally { Files.deleteIfExists(temporary); }
    }
}
