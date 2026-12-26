import java.awt.*;
import java.awt.event.*;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.*;
import java.util.regex.Matcher;
import java.util.prefs.Preferences;
import java.util.regex.Pattern;
import javax.swing.*;
import javax.swing.border.EmptyBorder;

public class Hangman extends JFrame {

    private static final String[] WORDS = {
        "algorithm", "variable", "function", "inheritance", "polymorphism",
        "recursion", "iteration", "debugging", "compiler", "interface",
        "exception", "database", "network", "encryption", "abstraction",
        "framework", "library", "parameter", "boolean", "integer"
    };

    private static final int MAX_WRONG = 6;

    // Random words come from Urban Dictionary, with WORDS as the fallback, but only once
    // the player opts in with the toggle button (off by default; the choice is remembered).
    // Urban Dictionary is user-written and unmoderated, and nothing is filtered for
    // content; entries are only filtered so they are playable (a single word of
    // plain letters and a sensible length).
    private static final Preferences PREFS = Preferences.userNodeForPackage(Hangman.class);
    private static final String PREF_URBAN = "urbanDictionary";
    private static final String ENDPOINT = "https://api.urbandictionary.com/v0/random";
    private static final int MIN_LENGTH = 4;
    private static final int MAX_LENGTH = 12;
    private static final int BUFFER_TARGET = 5;
    private static final int GIVE_UP_AFTER_FAILURES = 3;
    private static final long RETRY_AFTER_MS = 60_000;
    private static final long FIRST_WORD_WAIT_MS = 3000;
    private static final String DEFINE_ENDPOINT = "https://api.urbandictionary.com/v0/define";
    private static final int MAX_DEFINITION_CHARS = 400;
    private static final int HINT_CHARS = 160;
    // Each entry lists its definition before its thumbs_up count.
    private static final Pattern DEFINITION_FIELD = Pattern.compile(
        "\"definition\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\".*?\"thumbs_up\"\\s*:\\s*(\\d+)", Pattern.DOTALL);
    private static final Pattern WORD_FIELD = Pattern.compile("\"word\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"");

    // Game state
    private String word;
    private char[] display;
    private Set<Character> guessed;
    private int wrongGuesses;
    // One hint per round. It costs a body part: using it adds one to `wrongGuesses`.
    private boolean hintUsed;
    private boolean hintBusy;

    // UI components
    private HangmanCanvas canvas;
    private JLabel wordLabel;
    private JLabel statusLabel;
    private JLabel guessedLabel;
    private JButton[] letterButtons;
    private JButton newGameButton;
    private JButton hintButton;
    private JTextArea hintArea;
    private JToggleButton urbanToggle;

    // Urban Dictionary word buffer. `buffer` is shared with background threads (guard it
    // with synchronized); the other fields are only touched on the Swing event thread.
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4)).build();
    private final java.util.List<String> buffer = new ArrayList<>();
    private boolean urbanOn = PREFS.getBoolean(PREF_URBAN, false);
    private boolean fetching;
    private int failures;
    private long retryAt;

    public Hangman() {
        super("Hangman");
        buildUI();
        if (urbanOn) awaitFirstWord();
        else startNewGame();
    }

    /** Give Urban Dictionary a moment to answer; otherwise the first word is local. */
    private void awaitFirstWord() {
        setGameEnabled(false);
        wordLabel.setText(" ");
        statusLabel.setText("Finding a word...");
        fetching = true;
        new SwingWorker<Void, Void>() {
            @Override protected Void doInBackground() {
                long deadline = System.currentTimeMillis() + FIRST_WORD_WAIT_MS;
                while (bufferSize() == 0 && System.currentTimeMillis() < deadline) {
                    java.util.List<String> words = fetchBatch();
                    if (words == null) break;
                    addToBuffer(words);
                }
                return null;
            }

            @Override protected void done() {
                fetching = false;
                setGameEnabled(true);
                startNewGame();
            }
        }.execute();
    }

    private void setGameEnabled(boolean enabled) {
        for (JButton btn : letterButtons) btn.setEnabled(enabled);
        newGameButton.setEnabled(enabled);
        hintButton.setEnabled(enabled && canHint());
    }

    /** The word as a playable lowercase a-z string, or null if it should not be used. */
    private static String toPlayableWord(String raw) {
        String w = raw.trim().toLowerCase(Locale.ROOT);
        if (w.length() < MIN_LENGTH || w.length() > MAX_LENGTH) return null;
        if (!w.matches("[a-z]+")) return null;
        return w;
    }

    /** One request: up to 10 random entries, filtered. Returns null if the request failed. */
    private java.util.List<String> fetchBatch() {
        try {
            HttpRequest request = HttpRequest.newBuilder(URI.create(ENDPOINT))
                .timeout(Duration.ofSeconds(4)).GET().build();
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) return null;
            java.util.List<String> words = new ArrayList<>();
            Matcher m = WORD_FIELD.matcher(response.body());
            while (m.find()) {
                String word = toPlayableWord(m.group(1));
                if (word != null) words.add(word);
            }
            return words;
        } catch (Exception e) {
            // Offline, blocked or timed out; the local word bank is used instead.
            return null;
        }
    }

    private int bufferSize() {
        synchronized (buffer) { return buffer.size(); }
    }

    private void addToBuffer(java.util.List<String> words) {
        synchronized (buffer) {
            for (String w : words) if (!buffer.contains(w)) buffer.add(w);
        }
    }

    /** Top the buffer up in the background (one request at a time). Swing event thread only. */
    private void refillWords() {
        boolean givenUp = failures >= GIVE_UP_AFTER_FAILURES && System.currentTimeMillis() < retryAt;
        if (!urbanOn || fetching || givenUp || bufferSize() >= BUFFER_TARGET) return;
        fetching = true;
        new SwingWorker<java.util.List<String>, Void>() {
            @Override protected java.util.List<String> doInBackground() { return fetchBatch(); }

            @Override protected void done() {
                fetching = false;
                try {
                    java.util.List<String> words = get();
                    if (words == null) {
                        if (++failures >= GIVE_UP_AFTER_FAILURES) retryAt = System.currentTimeMillis() + RETRY_AFTER_MS;
                    } else {
                        failures = 0;
                        addToBuffer(words);
                    }
                } catch (Exception e) {
                    failures++;
                }
            }
        }.execute();
    }

    /** The next word: a buffered Urban Dictionary one if possible, else a local one. */
    private String takeWord() {
        String next = null;
        synchronized (buffer) {
            for (int i = 0; urbanOn && i < buffer.size(); i++) {
                if (!buffer.get(i).equals(word)) {
                    next = buffer.remove(i);
                    break;
                }
            }
        }
        if (next == null) {
            Random random = new Random();
            do {
                next = WORDS[random.nextInt(WORDS.length)];
            } while (next.equals(word) && WORDS.length > 1);
        }
        refillWords();
        return next;
    }

    private void buildUI() {
        setDefaultCloseOperation(EXIT_ON_CLOSE);
        setResizable(false);

        JPanel root = new JPanel(new BorderLayout(10, 10));
        root.setBorder(new EmptyBorder(16, 16, 16, 16));
        root.setBackground(new Color(30, 30, 40));

        // Left: hangman drawing
        canvas = new HangmanCanvas();
        canvas.setPreferredSize(new Dimension(200, 260));
        root.add(canvas, BorderLayout.WEST);

        // Right: game info + keyboard
        JPanel right = new JPanel(new BorderLayout(0, 12));
        right.setOpaque(false);

        JPanel info = new JPanel(new GridLayout(3, 1, 0, 6));
        info.setOpaque(false);

        wordLabel = styledLabel(" ", 28, Font.BOLD);
        wordLabel.setForeground(new Color(220, 220, 255));

        statusLabel = styledLabel(" ", 14, Font.PLAIN);
        statusLabel.setForeground(new Color(180, 180, 200));

        guessedLabel = styledLabel(" ", 13, Font.PLAIN);
        guessedLabel.setForeground(new Color(140, 140, 160));

        info.add(wordLabel);
        info.add(statusLabel);
        info.add(guessedLabel);

        // The hint (a masked definition) wraps over a few lines under the status labels.
        hintArea = new JTextArea(3, 28);
        hintArea.setLineWrap(true);
        hintArea.setWrapStyleWord(true);
        hintArea.setEditable(false);
        hintArea.setFocusable(false);
        hintArea.setOpaque(false);
        hintArea.setForeground(new Color(200, 200, 225));
        hintArea.setFont(new Font("SansSerif", Font.PLAIN, 12));
        JPanel north = new JPanel(new BorderLayout(0, 4));
        north.setOpaque(false);
        north.add(info, BorderLayout.NORTH);
        north.add(hintArea, BorderLayout.SOUTH);
        right.add(north, BorderLayout.NORTH);

        right.add(buildKeyboard(), BorderLayout.CENTER);

        newGameButton = new JButton("New Game");
        styleButton(newGameButton, new Color(70, 130, 180));
        newGameButton.addActionListener(e -> startNewGame());
        urbanToggle = new JToggleButton(urbanLabel(), urbanOn);
        urbanToggle.setToolTipText("Words and definitions from Urban Dictionary, which is unmoderated and can be "
            + "crude or explicit. Takes effect from the next round.");
        urbanToggle.setFocusPainted(false);
        urbanToggle.addActionListener(e -> {
            urbanOn = urbanToggle.isSelected();
            urbanToggle.setText(urbanLabel());
            PREFS.putBoolean(PREF_URBAN, urbanOn);
            if (urbanOn) {
                failures = 0; // an explicit opt-in always gets a fresh try
                refillWords();
            }
        });
        hintButton = new JButton("Hint (costs a guess)");
        styleButton(hintButton, new Color(70, 130, 180));
        hintButton.setToolTipText("Reveals a letter, or the word's definition when Urban Dictionary is on. "
            + "Costs one body part; one hint per round.");
        hintButton.addActionListener(e -> useHint());
        JPanel btnRow = new JPanel(new FlowLayout(FlowLayout.RIGHT, 8, 0));
        btnRow.setOpaque(false);
        btnRow.add(hintButton);
        btnRow.add(urbanToggle);
        btnRow.add(newGameButton);
        right.add(btnRow, BorderLayout.SOUTH);

        root.add(right, BorderLayout.CENTER);

        // Bottom-right corner: the build number, in small dim text.
        JLabel buildLabel = new JLabel("build " + buildId(), SwingConstants.RIGHT);
        buildLabel.setFont(new Font("SansSerif", Font.PLAIN, 10));
        buildLabel.setForeground(new Color(110, 110, 130));
        root.add(buildLabel, BorderLayout.SOUTH);

        setContentPane(root);
        pack();
        setLocationRelativeTo(null);
    }

    /**
     * The build number "&lt;commit count&gt;_&lt;short hash&gt;", read from build.properties inside the
     * jar (CI writes it). Running from plain class files, as in local development, gives "dev".
     */
    private static String buildId() {
        try (InputStream in = Hangman.class.getResourceAsStream("/build.properties")) {
            if (in != null) {
                Properties p = new Properties();
                p.load(in);
                String v = p.getProperty("build");
                if (v != null && !v.isBlank()) return v.trim();
            }
        } catch (IOException ignored) {
            // fall through to "dev"
        }
        return "dev";
    }

    private String urbanLabel() {
        return "Urban Dictionary (unmoderated): " + (urbanOn ? "On" : "Off");
    }

    private JPanel buildKeyboard() {
        String rows = "qwertyuiopasdfghjklzxcvbnm";
        int[] rowLengths = {10, 9, 7};
        String[] rowLetters = {"qwertyuiop", "asdfghjkl", "zxcvbnm"};

        letterButtons = new JButton[26];
        JPanel keyboard = new JPanel(new GridBagLayout());
        keyboard.setOpaque(false);
        GridBagConstraints gbc = new GridBagConstraints();
        gbc.insets = new Insets(2, 2, 2, 2);

        for (int row = 0; row < rowLetters.length; row++) {
            String letters = rowLetters[row];
            for (int col = 0; col < letters.length(); col++) {
                char c = letters.charAt(col);
                JButton btn = new JButton(String.valueOf(c).toUpperCase());
                btn.setPreferredSize(new Dimension(40, 40));
                btn.setFont(new Font("SansSerif", Font.BOLD, 14));
                btn.setMargin(new Insets(0, 0, 0, 0));
                btn.setBackground(new Color(60, 60, 80));
                btn.setForeground(Color.WHITE);
                btn.setFocusPainted(false);
                btn.setBorderPainted(false);
                btn.setCursor(Cursor.getPredefinedCursor(Cursor.HAND_CURSOR));
                final char letter = c;
                btn.addActionListener(e -> handleGuess(letter));
                letterButtons[c - 'a'] = btn;
                gbc.gridx = col;
                gbc.gridy = row;
                keyboard.add(btn, gbc);
            }
        }
        return keyboard;
    }

    private void startNewGame() {
        word = takeWord();
        display = new char[word.length()];
        Arrays.fill(display, '_');
        guessed = new HashSet<>();
        wrongGuesses = 0;
        hintUsed = false;
        hintBusy = false;
        hintArea.setText("");

        for (JButton btn : letterButtons) {
            btn.setEnabled(true);
            btn.setBackground(new Color(60, 60, 80));
            btn.setForeground(Color.WHITE);
        }

        refresh();
    }

    private void handleGuess(char c) {
        if (guessed.contains(c)) return;
        guessed.add(c);

        JButton btn = letterButtons[c - 'a'];
        if (word.indexOf(c) >= 0) {
            for (int i = 0; i < word.length(); i++) {
                if (word.charAt(i) == c) display[i] = c;
            }
            btn.setBackground(new Color(60, 160, 80));
        } else {
            wrongGuesses++;
            btn.setBackground(new Color(180, 60, 60));
        }
        btn.setEnabled(false);
        btn.setForeground(Color.WHITE);

        refresh();

        if (isWordSolved()) {
            endGame(true);
        } else if (wrongGuesses >= MAX_WRONG) {
            endGame(false);
        }
    }

    /** A hint can never lose the round, and the letter fallback can never win it. */
    private boolean canHint() {
        return word != null && display != null && !hintUsed && !hintBusy
            && wrongGuesses < MAX_WRONG - 1 && !isWordSolved();
    }

    /** Distinct letters of the word the player has not guessed yet. */
    private java.util.List<Character> hiddenLetters() {
        java.util.List<Character> out = new ArrayList<>();
        for (char c : word.toCharArray()) if (!guessed.contains(c) && !out.contains(c)) out.add(c);
        return out;
    }

    /**
     * With Urban Dictionary on, the hint is the word's definition (with the word masked);
     * otherwise, or if there is no definition, it reveals one random letter.
     */
    private void useHint() {
        if (!canHint()) return;
        final String current = word;
        hintBusy = true;
        hintButton.setEnabled(false);
        new SwingWorker<String, Void>() {
            @Override protected String doInBackground() { return urbanOn ? fetchTopDefinition(current) : null; }

            @Override protected void done() {
                hintBusy = false;
                if (!current.equals(word) || isWordSolved() || wrongGuesses >= MAX_WRONG) return; // the round moved on
                String definition = null;
                try { definition = get(); } catch (Exception e) { /* no definition */ }
                java.util.List<Character> hidden = hiddenLetters();
                if (definition != null) {
                    hintArea.setText("Hint: " + maskWord(capText(definition, HINT_CHARS), current));
                } else if (hidden.size() >= 2) {
                    handleGuess(hidden.get(new Random().nextInt(hidden.size())));
                } else {
                    hintArea.setText("No hint available for this word.");
                    refresh();
                    return; // nothing was given, so nothing is charged
                }
                hintUsed = true;
                wrongGuesses++;
                refresh();
            }
        }.execute();
    }

    /** Hides every occurrence of the word in the text, so a definition does not give the word away. */
    static String maskWord(String text, String word) {
        if (word.isEmpty()) return text;
        Matcher m = Pattern.compile(Pattern.quote(word), Pattern.CASE_INSENSITIVE).matcher(text);
        StringBuilder out = new StringBuilder();
        while (m.find()) m.appendReplacement(out, Matcher.quoteReplacement("\u2022".repeat(m.end() - m.start())));
        m.appendTail(out);
        return out.toString();
    }

    private void endGame(boolean won) {
        for (JButton btn : letterButtons) btn.setEnabled(false);
        if (won) {
            statusLabel.setForeground(new Color(80, 200, 120));
            statusLabel.setText("You win!");
        } else {
            // Reveal word
            display = word.toCharArray();
            statusLabel.setForeground(new Color(220, 80, 80));
            statusLabel.setText("Game over! The word was: " + word);
        }
        wordLabel.setText(formatDisplay());
        canvas.setStage(wrongGuesses);
        canvas.repaint();
        // Let the board repaint first, then show the end-of-round dialog.
        SwingUtilities.invokeLater(() -> showRoundOverDialog(won));
    }

    /** End-of-round dialog: the outcome, the word and its top Urban Dictionary definition. */
    private void showRoundOverDialog(boolean won) {
        final String finished = word;
        JDialog dialog = new JDialog(this, "Round over", true);

        JPanel content = new JPanel(new BorderLayout(0, 10));
        content.setBorder(new EmptyBorder(16, 20, 16, 20));
        content.setBackground(new Color(30, 30, 40));

        JLabel outcome = styledLabel(won ? "You win!" : "You lost.", 16, Font.BOLD);
        outcome.setForeground(won ? new Color(80, 200, 120) : new Color(220, 80, 80));
        outcome.setHorizontalAlignment(SwingConstants.CENTER);
        JLabel wordTitle = styledLabel(finished.toUpperCase(Locale.ROOT), 24, Font.BOLD);
        wordTitle.setForeground(new Color(220, 220, 255));
        wordTitle.setHorizontalAlignment(SwingConstants.CENTER);
        JPanel head = new JPanel(new GridLayout(2, 1, 0, 2));
        head.setOpaque(false);
        head.add(outcome);
        head.add(wordTitle);
        content.add(head, BorderLayout.NORTH);

        JTextArea text = new JTextArea("Looking up the definition...");
        text.setLineWrap(true);
        text.setWrapStyleWord(true);
        text.setEditable(false);
        text.setOpaque(false);
        text.setForeground(new Color(220, 220, 255));
        text.setFont(new Font("SansSerif", Font.PLAIN, 14));
        JScrollPane scroll = new JScrollPane(text);
        scroll.setPreferredSize(new Dimension(380, 130));
        scroll.setBorder(null);
        scroll.setOpaque(false);
        scroll.getViewport().setOpaque(false);
        if (urbanOn) content.add(scroll, BorderLayout.CENTER);

        JLabel source = styledLabel(" ", 11, Font.PLAIN);
        source.setForeground(new Color(140, 140, 160));
        JButton again = new JButton("Play again");
        styleButton(again, new Color(70, 130, 180));
        again.addActionListener(e -> {
            dialog.dispose();
            startNewGame();
        });
        JPanel foot = new JPanel(new BorderLayout(0, 8));
        foot.setOpaque(false);
        if (urbanOn) foot.add(source, BorderLayout.NORTH);
        foot.add(again, BorderLayout.SOUTH);
        content.add(foot, BorderLayout.SOUTH);

        // Definitions come from Urban Dictionary, so they are only fetched for players who opted in.
        if (urbanOn) new SwingWorker<String, Void>() {
            @Override protected String doInBackground() { return fetchTopDefinition(finished); }

            @Override protected void done() {
                try {
                    String definition = get();
                    text.setText(definition == null ? "No definition found." : definition);
                    source.setText(definition == null ? " " : "Urban Dictionary");
                } catch (Exception e) {
                    text.setText("No definition found.");
                }
                text.setCaretPosition(0);
            }
        }.execute();

        dialog.setContentPane(content);
        dialog.getRootPane().setDefaultButton(again);
        dialog.pack();
        dialog.setLocationRelativeTo(this);
        dialog.setVisible(true);
    }

    /** The top (most thumbs up) Urban Dictionary definition of the word, or null. */
    private String fetchTopDefinition(String term) {
        try {
            HttpRequest request = HttpRequest.newBuilder(
                    URI.create(DEFINE_ENDPOINT + "?term=" + java.net.URLEncoder.encode(term, "UTF-8")))
                .timeout(Duration.ofSeconds(4)).GET().build();
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            return response.statusCode() == 200 ? parseTopDefinition(response.body()) : null;
        } catch (Exception e) {
            return null;
        }
    }

    /** Picks the entry with the most thumbs up (the first on a tie) from the define response, cleaned up. */
    static String parseTopDefinition(String json) {
        Matcher m = DEFINITION_FIELD.matcher(json);
        String best = null;
        long bestUp = -1;
        while (m.find()) {
            long up = Long.parseLong(m.group(2));
            String text = cleanDefinition(unescapeJson(m.group(1)));
            if (!text.isEmpty() && up > bestUp) {
                best = text;
                bestUp = up;
            }
        }
        return best;
    }

    /** Drops Urban Dictionary's [link] brackets, collapses whitespace and caps the length. */
    static String cleanDefinition(String raw) {
        return capText(raw.replaceAll("\\[([^\\]]*)\\]", "$1").replaceAll("\\s+", " ").trim(), MAX_DEFINITION_CHARS);
    }

    /** Caps the text at `max` characters, cutting at a word boundary and adding an ellipsis. */
    static String capText(String text, int max) {
        if (text.length() <= max) return text;
        String cut = text.substring(0, max);
        int space = cut.lastIndexOf(' ');
        return cut.substring(0, Math.max(space, max / 2)).stripTrailing() + "\u2026";
    }

    private static String unescapeJson(String s) {
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c != '\\' || i + 1 >= s.length()) {
                out.append(c);
                continue;
            }
            char n = s.charAt(++i);
            switch (n) {
                case 'n': out.append('\n'); break;
                case 'r': out.append('\r'); break;
                case 't': out.append('\t'); break;
                case 'b': out.append('\b'); break;
                case 'f': out.append('\f'); break;
                case 'u':
                    if (i + 4 < s.length()) {
                        out.append((char) Integer.parseInt(s.substring(i + 1, i + 5), 16));
                        i += 4;
                    }
                    break;
                default: out.append(n); // \" \\ \/
            }
        }
        return out.toString();
    }

    private void refresh() {
        wordLabel.setText(formatDisplay());
        statusLabel.setForeground(new Color(180, 180, 200));
        statusLabel.setText(" ");
        if (guessed.isEmpty()) {
            guessedLabel.setText(" ");
        } else {
            StringBuilder sb = new StringBuilder("Guessed: ");
            guessed.stream().sorted().forEach(c -> sb.append(Character.toUpperCase(c)).append(' '));
            guessedLabel.setText(sb.toString().trim());
        }
        canvas.setStage(wrongGuesses);
        canvas.repaint();
        hintButton.setEnabled(canHint());
    }

    private boolean isWordSolved() {
        for (char c : display) if (c == '_') return false;
        return true;
    }

    private String formatDisplay() {
        StringBuilder sb = new StringBuilder();
        for (char c : display) sb.append(c == '_' ? '_' : c).append(' ');
        return sb.toString().trim();
    }

    private JLabel styledLabel(String text, int size, int style) {
        JLabel lbl = new JLabel(text);
        lbl.setFont(new Font("Monospaced", style, size));
        return lbl;
    }

    private void styleButton(JButton btn, Color bg) {
        btn.setBackground(bg);
        btn.setForeground(Color.WHITE);
        btn.setFocusPainted(false);
        btn.setBorderPainted(false);
        btn.setFont(new Font("SansSerif", Font.BOLD, 13));
        btn.setCursor(Cursor.getPredefinedCursor(Cursor.HAND_CURSOR));
    }

    // ---- Canvas ----

    static class HangmanCanvas extends JPanel {
        private int stage = 0;

        HangmanCanvas() {
            setBackground(new Color(30, 30, 40));
        }

        void setStage(int s) { this.stage = s; }

        @Override
        protected void paintComponent(Graphics g) {
            super.paintComponent(g);
            Graphics2D g2 = (Graphics2D) g;
            g2.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            g2.setStroke(new BasicStroke(3, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND));
            g2.setColor(new Color(180, 160, 120));

            int w = getWidth(), h = getHeight();
            int ox = w / 2 - 10; // horizontal center of figure

            // Gallows
            g2.drawLine(20, h - 20, w - 20, h - 20);   // base
            g2.drawLine(50, h - 20, 50, 20);            // pole
            g2.drawLine(50, 20, ox, 20);                // top bar
            g2.drawLine(ox, 20, ox, 50);                // rope

            if (stage < 1) return;

            g2.setColor(new Color(220, 180, 140));

            // Head
            int headR = 18;
            g2.drawOval(ox - headR, 50, headR * 2, headR * 2);

            if (stage < 2) return;
            // Body
            g2.drawLine(ox, 50 + headR * 2, ox, 50 + headR * 2 + 50);

            if (stage < 3) return;
            // Left arm
            g2.drawLine(ox, 50 + headR * 2 + 15, ox - 25, 50 + headR * 2 + 40);

            if (stage < 4) return;
            // Right arm
            g2.drawLine(ox, 50 + headR * 2 + 15, ox + 25, 50 + headR * 2 + 40);

            if (stage < 5) return;
            // Left leg
            g2.drawLine(ox, 50 + headR * 2 + 50, ox - 25, 50 + headR * 2 + 80);

            if (stage < 6) return;
            // Right leg
            g2.drawLine(ox, 50 + headR * 2 + 50, ox + 25, 50 + headR * 2 + 80);
        }
    }

    public static void main(String[] args) {
        SwingUtilities.invokeLater(() -> new Hangman().setVisible(true));
    }
}
