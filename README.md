# Local Graph Query

An Obsidian plugin that drives the **local graph** filter from a property on the active note. Give a note a `graphQuery` property, and whenever that note is active its value is pushed straight into the local graph's search filter. Switch notes, and the filter follows.

## What it does

- Reads a frontmatter property (default `graphQuery`) from the active note and applies its value as the local graph filter.
- **Vault-default fallback:** if a note has no query property, it applies a default query you set in settings (or clears the filter if you leave that blank).
- **Replace behaviour:** the property is the single source of truth for the filter box.
- **Templating tokens** expand live against the active note, so one shared value can behave differently per note:
  - `{{title}}` — note basename
  - `{{name}}` — full file name
  - `{{path}}` — full vault path
  - `{{folder}}` — parent folder path
- Command: **"Re-apply query to local graph(s)"** for manual or hotkey use.

### Example

Add this to a note's frontmatter:

```yaml
---
graphQuery: tag:#project -path:"Archive"
---
```

Open the note with a local graph pane visible, and the graph filters to project-tagged notes outside `Archive`.

A self-referential example using a token:

```yaml
---
graphQuery: line:("{{title}}")
---
```

## Install (manual)

This plugin is not in the community store. To install:

1. Copy `main.js` and `manifest.json` into `<your-vault>/.obsidian/plugins/local-graph-query/`.
2. In Obsidian, go to **Settings → Community plugins**, reload, and enable **Local Graph Query**.

## Settings

- **Query property name** — the frontmatter key to read (default `graphQuery`).
- **Vault default query** — used when the active note has no query property.
- **Apply delay (ms)** — debounce before pushing the query after switching notes.
- **Apply on startup** — push the query to any local graph open when Obsidian loads.

## ⚠️ Important: AI-generated & uses undocumented APIs

This plugin was **fully AI-generated**. It works by reaching into the local graph view's internal search engine, which is **not part of Obsidian's public API**. That means an Obsidian update could rename or move something at any time and quietly break the filtering (nothing else should break — the filter would just stop updating). The code tries several fallback access paths to reduce this risk, but it cannot be eliminated.

I'll keep updating this for as long as it's useful to me, but **I'm not committing to maintaining it** and I won't be publishing it officially. I'm putting it here in the hope that it reaches someone who finds it useful — and ideally someone who wants to take it on and commit to maintaining it properly. If that's you, please feel free to fork it and run with it.

## License

Licensed under the [Artistic License 2.0](https://perlfoundation.org/artistic-license-20.html).
