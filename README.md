# Exilence CE Pricing Rework

Exilence CE Pricing Rework is an independently maintained fork of the archived [Exilence CE Legacy](https://github.com/exilence-ce/exilence-ce-legacy) project, with its own releases.

The app tracks the value of your Path of Exile stash and inventory over time. This fork updates item pricing and adds features such as manual prices, trade searches for unpriced items, and net worth charts in Divine Orbs. See [Acknowledgements](#acknowledgements) for the original project and developer credits.

![Preview image](https://i.imgur.com/IfyINev.png)

## Contents

- [Download](#download)
- [Changelog](CHANGELOG.md)
- [Platform](#platform)
- [Contributing with development](#contributing-with-development)
- [Upstream community](#upstream-community)
- [Acknowledgements](#acknowledgements)
- [License](#license)

## Download

See the [Exilence CE Pricing Rework releases](https://github.com/Daniel-Tenzler/exilence-ce-legacy-pricing/releases).

The pricing fork uses its own install location and settings. The legacy Path of Exile login service still sends `exilence://` links to one app per desktop. If Exilence CE Legacy already handles those links, use Windows Sandbox or a separate virtual machine to sign in to the pricing fork.

## Platform

Currently runs with:

- Electron 45
- React 17.0.1
- mobx 6.0.1
- Vite 8 and TypeScript 5.9
- **Node.js 24 LTS** (Node.js 22.13+ also works)
- **npm 10+**

## Contributing with development

See the [coding guidelines](CONTRIBUTING.md#coding-guidelines) and submit changes to [this fork](https://github.com/Daniel-Tenzler/exilence-ce-legacy-pricing/pulls).

---
**Prerequisite for building LINUX**

Set up the protocol handler in an environment where the original Exilence is not installed:

1. Create `~/.local/share/applications/io.github.danieltenzler.exilence-ce-legacy-pricing.desktop` with:

```bash
[Desktop Entry]
Name=Exilence CE Pricing Rework
Exec="/absolute/path/to/Exilence-CE-Pricing-X.Y.Z.AppImage" %u
Icon=<ABSOLUTE PATH TO ExilenceCE>/ExilenceCEApp/public/icon.ico
Terminal=false
Type=Application
MimeType=x-scheme-handler/exilence;
```

2. Run:
- `update-mime-database ~/.local/share/mime`
- `update-desktop-database ~/.local/share/applications`
- `xdg-mime default io.github.danieltenzler.exilence-ce-legacy-pricing.desktop x-scheme-handler/exilence`
---

Run the following to get started with the client:
```
npm ci
npm test
npm run smoke-build-linux (build for linux)
npm run smoke-build-mac (build for macOS)
npm run smoke-build-win (build for windows)
```
These create the AppImage the .desktop file points to.

Other build options:
```
npm start (to serve the project)
npm run build (optional, to build the installer for production) 
---
npm run release (optional, to build the installer for production and release)
```

## Upstream community

The original Exilence CE project’s [Discord](https://discord.gg/2T3WXBgjaM) and [Ko-fi](https://ko-fi.com/ExilenceCE) belong to the upstream community.

## Acknowledgements

- [Exilence CE Legacy](https://github.com/exilence-ce/exilence-ce-legacy), formerly Exilence Next, by the Exilence CE team. Thanks to CojL, Umocrajen, Ailuro, and the other upstream contributors. See the [original credits](https://github.com/exilence-ce/exilence-ce-legacy/blob/master/CREDITS.md).
- [poe.ninja](https://poe.ninja) for the market data used to calculate item values.
- [Apache ECharts](https://echarts.apache.org/) for the history charts, licensed under [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0).

## License

Exilence CE Pricing Rework is a modified version of Exilence CE Legacy. The upstream project and this fork are licensed under [Creative Commons Attribution-NonCommercial 3.0 Unported (CC BY-NC 3.0)](https://creativecommons.org/licenses/by-nc/3.0/).
