(function (global) {
  "use strict";

  const { PermissionDeniedEngine } = global.WrathTerminal || {};

  class MacTerminalController {
    constructor(engine) {
      this.engine = engine;

      this.windowEl = document.getElementById("terminal-window");
      this.titlebarEl = document.getElementById("titlebar");
      this.titleTextEl = document.getElementById("titlebar-text");
      this.viewportEl = document.getElementById("terminal-viewport");
      this.outputEl = document.getElementById("terminal-output");
      this.promptLineEl = document.getElementById("terminal-prompt-line");
      this.promptEl = document.getElementById("term-prompt");
      this.inputBeforeEl = document.getElementById("term-input-before");
      this.cursorEl = document.getElementById("term-cursor");
      this.inputAfterEl = document.getElementById("term-input-after");
      this.hiddenInputEl = document.getElementById("terminal-input");
      this.measureEl = document.getElementById("term-char-measure");
      this.resizeHandleEl = document.getElementById("resize-handle");
      this.dockLauncherEl = document.getElementById("dock-launcher");

      this.btnClose = document.getElementById("btn-close");
      this.btnMinimize = document.getElementById("btn-minimize");
      this.btnZoom = document.getElementById("btn-zoom");

      this.baseTitle = this.engine.getBaseTitle();
      this.prompt = this.engine.getPrompt();
      this.history = [];
      this.historyIndex = -1;
      this.draftCommand = "";
      this.isBusy = false;
      this.isClosed = false;
      this.isMinimized = false;
      this.isZoomed = false;
      this.typingTimer = null;
      this.bellTimer = null;

      this.dragOffset = { x: 0, y: 0 };

      this.io = {
        println: (text, opts) => this.appendLine(text, opts),
        printStream: (text, opts) => this.streamLine(text, opts),
        clear: () => this.clearOutput(),
        setPrompt: (promptText) => this.setPrompt(promptText),
        setBaseTitle: (title) => {
          this.baseTitle = title;
          this.updateDimensionsTitle();
        },
        bell: () => this.triggerBell(),
      };
    }

    init() {
      this.setPrompt(this.prompt);
      this.bindInputEvents();
      this.bindWindowEvents();
      this.bindDragAndResize();
      this.bootSession();

      requestAnimationFrame(() => {
        this.updateDimensionsTitle();
        this.focusInput();
      });
    }

    async bootSession() {
      this.clearOutput();
      this.setBusy(true);
      try {
        await this.engine.onBoot(this.io);
      } finally {
        this.setBusy(false);
        this.renderInput();
        this.scrollToBottom();
      }
    }

    setPrompt(promptText) {
      this.prompt = promptText;
      this.promptEl.textContent = promptText;
    }

    setBusy(busy) {
      this.isBusy = busy;
      this.promptLineEl.classList.toggle("is-hidden", busy);
    }

    clearOutput() {
      this.outputEl.textContent = "";
    }

    appendLine(text, options) {
      const opts = options || {};
      const lineEl = document.createElement("div");
      lineEl.className = "term-line";
      if (opts.className) {
        lineEl.classList.add(opts.className);
      }
      lineEl.textContent = text;
      this.outputEl.appendChild(lineEl);
      this.scrollToBottom();
      return lineEl;
    }

    streamLine(text, options) {
      const opts = options || {};
      const delayMs = typeof opts.delayMs === "number" ? opts.delayMs : 16;
      const lineEl = this.appendLine("", opts);

      if (delayMs <= 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        lineEl.textContent = text;
        this.scrollToBottom();
        return Promise.resolve();
      }

      return new Promise((resolve) => {
        let index = 0;
        const step = () => {
          index += 1;
          lineEl.textContent = text.slice(0, index);
          this.scrollToBottom();
          if (index < text.length) {
            setTimeout(step, delayMs);
          } else {
            resolve();
          }
        };
        step();
      });
    }

    triggerBell() {
      this.windowEl.classList.remove("is-bell");
      void this.windowEl.offsetWidth;
      this.windowEl.classList.add("is-bell");
      clearTimeout(this.bellTimer);
      this.bellTimer = setTimeout(() => {
        this.windowEl.classList.remove("is-bell");
      }, 140);
    }

    scrollToBottom() {
      this.viewportEl.scrollTop = this.viewportEl.scrollHeight;
    }

    focusInput() {
      if (this.isClosed || this.isMinimized) return;
      this.hiddenInputEl.focus({ preventScroll: true });
      this.windowEl.classList.add("is-focused");
    }

    markTyping() {
      this.cursorEl.classList.add("is-typing");
      clearTimeout(this.typingTimer);
      this.typingTimer = setTimeout(() => {
        this.cursorEl.classList.remove("is-typing");
      }, 450);
    }

    renderInput() {
      const value = this.hiddenInputEl.value;
      const caret =
        typeof this.hiddenInputEl.selectionStart === "number"
          ? this.hiddenInputEl.selectionStart
          : value.length;

      const before = value.slice(0, caret);
      const rawUnderCursor = caret < value.length ? value[caret] : " ";
      const underCursor = rawUnderCursor === " " ? "\u00A0" : rawUnderCursor;
      const after = caret < value.length ? value.slice(caret + 1) : "";

      this.inputBeforeEl.textContent = before;
      this.cursorEl.textContent = underCursor;
      this.inputAfterEl.textContent = after;
      this.scrollToBottom();
    }

    setInputValue(value, caretPos) {
      this.hiddenInputEl.value = value;
      const pos = typeof caretPos === "number" ? caretPos : value.length;
      this.hiddenInputEl.setSelectionRange(pos, pos);
      this.renderInput();
    }

    async submitCommand() {
      if (this.isBusy) return;

      const rawValue = this.hiddenInputEl.value;
      this.appendLine(`${this.prompt}${rawValue}`);
      this.setInputValue("", 0);

      const trimmed = rawValue.trim();
      if (trimmed) {
        if (this.history[this.history.length - 1] !== rawValue) {
          this.history.push(rawValue);
        }
      }
      this.historyIndex = -1;
      this.draftCommand = "";

      if (!trimmed) {
        this.scrollToBottom();
        return;
      }

      this.setBusy(true);
      try {
        await this.engine.onCommand(rawValue, this.io);
      } finally {
        this.setBusy(false);
        this.renderInput();
        this.scrollToBottom();
        this.focusInput();
      }
    }

    navigateHistory(direction) {
      if (!this.history.length) {
        this.triggerBell();
        return;
      }

      if (direction === -1) {
        if (this.historyIndex === -1) {
          this.draftCommand = this.hiddenInputEl.value;
          this.historyIndex = this.history.length - 1;
        } else if (this.historyIndex > 0) {
          this.historyIndex -= 1;
        } else {
          this.triggerBell();
          return;
        }
        this.setInputValue(this.history[this.historyIndex]);
      } else if (direction === 1) {
        if (this.historyIndex === -1) {
          this.triggerBell();
          return;
        }
        if (this.historyIndex < this.history.length - 1) {
          this.historyIndex += 1;
          this.setInputValue(this.history[this.historyIndex]);
        } else {
          this.historyIndex = -1;
          this.setInputValue(this.draftCommand);
        }
      }
    }

    bindInputEvents() {
      this.hiddenInputEl.addEventListener("input", () => {
        this.historyIndex = -1;
        this.markTyping();
        this.renderInput();
      });

      this.hiddenInputEl.addEventListener("keydown", (event) => {
        if (this.isBusy) {
          event.preventDefault();
          return;
        }

        if (event.key === "Enter") {
          event.preventDefault();
          this.submitCommand();
          return;
        }

        if (event.key === "ArrowUp") {
          event.preventDefault();
          this.markTyping();
          this.navigateHistory(-1);
          return;
        }

        if (event.key === "ArrowDown") {
          event.preventDefault();
          this.markTyping();
          this.navigateHistory(1);
          return;
        }

        if (event.key === "Tab") {
          event.preventDefault();
          this.triggerBell();
          return;
        }

        if (event.ctrlKey && !event.metaKey && !event.altKey) {
          const key = event.key.toLowerCase();

          if (key === "c") {
            event.preventDefault();
            this.appendLine(`${this.prompt}${this.hiddenInputEl.value}^C`);
            this.historyIndex = -1;
            this.draftCommand = "";
            this.setInputValue("", 0);
            return;
          }

          if (key === "u") {
            event.preventDefault();
            const pos = this.hiddenInputEl.selectionStart || 0;
            const after = this.hiddenInputEl.value.slice(pos);
            this.setInputValue(after, 0);
            this.markTyping();
            return;
          }

          if (key === "w") {
            event.preventDefault();
            const pos = this.hiddenInputEl.selectionStart || 0;
            const before = this.hiddenInputEl.value.slice(0, pos);
            const after = this.hiddenInputEl.value.slice(pos);
            const shortened = before.replace(/\S+\s*$/, "");
            this.setInputValue(shortened + after, shortened.length);
            this.markTyping();
            return;
          }

          if (key === "a") {
            event.preventDefault();
            this.hiddenInputEl.setSelectionRange(0, 0);
            this.markTyping();
            this.renderInput();
            return;
          }

          if (key === "e") {
            event.preventDefault();
            const len = this.hiddenInputEl.value.length;
            this.hiddenInputEl.setSelectionRange(len, len);
            this.markTyping();
            this.renderInput();
            return;
          }

          if (key === "l") {
            event.preventDefault();
            this.triggerBell();
            return;
          }
        }

        requestAnimationFrame(() => {
          this.markTyping();
          this.renderInput();
        });
      });

      this.hiddenInputEl.addEventListener("keyup", () => this.renderInput());

      this.hiddenInputEl.addEventListener("focus", () => {
        this.windowEl.classList.add("is-focused");
        this.renderInput();
      });

      this.hiddenInputEl.addEventListener("blur", () => {
        this.windowEl.classList.remove("is-focused");
      });

      // Click anywhere inside the terminal viewport to focus, unless selecting text
      this.viewportEl.addEventListener("mouseup", () => {
        const selection = window.getSelection();
        if (!selection || selection.isCollapsed) {
          this.focusInput();
        }
      });

      // Clicking outside the terminal blurs it like a real desktop window
      document.addEventListener("mousedown", (event) => {
        if (!this.windowEl.contains(event.target)) {
          this.hiddenInputEl.blur();
          this.windowEl.classList.remove("is-focused");
        }
      });

      // Allow typing immediately even if user clicked the window chrome
      document.addEventListener("keydown", (event) => {
        if (this.isClosed || this.isMinimized) return;
        if (document.activeElement === this.hiddenInputEl) return;
        if (event.metaKey || event.ctrlKey || event.altKey) return;
        if (event.key.length === 1 || event.key === "Enter" || event.key === "Backspace") {
          this.focusInput();
        }
      });
    }

    bindWindowEvents() {
      this.btnClose.addEventListener("click", (event) => {
        event.stopPropagation();
        this.isClosed = true;
        this.isMinimized = false;
        this.windowEl.classList.add("is-closed");
        this.windowEl.classList.remove("is-focused");
        this.hiddenInputEl.blur();
        this.dockLauncherEl.hidden = false;
      });

      this.btnMinimize.addEventListener("click", (event) => {
        event.stopPropagation();
        this.isMinimized = true;
        this.windowEl.classList.add("is-minimized");
        this.windowEl.classList.remove("is-focused");
        this.hiddenInputEl.blur();
        this.dockLauncherEl.hidden = false;
      });

      this.btnZoom.addEventListener("click", (event) => {
        event.stopPropagation();
        this.toggleZoom();
      });

      this.titlebarEl.addEventListener("dblclick", (event) => {
        if (event.target.closest(".traffic-lights")) return;
        this.toggleZoom();
      });

      this.dockLauncherEl.addEventListener("click", () => {
        const wasClosed = this.isClosed;
        this.isClosed = false;
        this.isMinimized = false;
        this.dockLauncherEl.hidden = true;
        this.windowEl.classList.remove("is-closed", "is-minimized");

        if (wasClosed) {
          this.history = [];
          this.historyIndex = -1;
          this.draftCommand = "";
          this.setInputValue("", 0);
          this.bootSession();
        }

        requestAnimationFrame(() => {
          this.updateDimensionsTitle();
          this.focusInput();
        });
      });

      window.addEventListener("resize", () => {
        this.clampDragOffset();
        this.updateDimensionsTitle();
      });

      if (typeof ResizeObserver !== "undefined") {
        const observer = new ResizeObserver(() => this.updateDimensionsTitle());
        observer.observe(this.viewportEl);
      }
    }

    toggleZoom() {
      this.isZoomed = !this.isZoomed;
      this.windowEl.classList.toggle("is-zoomed", this.isZoomed);
      this.btnZoom.setAttribute(
        "aria-label",
        this.isZoomed ? "Restore terminal size" : "Expand terminal"
      );
      requestAnimationFrame(() => {
        this.updateDimensionsTitle();
        this.focusInput();
      });
    }

    applyDragTransform() {
      this.windowEl.style.transform = `translate3d(${this.dragOffset.x}px, ${this.dragOffset.y}px, 0)`;
    }

    clampDragOffset() {
      if (this.isZoomed) return;
      const rect = this.windowEl.getBoundingClientRect();
      const maxX = Math.max(0, (window.innerWidth - rect.width) / 2 + rect.width * 0.35);
      const maxY = Math.max(0, (window.innerHeight - rect.height) / 2 - 12);
      this.dragOffset.x = Math.max(-maxX, Math.min(maxX, this.dragOffset.x));
      this.dragOffset.y = Math.max(-maxY, Math.min(maxY, this.dragOffset.y));
      this.applyDragTransform();
    }

    bindDragAndResize() {
      let dragState = null;

      this.titlebarEl.addEventListener("pointerdown", (event) => {
        if (event.button !== 0) return;
        if (event.target.closest(".traffic-lights")) return;
        if (this.isZoomed || window.innerWidth <= 640) return;

        this.focusInput();
        dragState = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          originX: this.dragOffset.x,
          originY: this.dragOffset.y,
        };
        this.windowEl.classList.add("is-dragging");
        this.titlebarEl.setPointerCapture(event.pointerId);
      });

      this.titlebarEl.addEventListener("pointermove", (event) => {
        if (!dragState || event.pointerId !== dragState.pointerId) return;
        this.dragOffset.x = dragState.originX + (event.clientX - dragState.startX);
        this.dragOffset.y = dragState.originY + (event.clientY - dragState.startY);
        this.clampDragOffset();
      });

      const endDrag = (event) => {
        if (!dragState || event.pointerId !== dragState.pointerId) return;
        dragState = null;
        this.windowEl.classList.remove("is-dragging");
      };
      this.titlebarEl.addEventListener("pointerup", endDrag);
      this.titlebarEl.addEventListener("pointercancel", endDrag);

      let resizeState = null;

      this.resizeHandleEl.addEventListener("pointerdown", (event) => {
        if (event.button !== 0 || this.isZoomed || window.innerWidth <= 640) return;
        event.preventDefault();
        const rect = this.windowEl.getBoundingClientRect();
        resizeState = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          startWidth: rect.width,
          startHeight: rect.height,
          originX: this.dragOffset.x,
          originY: this.dragOffset.y,
        };
        this.windowEl.classList.add("is-resizing");
        this.resizeHandleEl.setPointerCapture(event.pointerId);
      });

      this.resizeHandleEl.addEventListener("pointermove", (event) => {
        if (!resizeState || event.pointerId !== resizeState.pointerId) return;
        const maxWidth = window.innerWidth - 32;
        const maxHeight = window.innerHeight - 32;
        const nextWidth = Math.max(
          340,
          Math.min(maxWidth, resizeState.startWidth + (event.clientX - resizeState.startX))
        );
        const nextHeight = Math.max(
          220,
          Math.min(maxHeight, resizeState.startHeight + (event.clientY - resizeState.startY))
        );
        const dW = nextWidth - resizeState.startWidth;
        const dH = nextHeight - resizeState.startHeight;

        this.windowEl.style.width = `${Math.round(nextWidth)}px`;
        this.windowEl.style.height = `${Math.round(nextHeight)}px`;
        this.dragOffset.x = resizeState.originX + dW / 2;
        this.dragOffset.y = resizeState.originY + dH / 2;
        this.applyDragTransform();
        this.updateDimensionsTitle();
      });

      const endResize = (event) => {
        if (!resizeState || event.pointerId !== resizeState.pointerId) return;
        resizeState = null;
        this.windowEl.classList.remove("is-resizing");
      };
      this.resizeHandleEl.addEventListener("pointerup", endResize);
      this.resizeHandleEl.addEventListener("pointercancel", endResize);
    }

    updateDimensionsTitle() {
      const charRect = this.measureEl.getBoundingClientRect();
      if (!charRect.width || !charRect.height) return;

      const styles = getComputedStyle(this.viewportEl);
      const padX = parseFloat(styles.paddingLeft) + parseFloat(styles.paddingRight);
      const padY = parseFloat(styles.paddingTop) + parseFloat(styles.paddingBottom);
      const innerWidth = Math.max(0, this.viewportEl.clientWidth - padX);
      const innerHeight = Math.max(0, this.viewportEl.clientHeight - padY);

      const cols = Math.max(20, Math.floor(innerWidth / charRect.width));
      const rows = Math.max(5, Math.floor(innerHeight / charRect.height));

      this.titleTextEl.textContent = `${this.baseTitle} — ${cols}×${rows}`;
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    const engine = new PermissionDeniedEngine({
      user: "guest",
      host: "wrathofgeb",
      shell: "zsh",
      tty: "ttys000",
    });

    const terminal = new MacTerminalController(engine);
    terminal.init();

    // Expose instance for debugging or hot-swapping an Ink engine later
    global.WrathTerminal.instance = terminal;
  });
})(window);
