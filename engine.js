(function (global) {
  "use strict";

  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const MONTHS = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];

  function pad2(value) {
    return String(value).padStart(2, "0");
  }

  /**
   * Formats a Date like macOS Terminal's login banner:
   * e.g. "Thu Dec 31 00:54:20" or "Fri Jan  1 09:05:12"
   */
  function formatMacLoginDate(date) {
    const dayName = DAYS[date.getDay()];
    const monthName = MONTHS[date.getMonth()];
    const dayOfMonth = String(date.getDate()).padStart(2, " ");
    const time = `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
    return `${dayName} ${monthName} ${dayOfMonth} ${time}`;
  }

  /**
   * Extracts the first shell-like command token from user input,
   * matching how zsh reports the failing command name.
   */
  function extractCommandToken(rawInput) {
    const trimmed = rawInput.trim();
    if (!trimmed) return "";

    const match = trimmed.match(/^(?:"([^"]+)"|'([^']+)'|(\S+))/);
    const token = match ? (match[1] ?? match[2] ?? match[3] ?? trimmed) : trimmed;
    if (token.length > 64) {
      return token.slice(0, 61) + "...";
    }
    return token;
  }

  /**
   * Default misdirect engine for wrathofgeb.com.
   *
   * Engine interface (shared with any future Ink story engine):
   *   - getBaseTitle(): string
   *   - getPrompt(): string
   *   - onBoot(io): void | Promise<void>
   *   - onCommand(rawInput, io): void | Promise<void>
   *
   * `io` provides:
   *   - println(text, { className }?)
   *   - printStream(text, { delayMs, className }?)
   *   - clear()
   *   - setPrompt(promptText)
   *   - setBaseTitle(title)
   *   - bell()
   */
  class PermissionDeniedEngine {
    constructor(options) {
      const opts = options || {};
      this.user = opts.user || "guest";
      this.host = opts.host || "wrathofgeb";
      this.shell = opts.shell || "zsh";
      this.tty = opts.tty || "ttys000";
    }

    getBaseTitle() {
      return `${this.user}@${this.host} — -${this.shell}`;
    }

    getPrompt() {
      return `${this.user}@${this.host} ~ % `;
    }

    onBoot(io) {
      const loginStamp = formatMacLoginDate(new Date());
      io.println(`Last login: ${loginStamp} on ${this.tty}`, {
        className: "term-line--dim",
      });
    }

    onCommand(rawInput, io) {
      const token = extractCommandToken(rawInput);
      if (!token) {
        return;
      }
      io.println(`${this.shell}: permission denied: ${token}`);
    }
  }

  /*
   * Future Ink (inkjs) story engine sketch:
   *
   * class InkStoryEngine {
   *   constructor(storyJson) {
   *     this.story = new inkjs.Story(storyJson);
   *   }
   *   getBaseTitle() { return "wrathofgeb — ink"; }
   *   getPrompt() { return "> "; }
   *   async onBoot(io) { await this.continueStory(io); }
   *   async onCommand(rawInput, io) {
   *     const choiceIndex = parseInt(rawInput.trim(), 10) - 1;
   *     if (Number.isNaN(choiceIndex) || !this.story.currentChoices[choiceIndex]) {
   *       io.println("Invalid choice.");
   *       return;
   *     }
   *     this.story.ChooseChoiceIndex(choiceIndex);
   *     await this.continueStory(io);
   *   }
   *   async continueStory(io) {
   *     while (this.story.canContinue) {
   *       await io.printStream(this.story.Continue().trimEnd());
   *     }
   *     this.story.currentChoices.forEach((choice, i) => {
   *       io.println(`  [${i + 1}] ${choice.text}`);
   *     });
   *   }
   * }
   */

  global.WrathTerminal = global.WrathTerminal || {};
  global.WrathTerminal.PermissionDeniedEngine = PermissionDeniedEngine;
})(window);
