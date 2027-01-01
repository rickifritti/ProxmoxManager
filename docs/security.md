# Security

**English** · [Deutsch](sicherheit.md)

This page describes how Undryx Server is built, what it is allowed to do, what can happen in the worst case and how you harden it. As of v1.4.1.

Undryx Server is a hobby project. There has been no independent audit so far. Found a vulnerability? [Report it privately](../SECURITY.md).

The other guides linked here are only in German so far.

- [The short version](#the-short-version)
- [Architecture](#architecture)
- [Permissions](#permissions)
- [What can happen](#what-can-happen)
- [Hardening](#hardening)
- [Backup and restore](#backup-and-restore)
- [In an emergency](#in-an-emergency)
- [Releases and updates](#releases-and-updates)

## The short version

1. **Never expose the app to the internet.** Use a VPN when you are away from home.
2. **Turn on two-factor sign-in.** Every login has full access to the app.
3. **Treat backups of the container like a password.** The keys are in them.
4. **The Update Agent runs as root on the host.** It is optional. The overview and starting and stopping work without it.

## Architecture

```mermaid
flowchart LR
    B["Your browser"]
    N["Internet<br>GitHub, ntfy and others"]
    subgraph C["Container undryx-server"]
        A["App<br>without root privileges"]
    end
    subgraph H["Every Proxmox host"]
        P["Proxmox API"]
        U["Update Agent<br>root, optional"]
        G["Your containers"]
    end
    B -- "Port 443<br>password, second factor" --> A
    A -- "Port 8006<br>API key" --> P
    A -- "Port 8010<br>token of this host" --> U
    U -- "fixed commands" --> G
    A -- "HTTPS" --> N
```

All connections of the app are encrypted. The only exception is an ntfy server of your own if you enter it without HTTPS. For Proxmox and the agent, the app always checks the certificate as well. There is no switch to turn this off.

| Part | How it is limited |
|---|---|
| Container | Unprivileged. SSH is off. Only port 443 is open to the outside, see [Hardening of the container](#hardening-of-the-container) |
| App | Runs as its own user without root privileges. It cannot change its own code or the system files |
| Access to Proxmox | Its own API key with few privileges. Proxmox itself enforces these limits |
| Update Agent | Root. Its own program sets the limits, not Proxmox. It only answers the IP of the app, and only with a token |

### Hardening of the container

**The app** is more strongly isolated since v1.4.1. If it were taken over through a vulnerability, an attacker would have as little room as possible:

- It cannot start any other programs.
- It only reads its own files and the list of installed packages. It can only write to its data folder.
- It has no access to devices, kernel settings and rare system calls.
- If it crashes, no memory dump with secrets is stored on the disk.

What it needs to work stays open: its keys, its database and the network.

**The system:** The mail server, cron and jobs without use are turned off, packages from Debian come over `https`, and the container forwards nothing for others and refuses redirects from the network. The console signs out after 15 minutes without input. If you turn on SSH, signing in only works with a key. This applies to containers created with v1.4.1 or later. You change an older one with the command `undryx-tidy` in its console. It shows first what it would change, and leaves the settings of SSH as they are.

**Left out on purpose:** a firewall in the container. Only the app itself can be reached from outside anyway.

### Sign-in

- **Password:** at least 12 characters, very common ones are refused. Only a hash (scrypt) is stored.
- **Lockout:** After 5 wrong attempts, the address is locked for 15 minutes. Wrong codes for the second factor also count for the user.
- **Sign-out:** after 7 days without use, after 30 days at the latest. A new password signs out all other devices.
- **Log:** Sign-ins, failed attempts and lockouts are in the [log of the container](installation.md#passwörter-und-log).
- **In the browser:** Scripts cannot read the cookie, and it is only sent over HTTPS. Every change needs an additional token. Scripts from other sites are blocked (Content Security Policy), and no other site can embed the app.
- **Large requests:** The app does not accept more than 512 KB per request, not even at the sign-in.

**No HSTS:** This setting forces browsers to use HTTPS. Browsers ignore it for IP addresses, and that is how the app is normally opened. The app never answers unencrypted anyway.

### Interface for the iPhone app

Since v1.4.0, there is an interface for the iPhone app under `/api/`. The app is still in development and not in the App Store. The interface is always there, even if you do not connect an iPhone.

- **Sign-in:** the same as in the browser, with the same lockout, the same second factor and the same time limits for signing out.
- **Its own token:** The iPhone gets a token when it signs in, and only its hash is stored. Being signed in with the browser does not count here. Another site in your browser therefore cannot use the interface in your name.
- **Signing out:** You find the iPhone under “Account” with your other devices. If you sign it out there, it no longer gets notifications either.
- **Without signing in**, it only reveals that Undryx Server is running here, the number of the interface and the public certificate of the CA. It does not tell the version.

### Where the secrets are

| What | Where | Who can read it |
|---|---|---|
| API key and the tokens of the agents | `/etc/proxmoxmanager/env` in the container | root in the container and the running app |
| Key of its own CA | `/etc/proxmoxmanager/certs/ca.key` in the container | only root in the container |
| Password and recovery codes, only as hashes | database in `/var/lib/proxmoxmanager` | root in the container and the app |
| Secret for the codes from the phone, the ntfy topic, the addresses of the iPhones at Apple, the key for their messages and your own key from Apple, readable | the same database | root in the container and the app |
| Token of the agent | `/etc/proxmoxmanager-helper/token` on every host | only root on the host |

Root on a Proxmox host can access everything that is stored on that host. No container can protect itself against that.

### What goes to the internet

| Destination | What for | What is sent |
|---|---|---|
| GitHub | new versions of Undryx Server and your apps, with the expert view turned on also security advisories of the apps | names of the projects |
| GitLab, Codeberg, npm, PyPI and the websites of some vendors, for example Apache and OpenProject | new versions of some apps, only if you have installed them | names of the projects, for some also part of the version |
| `api.osv.dev`, `www.cisa.gov` | [known vulnerabilities](updates.md#profi-ansicht), only with the expert view turned on. With the [push for exploited vulnerabilities](benachrichtigungen.md#ausgenutzte-sicherheitslücken) also in the background | names and versions of packages from Debian and Ubuntu, and of well-known programs such as PHP |
| `ntfy.sh` or your own server | [notifications](benachrichtigungen.md#was-verschickt-wird), off by default | the message, optionally without names |
| `push.undryx.com`, our service. It passes them on to Apple | [notifications](benachrichtigungen.md#einrichten-mit-der-iphone-app) in the iPhone app, off by default | the message, encrypted so that only the iPhone can read it, whether it is urgent, and the address of the iPhone at Apple |
| `api.push.apple.com`, `api.sandbox.push.apple.com` | the same, only with your own key from Apple | the message, optionally without names, and the address of the iPhone at Apple |
| Package sources of Debian | updates of its own container, over `http` in older containers until you run `undryx-tidy` | what `apt` always sends |

Each of these servers sees your public IP. The app does not send an account, an identifier or usage data.

## Permissions

### The API key in Proxmox

The installation creates the role `UndryxServer`, up to v1.4.0 it was called `ProxmoxManager`. It applies to the whole cluster.

| Privilege | What for | Without it |
|---|---|---|
| `VM.Audit` | View containers and VMs, their settings and snapshots | no services are visible |
| `Sys.Audit` | View hosts, tasks, backup jobs and their logs | the app does not work |
| `Datastore.Audit` | View storage and its history | the storage is missing |
| `VM.PowerMgmt` | Start, stop and restart containers and VMs | the app is [view-only](installation.md#einstellungen-von-hand) |
| `SDN.Audit`, not set by default | View bridges on the page of a host | only the bridges are missing |

**The key may not:** create, change or delete containers and VMs, open their console, create, restore or delete backups, restart hosts, change users and permissions.

**It may read this, which not everyone expects:** the settings of all containers and VMs, including the “Notes” field. Do not write any passwords there.

### The Update Agent

It knows four jobs: update an app, update packages, roll back to a snapshot of its own and delete a snapshot of its own. Before an update, it creates a snapshot or a backup if you choose one. It also reads versions, waiting packages, which backup files exist, free storage and the last log lines of a container. During an update, it checks before and after whether a service in the container has crashed.

If the service has a link or an address for the health check, the agent opens it after an update. Only internal IP addresses are allowed, and it does not follow redirects. It does not check the certificate of the service, because many services at home use a self-signed one. It does not send any credentials.

The app shows the full list with all commands under “Settings” > “Update Agent” > “What may the agent do?”. There you also see which privileges your API key really has right now. More about it under [Update Agent](update-agent.md).

### In the app

Every login has full access. Read-only users do not exist yet. The app can neither switch off its own container nor update it through the agent.

## What can happen

| Someone has … | They can | They cannot |
|---|---|---|
| **your password**, without a second factor | stop containers and VMs, start updates, roll back to snapshots made by Undryx Server (everything added since then is lost), read logs, lock you out by setting up a second factor of their own | run arbitrary commands, delete backups, read the keys |
| **a device on which you are signed in** | do the same, but without locking you out | change the password or the second factor, because that needs your password |
| **taken over the app itself**, through a vulnerability | do everything the password allows, and read the keys and the database | run arbitrary commands on the host, permanently change the code of the app |
| **the API key** | read, start and stop within the privileges above, from any device that reaches port 8006 | start updates, roll back, read logs from inside containers |
| **the token of an agent** | do nothing with it alone, because they also need the IP of the app. With both: start jobs and read logs, on that host only | run arbitrary commands, reach other hosts |
| **taken over one of your containers** | report false versions, tamper with the update inside that container, open the sign-in page if your network allows it | get into other containers or onto the host through the agent |
| **the GitHub account of the project** | attack new installations, because `install.sh` and this guide are stored there | get an update into your app, because they lack the [key](#releases-and-updates) |
| **root on a Proxmox host** | do everything on that host | – |

“They cannot” describes the intended design. An unknown vulnerability can change that. It would be most serious in the Update Agent, because it runs as root.

**Undryx Server does not protect you against:**

- **Malicious code in the updates of your apps.** The agent starts the update command that comes with the container. It does not check what that command downloads. A snapshot helps you go back.
- **Privileged containers.** They are less isolated from the host, with or without Undryx Server.
- **The very first installation.** It verifies the checksum, but no signature yet.
- **A browser warning that you dismiss.** Without the certificate set up, you will not notice if someone in your network intercepts the connection.

## Hardening

The most important things first:

- [ ] **No access from the internet:** no port forwarding in the router, no public tunnel. Use a VPN when you are away, for example WireGuard.
- [ ] **Two-factor sign-in:** Turn it on under “Account”. Do not keep the recovery codes on your phone.
- [ ] **Proxmox itself:** Protect it with a second factor too. Whoever is root there does not need Undryx Server.
- [ ] **[Set up the certificate](installation.md#4-optional-geräte-einrichten)** on every device. After that, a warning in the browser is a real warning sign.
- [ ] **Install updates:** for Undryx Server, the Update Agent and [Debian in the container](updates.md#container-von-undryx-server).
- [ ] **Look at the security report:** “Settings” > “Security report” shows [what is open](ueberwachen.md#sicherheitsbericht). Only share it with people you trust.
- [ ] **Restrict the network**, see below.
- [ ] **Protect backups**, see the [next section](#backup-and-restore).
- [ ] **Only set up what you need:** Install the Update Agent only on hosts whose containers you want to update from the app. For read-only access, the API key works [without `VM.PowerMgmt`](installation.md#einstellungen-von-hand). Updates through the agent would still work, so leave it out in that case.

### Which connections it needs

| From | To | Port | What for |
|---|---|---|---|
| your devices | container of the app | 443 | using the app |
| container of the app | every Proxmox host | 8006 | Proxmox API |
| container of the app | every host with the Update Agent | 8010 | Update Agent |
| container of the app | internet | 443, for Debian also 80 | see [What goes to the internet](#what-goes-to-the-internet) |
| host with the Update Agent | your services | their port | health check after an update |

You can block everything else in your firewall. Only your own devices need port 443 of the app, not guests, cameras or smart plugs. The agent itself blocks port 8010 for everyone except the app.

**A reverse proxy in front of it?** Then the app only sees the address of the proxy at every sign-in. Five wrong attempts lock everyone out for 15 minutes, and the log no longer shows where they came from.

## Backup and restore

### What is in the container

Names, links and favorites of your services, schedules with their history, notifications, your login and all the [secrets](#where-the-secrets-are). Your other containers do not depend on it. If Undryx Server fails, they keep running.

### Back up

Add the container `undryx-server` to your normal backup job in Proxmox. No further steps are needed.

**Whoever can read the backup has the keys.** This includes the key of the CA that your devices trust. It can be used to issue valid certificates for all private IP addresses. Therefore:

- Only give people access to that storage whom you would also trust with root on your hosts.
- If the backup is stored elsewhere, encrypt it. Proxmox Backup Server can do this before the data leaves your host.

Before every update of the app, its database is saved, and it comes back if the new version does not start. This does not replace a backup, because the copy is in the same container.

### Restore

**Use the same VMID and the same IP.** Then everything fits together again right away: the API key is stored in the cluster and not in the container, and the agents recognize the app by its IP.

1. Restore the backup in Proxmox:
   - **The container still exists:** stop it, click it, open “Backup”, select the backup and choose “Restore”. This overwrites it, so make a fresh backup first if it is still running.
   - **It no longer exists:** click the storage with the backups, open “Backups”, select the backup, choose “Restore” and enter the old VMID.
2. Start the container. A second copy of it must never run at the same time, otherwise schedules start twice.
3. Sign in. The password and second factor from the time of the backup apply.
4. Under “Settings” > “Update Agent”, check that every host is “Up to date”.

| What is different | What to do |
|---|---|
| Different VMID | **Be sure to adjust it**, otherwise the app and the agent protect the wrong container: change `OWN_VMID` in `/etc/proxmoxmanager/env`, run `systemctl restart proxmoxmanager`, then reinstall the agent on every host |
| Different IP | Reinstall the agent on every host. The container renews the certificate itself when it starts |
| Token or API key renewed after the backup | Enter it again, see [Update Agent](update-agent.md#in-der-app-einrichten) and [API key](installation.md#api-key) |
| Proxmox set up from scratch | The role, user, key and CA are missing there. A [new installation](installation.md) is the easier way then |

**No backup?** Install Undryx Server again and set up the agent again on every host. Only the settings in the app are lost. To delete the old API key, run `pveum user token remove undryx-server@pve app-<old VMID>` on a host. If the app was installed with v1.4.0 or earlier, the user is called `proxmoxmanager@pve`.

## In an emergency

**Only the password has become known:** Change it under “Account”. This signs out all other devices. If you can no longer sign in, `undryx-password` in the console of the container helps. It can also turn off the second factor.

**You think someone was in the app or in the container:** Block all access first. `<VMID>` is the number of the container.

1. Stop the app, on the host where the container is:

   ```sh
   pct stop <VMID>
   ```

2. Revoke the API key, on any host. If the app was installed with v1.4.0 or earlier, the user is called `proxmoxmanager@pve`:

   ```sh
   pveum user token remove undryx-server@pve app-<VMID>
   ```

3. Stop the Update Agent, on every host. Its service is called `proxmoxmanager-helper` there:

   ```sh
   systemctl disable --now proxmoxmanager-helper
   ```

4. Look at what happened:

   | Where | What you find there |
   |---|---|
   | `journalctl -u proxmoxmanager-helper` on every host | every job for the agent with its VMID |
   | Tasks in Proxmox | what the user `undryx-server@pve` started and stopped |
   | `journalctl -u proxmoxmanager` in the container | sign-ins with their address. The container has to run for this, so disconnect its network in Proxmox first |

5. Start fresh: Install Undryx Server again instead of continuing to use the old container. Remove the agent on [every host](update-agent.md#entfernen) first, so that it gets a new token when you set it up. Also remove the old certificate “Undryx Server CA” (up to v1.4.0 “ProxmoxManager CA”) from your devices.

If the cause is a vulnerability in Undryx Server, [please report it privately](../SECURITY.md).

## Releases and updates

- **Signature:** Every release is signed with a key that is not on GitHub. The key is encrypted with a passphrase. The app only installs an update if the signature matches the key of the running version. The command for the Update Agent checks it too.
- **Built twice:** GitHub only builds a draft. Before it is signed, the release is built again on a separate computer and compared file by file.
- **Immutable:** The files of a published release cannot be replaced anymore.
- **Never backwards:** The app only accepts higher versions. It cannot be tricked into installing an old version with known vulnerabilities.
- **No silent updates:** Undryx Server only updates itself when you start the update.
- **Beta versions:** off by default. They are signed like every release. The app can only choose whether betas are included, but not a particular version or another address.
- **Tests:** If a test fails before a release, there is no release.
- **Third-party components:** GitHub checks them for known vulnerabilities every week. Every release comes with a list of all components (SBOM). [How quickly fixes arrive](../SECURITY.md#how-quickly-a-fix-arrives).

**Check it yourself:** The [command for the Update Agent](update-agent.md#1-host-agent-installieren) shows how to check the signature of `SHA256SUMS`. It contains the checksum of every file, including `install.sh` and the list of components.
