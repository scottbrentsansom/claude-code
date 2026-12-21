import java.awt.*;
import java.awt.event.*;
import java.util.*;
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

    // Game state
    private String word;
    private char[] display;
    private Set<Character> guessed;
    private int wrongGuesses;

    // UI components
    private HangmanCanvas canvas;
    private JLabel wordLabel;
    private JLabel statusLabel;
    private JLabel guessedLabel;
    private JButton[] letterButtons;
    private JButton newGameButton;

    public Hangman() {
        super("Hangman");
        buildUI();
        startNewGame();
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
        right.add(info, BorderLayout.NORTH);

        right.add(buildKeyboard(), BorderLayout.CENTER);

        newGameButton = new JButton("New Game");
        styleButton(newGameButton, new Color(70, 130, 180));
        newGameButton.addActionListener(e -> startNewGame());
        JPanel btnRow = new JPanel(new FlowLayout(FlowLayout.RIGHT, 0, 0));
        btnRow.setOpaque(false);
        btnRow.add(newGameButton);
        right.add(btnRow, BorderLayout.SOUTH);

        root.add(right, BorderLayout.CENTER);

        setContentPane(root);
        pack();
        setLocationRelativeTo(null);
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
        word = WORDS[new Random().nextInt(WORDS.length)];
        display = new char[word.length()];
        Arrays.fill(display, '_');
        guessed = new HashSet<>();
        wrongGuesses = 0;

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
    }

    private void refresh() {
        wordLabel.setText(formatDisplay());
        statusLabel.setForeground(new Color(180, 180, 200));
        statusLabel.setText("Wrong guesses: " + wrongGuesses + " / " + MAX_WRONG);
        if (guessed.isEmpty()) {
            guessedLabel.setText(" ");
        } else {
            StringBuilder sb = new StringBuilder("Guessed: ");
            guessed.stream().sorted().forEach(c -> sb.append(Character.toUpperCase(c)).append(' '));
            guessedLabel.setText(sb.toString().trim());
        }
        canvas.setStage(wrongGuesses);
        canvas.repaint();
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
