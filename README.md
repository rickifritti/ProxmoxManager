<div align="center">

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/bilder/readme/schriftzug-dunkel.svg"><img src="docs/bilder/readme/schriftzug-hell.svg" width="260" alt="Undryx"></picture>

# Undryx Server

**A simple web interface for your Proxmox cluster at home.**<br>It shows whether everything is running and updates your containers, with a snapshot first.<br>Formerly ProxmoxManager

[![Tests](https://github.com/rickifritti/undryx-server/actions/workflows/tests.yml/badge.svg)](https://github.com/rickifritti/undryx-server/actions/workflows/tests.yml)
[![Components](https://github.com/rickifritti/undryx-server/actions/workflows/components.yml/badge.svg)](https://github.com/rickifritti/undryx-server/actions/workflows/components.yml)
[![Release](https://img.shields.io/github/v/release/rickifritti/undryx-server?include_prereleases&label=release)](https://github.com/rickifritti/undryx-server/releases)
[![License](https://img.shields.io/github/license/rickifritti/undryx-server)](https://github.com/rickifritti/undryx-server/blob/main/LICENSE)
[![GitHub Stars](https://img.shields.io/github/stars/rickifritti/undryx-server?style=flat)](https://github.com/rickifritti/undryx-server/stargazers)

**English** · [Deutsch](README.de.md)

### [▶ Try the demo](https://undryx.com/#try)

[Set up](#set-up) · [Phone](#on-your-phone) · [Guides](#read-more) · [Releases](https://github.com/rickifritti/undryx-server/releases)

<a href="https://undryx.com/#try"><img src="docs/bilder/readme/en/update.webp" alt="An update in fast motion: select two containers, snapshot, update, health check, done"></a>

</div>

## First the snapshot, then the update

Select what you want to update and press **Update now**. The containers are updated one after the other: check, back up, update, and verify that the service still runs.

If an update fails, **Roll back** restores the previous state. This works for [apps and for the packages of Debian and Ubuntu](docs/updates.md), separately or together.

<a href="docs/updates.md#profi-ansicht"><img src="docs/bilder/readme/en/cve.webp" alt="Vulnerabilities that an update of Grafana fixes, with their scores and the mark “Already exploited”"></a>

To see the vulnerabilities, turn on the [expert view](docs/updates.md#profi-ansicht) in the settings.

## Features

<p align="center">
  <a href="docs/ueberwachen.md#übersicht"><img src="docs/bilder/readme/en/kachel-uebersicht.webp" width="404" alt="Overview: four problems found, with updates, backups and storage at a glance"></a>
  <a href="docs/ueberwachen.md#backups"><img src="docs/bilder/readme/en/kachel-backups.webp" width="404" alt="Backups: 12 of 14 services backed up, with a timeline of the last two weeks"></a>
  <a href="docs/updates.md#zeitpläne"><img src="docs/bilder/readme/en/kachel-zeitplaene.webp" width="404" alt="Schedules: history of the last 12 weeks with every run and the next dates"></a>
  <a href="docs/ueberwachen.md#speicher"><img src="docs/bilder/readme/en/kachel-speicher.webp" width="404" alt="Storage: pve-2 is 88 percent full and will run out in about 6 weeks"></a>
</p>

**Also included:**

- **[Messages on your phone](docs/benachrichtigungen.md)** when a service goes down or a backup fails
- **[Tasks](docs/ueberwachen.md#aufgaben):** what Proxmox is doing right now and why something failed
- **[Network](docs/ueberwachen.md#netzwerk):** warns you when an IP is used more than once
- **[Search](docs/ueberwachen.md#suche)** with Cmd+K or Ctrl+K, for actions too: “restart jelly” restarts Jellyfin
- **Logs, snapshots and history** on the page of every service
- **[Security report](docs/ueberwachen.md#sicherheitsbericht)** of everything that is open, also as a PDF
- **[Two-factor sign-in](docs/installation.md#passwörter-und-log)** with any authenticator app, and a list of the devices that are signed in
- **Light and dark design**, the dark one in four colors
- **English and German**, chosen by your browser or in the settings

## On your phone

<p><img src="docs/bilder/readme/en/geraete.webp" alt="Undryx Server on the computer with the overview, and on the phone with the page of Jellyfin"></p>

1. Make your phone trust the certificate, then the browser no longer warns you. You find the steps in Undryx Server under “Settings” > “Fix the browser warning”.
2. Put Undryx Server on your home screen:
   - **iPhone:** in Safari, tap **Share**, then **Add to Home Screen**.
   - **Android:** in Chrome, tap **⋮**, then **Install and create shortcut**. Older versions call it **Add to Home screen**.
3. For messages, get the free app ntfy. You find the steps under “Settings” > “Notifications”.

## Set up

You need Proxmox VE 9 and a host with internet access. Undryx Server runs there in its own small container. On your devices you only open its address in the browser.

### 1. Install

In Proxmox, click a **host**, open “Shell” and paste this. In a cluster, any host will do:

```sh
bash -c "$(curl -fsSL https://github.com/rickifritti/undryx-server/releases/latest/download/install.sh)" -- https://github.com/rickifritti/undryx-server
```

Choose your language first. For the number of the container, just press Enter. Choose a root password with at least 8 characters. You will not see anything while you type it.

**Write down the password for Undryx Server at the end.** It is shown only this once.

### 2. Give it a fixed IP and start it

Click the new **container** `undryx-server`, then “Network” > `net0` > “Edit”:

| Field | Value |
|---|---|
| IPv4 | Static, a free IP, for example `192.168.1.50/24` |
| Gateway | IP of your router, for example `192.168.1.1` |
| VLAN Tag | empty, or the number of your VLAN |

Then **start** the container.

### 3. Sign in

After about a minute, open the IP in your browser, in this example `https://192.168.1.50`. The name is `admin`, and you wrote down the password.

The person icon at the top right opens your account. There you can change the password and turn on two-factor sign-in.

The warning about the certificate is normal, you can accept it. To get rid of it, see “Settings” > “Fix the browser warning” in Undryx Server.

### 4. Set up the Update Agent

The overview and the controls already work without it. For updates and the logs of the containers, every host needs this small program.

Open “Settings” > “Update Agent”. There you find the finished commands for every host of your cluster, you only copy them. Above each one it says where it belongs. Installing can take up to 3 minutes without showing anything.

Several hosts, VLANs or an error message? See [Installation](docs/installation.md) and [Update Agent](docs/update-agent.md).

## What it can update

| | Does it work? |
|---|---|
| **Apps in containers (LXC)** | Yes, if the container comes from the [Community Scripts](https://community-scripts.org) |
| **Debian and Ubuntu in containers** | Yes, in all of them |
| **Proxmox hosts** | You see what is waiting. You have to update them yourself |
| **VMs** | No |

> [!TIP]
> Test updates on an unimportant container first to get to know the process.

## New versions

When there is a new version, the start page tells you. “Update now” shows what is new and lets you start it. If the new version does not start, the old one is restored.

Every release is signed with a key that is not on GitHub. The app only installs new versions with a valid signature.

The container of Undryx Server needs updates for Debian too. “Updates” > “OS” shows how many are waiting and the command for them. You install them [yourself](docs/updates.md#container-von-undryx-server).

## Built with AI

Almost all of the code is written by an AI, Claude Code from Anthropic. I decide what gets built, and the app runs on my own Proxmox cluster.

The Update Agent runs as root on your host. That is why it is tightly limited, and every release is checked:

- **Fixed jobs:** The agent only knows [four jobs](docs/update-agent.md). It does not accept any other commands.
- **Only for the app:** It only answers the app's IP, only with a token and only over an encrypted connection.
- **Tests:** GitHub runs the tests before it builds a release. If one fails, there is no release.
- **Signature:** Updates of the app and the agent are only installed with a valid signature. The very first installation is not covered by this yet.
- **Third-party components:** GitHub checks them for known vulnerabilities every week.

There has been no independent audit so far. The code is open for anyone to review. Found a vulnerability? [Report it privately](SECURITY.md).

The overview and the controls also work without the agent, so you can start without it.

## Read more

Apart from the page on security, the guides are only in German so far. The app itself speaks English.

| Page | Content |
|---|---|
| [Monitoring](docs/ueberwachen.md) | Overview, services, backups, tasks, storage, network, search |
| [Updates](docs/updates.md) | Apps, OS, schedules, backing up and rolling back |
| [Notifications](docs/benachrichtigungen.md) | Setup on the phone, what to choose, help if no push arrives |
| [Update Agent](docs/update-agent.md) | Set up, update, token, by hand, remove |
| [Installation](docs/installation.md) | Certificate, passwords, two-factor sign-in, API key, error messages, remove |
| [Security](docs/security.md), in English | Architecture, permissions, what can happen, hardening, backup, emergency |
| [Development](docs/entwicklung.md) | Demo without Proxmox, tests, state of the project |
| [Changes](CHANGELOG.md) | What is new in which version |

<details>
<summary><b>Known limits</b></summary>

- Undryx Server does not update VMs or the Proxmox hosts themselves.
- Containers with a folder from the host cannot have a snapshot. Use a backup there, which can only be restored in Proxmox.
- Rolling back deletes everything that was added since the update, and only works for the latest update.
- The IP of VMs is not visible.
- If the host with Undryx Server or your internet goes down, no message arrives.

</details>

The pictures show the real app with made-up data from the demo.

## License

Copyright (C) 2026 rickifritti. Undryx Server is licensed under the [GNU AGPL, version 3](LICENSE) (AGPL-3.0-only). You may use, change and pass it on. If you pass on a changed version or let others use it over a network, you have to offer them its source code under the same license.

Versions up to and including v1.4.2 were published under the MIT license, and it still applies to them.

The logos of the apps belong to their projects and only show which app a service is. Their shapes come from [Simple Icons](https://simpleicons.org). The logos of [Forgejo](https://codeberg.org/forgejo/meta/src/branch/readme/branding/README.md#logo), made by Caesar Schinas, and [Jellyfin](https://github.com/jellyfin/jellyfin-ux) are licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
