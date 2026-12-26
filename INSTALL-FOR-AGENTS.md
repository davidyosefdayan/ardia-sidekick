# Installing Sidekick for Ardia (for agents)

You are helping someone install a plugin for the Ardia browser on their own Mac. Do the steps in order. If one fails, stop and tell
them what you saw.

**Leave these to the person:**

- Turning the plugin on in Ardia. It gives the plugin access to their pages, so it's their decision. Don't edit Ardia's settings,
  `config.json` or `grants.json`, and don't click it for them.
- Signing in to Claude Code, and installing it if it's missing. Never ask for a password, code or key.

## 1. Check the Mac

```bash
uname -s
defaults read /Applications/Ardia.app/Contents/Info CFBundleShortVersionString
command -v claude
command -v git
```

- `uname -s` has to say `Darwin`. Windows and Linux aren't supported.
- Ardia has to be 0.2.53 or later. If it isn't there, ask where it is, or point to https://github.com/ardia-browser/ardia.
- No `claude`? Go on, and say so at the end: Sidekick shows a Set Up button. The official guide is
  https://code.claude.com/docs/en/setup.

## 2. Get the plugin

The folder has to be called exactly `ardia-sidekick`. First look whether it's there already:

```bash
ls -la ~/.config/ardia/plugins/ardia-sidekick
```

- **Not there:** clone it.

  ```bash
  mkdir -p ~/.config/ardia/plugins
  git clone https://github.com/xorqq/ardia-sidekick ~/.config/ardia/plugins/ardia-sidekick
  ```

- **There, and a clone of this repository:** update it.

  ```bash
  git -C ~/.config/ardia/plugins/ardia-sidekick pull --ff-only
  ```

- **There, but something else, or with changes of its own:** don't overwrite or delete it. Ask the person.

Nothing has to be built, and `npm` isn't needed.

## 3. Check it

```bash
grep '"version"' ~/.config/ardia/plugins/ardia-sidekick/plugin.json
```

If the `ardia` command exists, this checks the plugin without turning it on:

```bash
ardia plugins check ~/.config/ardia/plugins/ardia-sidekick
```

## 4. Hand over

Tell the person, in your own words:

1. Open Ardia, then Settings › Plugins, and turn on **Sidekick for Ardia**. Ardia will say "Full access", because the plugin
   starts Claude Code and reads the page they ask about. What it uses is listed in the README under "What it can reach".
2. Turn on **Command Line** in the same list if it's off. Sidekick needs it to scroll, press keys and match their theme.
3. Press ⌘E on any page and ask something.

If `claude` was missing, add that Sidekick's Set Up button shows how to get it, and that Ardia may need a restart afterwards.

## If something is off

- **It isn't in the list:** the folder has another name, or `plugin.json` isn't directly inside it.
- **⌘E does nothing:** it isn't turned on, or another plugin uses ⌘E.
- **"Claude Code isn't on this Mac yet", but it is:** quit Ardia and open it again. It looks for programs when it starts.
