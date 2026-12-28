# Security

**English** · [Deutsch](SECURITY.de.md)

How ProxmoxManager is built, what it is allowed to do and how you harden it is described in [Security in detail](docs/security.md).

## Report a vulnerability

Please do **not** open a public issue. Report it privately instead: [Report a vulnerability](https://github.com/rickifritti/ProxmoxManager/security/advisories/new). You need a GitHub account for this. The report is not public.

It helps to know:

- what can happen
- how to reproduce it
- your version of ProxmoxManager (at the very bottom of “Settings”)

Please do not send any real passwords, tokens or keys.

ProxmoxManager is a hobby project. I answer as quickly as I can, but I cannot promise fixed response times. Please wait with publishing until there is a fixed version. If you like, I will credit you there.

## Which versions get fixes

Only the [latest version](https://github.com/rickifritti/ProxmoxManager/releases/latest). So please update first and check whether the problem is still there. Beta versions are only for testing. Fixes for them come with the next beta or the final version.

## How quickly a fix arrives

ProxmoxManager also consists of third-party components: npm packages, Node.js and Go. Once a week, GitHub automatically checks them for known vulnerabilities. As soon as a fixed version of a component is available, these are the targets:

| Vulnerability | Release with the fix |
|---|---|
| Critical or already exploited | within 7 days |
| High | within 30 days |
| Everything else | with the next regular release |

The same targets apply to vulnerabilities in ProxmoxManager itself. They are the targets of a hobby project, not a promise.

From v1.3.1 on, every release lists its components and their versions in `proxmoxmanager-sbom.cdx.json`. This is a list in the [CycloneDX](https://cyclonedx.org) format, also called an SBOM. It contains all npm packages that are present during the build, including those that leave nothing in the finished app. The signature of the release covers this list too.

Please report vulnerabilities in Proxmox, Debian or the apps in your containers directly to those projects.

*You can also report in German.*
