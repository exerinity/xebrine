const { app, Menu, Tray, nativeImage } = require("electron");

const control_channel = "xebrine:control";

const VOLUME_PRESETS = [
  { label: "0%", level: 0 },
  { label: "25%", level: 0.25 },
  { label: "50%", level: 0.5 },
  { label: "75%", level: 0.75 },
  { label: "100%", level: 1 },
  { label: "125%", level: 1.25 },
  { label: "150%", level: 1.5 },
];

function truncate(text, max = 48) {
  if (!text) return "";
  return text.length <= max ? text : `${text.slice(0, max - 1)}...`;
}

function is_middle_click(event) {
  if (event?.button === "middle") return true;
  const modifiers = event?.modifiers;
  return Array.isArray(modifiers) && modifiers.includes("middlebuttondown");
}

class xebrine_tray {
  constructor(window, icon_path) {
    this.window = window;
    this.icon_path = icon_path;
    this.tray = null;
    this.state = null;
    this.menu_signature = null;
    this.context_menu = null;
  }

  set_image(data_url) {
    if (!this.tray || typeof data_url !== "string") return;
    let image = nativeImage.createFromDataURL(data_url);
    if (image.isEmpty()) return;
    const { width, height } = image.getSize();
    if (width > 24 || height > 24) image = image.resize({ width: 22, height: 22 });
    this.tray.setImage(image);
  }

  initialize() {
    if (!this.icon_path) return;
    try {
      let image = nativeImage.createFromPath(this.icon_path);
      if (image.isEmpty()) return;
      const { width, height } = image.getSize();
      if (width > 24 || height > 24) image = image.resize({ width: 22, height: 22 });
      this.tray = new Tray(image);
      this.tray.setToolTip("Xebrine");
      this.bind_tray_clicks();
      this.rebuild_menu();
    } catch (error) {
      console.warn("tray:", error?.message ?? error);
    }
  }

  send(control, payload) {
    if (!this.window || this.window.isDestroyed()) return;
    this.window.webContents.send(control_channel, control, payload);
  }

  show_window() {
    if (!this.window || this.window.isDestroyed()) return;
    if (this.window.isMinimized()) this.window.restore();
    this.window.show();
    this.window.focus();
  }

  toggle_playback() {
    if (!this.state?.trackId) return;
    const playing = this.state.status === "playing";
    this.send(playing ? "pause" : "play");
  }

  bind_tray_clicks() {
    if (!this.tray) return;
    this.tray.on("click", (event) => {
      if (is_middle_click(event)) {
        this.toggle_playback();
        return;
      }
      this.show_window();
    });
    this.tray.on("middle-click", () => this.toggle_playback());
    this.tray.on("right-click", () => {
      if (this.context_menu) this.tray.popUpContextMenu(this.context_menu);
    });
  }

  now_playing_label() {
    const state = this.state;
    if (!state?.trackId) return "Playback stopped";
    const title = state.title?.trim() || "Unknown track";
    const artist = state.artist?.trim();
    if (artist) return truncate(`${title} by ${artist}`);
    return truncate(title);
  }

  menu_signature_for(state) {
    if (!state) return "idle";
    return `${state.trackId ?? ""}|${state.status}|${state.canGoNext}|${state.canGoPrevious}`;
  }

  update_state(state) {
    if (!this.tray) return;
    const signature = this.menu_signature_for(state);
    this.state = state;
    if (signature !== this.menu_signature) {
      this.menu_signature = signature;
      this.rebuild_menu();
    }
    this.tray.setToolTip(this.now_playing_label() || "Xebrine");
  }

  rebuild_menu() {
    if (!this.tray) return;
    const playing = this.state?.status === "playing";
    const has_track = Boolean(this.state?.trackId);
    const template = [
      { label: this.now_playing_label(), enabled: false },
      { type: "separator" },
      {
        label: playing ? "Pause" : "Play",
        enabled: has_track,
        click: () => this.send(playing ? "pause" : "play"),
      },
      {
        label: "Previous",
        enabled: Boolean(this.state?.canGoPrevious),
        click: () => this.send("previous"),
      },
      {
        label: "Next",
        enabled: Boolean(this.state?.canGoNext),
        click: () => this.send("next"),
      },
      {
        label: "Volume",
        submenu: VOLUME_PRESETS.map(({ label, level }) => ({
          label,
          click: () => this.send("volume", level),
        })),
      },
      { type: "separator" },
      { label: "Show Xebrine", click: () => this.show_window() },
      { label: "Quit", click: () => app.quit() },
    ];
    this.context_menu = Menu.buildFromTemplate(template);
    if (process.platform === "win32") this.tray.setContextMenu(null);
    else this.tray.setContextMenu(this.context_menu);
  }

  destroy() {
    if (this.tray) {
      this.tray.destroy();
      this.tray = null;
    }
    this.window = null;
    this.state = null;
    this.menu_signature = null;
    this.context_menu = null;
  }
}

module.exports = { xebrine_tray };