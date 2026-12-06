Exilence CE
[![Become a Ko-fi](https://shields.io/badge/ko--fi-Buy_me_a_coffee-ff5f5f?logo=ko-fi&style=for-the-badgeKo-fi)](https://ko-fi.com/ExilenceCE)
===
Exilence CE (previously Exilence Next) is a desktop application that helps you calculate how valuable your character, inventory and stash tabs are. The data is broken down and summarized over time, to see how much you earn on an hourly basis. To add to this, you can also group up with friends directly within the app to see your combined net worth.

The app is a successor to our old application named Exilence, previously known as ExileParty.

![Preview image](https://i.imgur.com/IfyINev.png)

## Contents

- [Download](#download)
- [Changelog](https://github.com/exilence-ce/exilence-ce/blob/master/CHANGELOG.md)
- [Platform](#platform)
- [Contributing with development](#contributing-with-development)
- [Contact us](#contact-us)
- [Supporting us](#supporting-us)
- [Acknowledgements](#acknowledgements)
- [License](#license)

## Download

See the [Exilence CE Pricing releases](https://github.com/Daniel-Tenzler/exilence-ce-legacy-pricing/releases).

The pricing fork uses its own install location and settings. The legacy Path of Exile login service still sends `exilence://` links to one app per desktop. If the original Exilence already handles those links, use Windows Sandbox or a separate virtual machine to sign in to the pricing fork.

## Platform

Currently runs with:

- Electron 45
- React 17.0.1
- mobx 6.0.1
- Vite 8 and TypeScript 5.9
- **Node.js 24 LTS** (Node.js 22.13+ also works)
- **npm 10+**

## Contributing with development

Before submitting a PR, please see our [contributing guidelines](https://github.com/exilence-ce/exilence-ce/blob/master/CONTRIBUTING.md).

---
**Prerequisite for building LINUX**

Set up the protocol handler in an environment where the original Exilence is not installed:

1. Create `~/.local/share/applications/io.github.danieltenzler.exilence-ce-legacy-pricing.desktop` with:

```bash
[Desktop Entry]
Name=Exilence CE Pricing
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

## Contact us

Communicate with us at our Discord https://discord.gg/2T3WXBgjaM

Report bugs at https://github.com/exilence-ce/exilence-ce/issues

## Supporting us

If you feel like chiming in with something, here's our Ko-fi: https://ko-fi.com/ExilenceCE

## Acknowledgements

- https://poe.ninja for providing a great API, which lets us calculate net worth of players

## License

This work is licensed under the Creative Commons Attribution-NonCommercial 3.0 Unported License. To view a copy of this license, visit http://creativecommons.org/licenses/by-nc/3.0/ or send a letter to Creative Commons, PO Box 1866, Mountain View, CA 94042, USA.
