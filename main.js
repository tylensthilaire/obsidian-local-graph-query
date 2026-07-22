"use strict";

const { Plugin, PluginSettingTab, Setting, Notice, debounce } = require("obsidian");

const DEFAULT_SETTINGS = {
  propertyName: "graphQuery",
  defaultQuery: "",
  applyDelay: 150,
  applyOnLoad: true,
  showNoticeOnMissingLeaf: false,
};

module.exports = class LocalGraphQueryPlugin extends Plugin {
  async onload() {
    await this.loadSettings();

    // Debounced applier so rapid leaf/file changes don't thrash the engine.
    this.apply = debounce(
      () => this.applyToLocalGraphs(),
      Math.max(0, this.settings.applyDelay),
      true
    );

    this.registerEvent(this.app.workspace.on("file-open", () => this.apply()));
    this.registerEvent(this.app.workspace.on("active-leaf-change", () => this.apply()));
    this.registerEvent(this.app.workspace.on("layout-change", () => this.apply()));
    // Frontmatter can resolve after file-open; re-apply when the cache updates.
    this.registerEvent(
      this.app.metadataCache.on("changed", (file) => {
        const active = this.app.workspace.getActiveFile();
        if (active && file && file.path === active.path) this.apply();
      })
    );

    // Manual trigger, handy for testing or hotkeys.
    this.addCommand({
      id: "reapply-local-graph-query",
      name: "Re-apply query to local graph(s)",
      callback: () => this.applyToLocalGraphs(true),
    });

    this.addSettingTab(new LocalGraphQuerySettingTab(this.app, this));

    if (this.settings.applyOnLoad) {
      this.app.workspace.onLayoutReady(() => this.apply());
    }
  }

  // --- core -----------------------------------------------------------------

  resolveQueryForActiveFile() {
    const file = this.app.workspace.getActiveFile();
    let raw = "";

    if (file) {
      const fm = this.app.metadataCache.getFileCache(file)?.frontmatter;
      const val = fm ? fm[this.settings.propertyName] : undefined;
      if (Array.isArray(val)) raw = val.filter(Boolean).join(" ");
      else if (val != null) raw = String(val);
    }

    // Fall back to the vault default when the note has no query property.
    if (!raw || !raw.trim()) raw = this.settings.defaultQuery || "";

    return this.expandTokens(raw, file);
  }

  expandTokens(query, file) {
    if (!query) return "";
    const title = file ? file.basename : "";
    const path = file ? file.path : "";
    const name = file ? file.name : "";
    const folder = file && file.parent ? (file.parent.path === "/" ? "" : file.parent.path) : "";

    return query
      .replace(/\{\{\s*title\s*\}\}/gi, title)
      .replace(/\{\{\s*name\s*\}\}/gi, name)
      .replace(/\{\{\s*path\s*\}\}/gi, path)
      .replace(/\{\{\s*folder\s*\}\}/gi, folder);
  }

  applyToLocalGraphs(manual = false) {
    const leaves = this.app.workspace.getLeavesOfType("localgraph");
    if (!leaves.length) {
      if (manual && this.settings.showNoticeOnMissingLeaf) {
        new Notice("Local Graph Query: no local graph pane is open.");
      }
      return;
    }

    const query = this.resolveQueryForActiveFile();
    let applied = 0;
    for (const leaf of leaves) {
      if (this.applyQueryToView(leaf.view, query)) applied++;
    }

    if (manual) {
      new Notice(
        applied
          ? `Local Graph Query applied: "${query || "(empty)"}"`
          : "Local Graph Query: couldn't reach the graph engine."
      );
    }
  }

  // The local graph search box is not part of Obsidian's public API, so we
  // reach the engine defensively and try a few known access paths.
  applyQueryToView(view, query) {
    if (!view) return false;
    const engine = view.engine || view.dataEngine || (view.renderer && view.renderer.engine);
    if (!engine) return false;

    try {
      const search = engine.filterOptions && engine.filterOptions.search;
      if (search) {
        if (search.inputEl) search.inputEl.value = query;
        if (typeof search.setValue === "function") search.setValue(query);
      }

      if (typeof engine.updateSearch === "function") {
        engine.updateSearch();
        return true;
      }
      if (typeof engine.setOptions === "function") {
        engine.setOptions({ search: query });
        return true;
      }
      if (engine.options) {
        engine.options.search = query;
        if (typeof engine.render === "function") engine.render();
        return true;
      }
    } catch (e) {
      console.error("Local Graph Query: failed to apply query", e);
      return false;
    }
    return false;
  }

  // --- settings -------------------------------------------------------------

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
    if (this.apply) this.apply();
  }
};

class LocalGraphQuerySettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl)
      .setName("Query property name")
      .setDesc("Frontmatter property on a note whose value becomes the local graph filter.")
      .addText((t) =>
        t
          .setPlaceholder("graphQuery")
          .setValue(this.plugin.settings.propertyName)
          .onChange(async (v) => {
            this.plugin.settings.propertyName = (v || "graphQuery").trim();
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Vault default query")
      .setDesc("Used when the active note has no query property. Leave blank to clear the filter instead.")
      .addTextArea((t) =>
        t
          .setPlaceholder('e.g. -path:"Daily" -path:"Fleeting"')
          .setValue(this.plugin.settings.defaultQuery)
          .onChange(async (v) => {
            this.plugin.settings.defaultQuery = v;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Apply delay (ms)")
      .setDesc("Debounce before pushing the query after switching notes. Raise if the graph rebuilds too slowly.")
      .addText((t) =>
        t
          .setValue(String(this.plugin.settings.applyDelay))
          .onChange(async (v) => {
            const n = parseInt(v, 10);
            this.plugin.settings.applyDelay = isNaN(n) ? DEFAULT_SETTINGS.applyDelay : Math.max(0, n);
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Apply on startup")
      .setDesc("Push the query to any local graph open when Obsidian loads.")
      .addToggle((t) =>
        t.setValue(this.plugin.settings.applyOnLoad).onChange(async (v) => {
          this.plugin.settings.applyOnLoad = v;
          await this.plugin.saveSettings();
        })
      );

    const tips = containerEl.createEl("div", { cls: "setting-item-description" });
    tips.createEl("p", {
      text: "Templating tokens usable inside a query: {{title}}, {{name}}, {{path}}, {{folder}}.",
    });
    tips.createEl("p", {
      text: 'Example property value:  line:("{{title}}") OR path:"{{folder}}"',
    });
  }
}
