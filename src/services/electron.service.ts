const { webFrame, ipcRenderer, shell, BrowserWindow, clipboard } = window.require('electron');
const childProcess = window.require('child_process');
const fs = window.require('fs');
const log: typeof import('electron-log') = window.require('electron-log');

const { localSettings, appPath, appLocale } = ipcRenderer.sendSync('app-globals', '');

export const electronService = {
  BrowserWindow,
  ipcRenderer,
  webFrame,
  childProcess,
  fs,
  log,
  shell,
  appPath,
  appLocale,
  localSettings,
  clipboard,
};
