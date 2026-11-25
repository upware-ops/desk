# Running Desk in the background

> **Fork notice.** Desk is a fork with no releases, hosted relay, hosted web app or store apps, so steps that depend on them describe upstream's product. To run Desk, see the [install guide](https://github.com/upware-ops/desk/blob/main/docs/user/install.md).

On Linux, macOS, and Windows, Desk can run as a service for your user so you
do not need to keep a terminal open.

## Manage the service

Install the `desk` CLI first ([Install Desk](./install.md#command-line)), then
run these commands on the machine that will host Desk:

| Task                                  | Command                  |
| ------------------------------------- | ------------------------ |
| Set up access from your other devices | `desk up`                |
| See how your other devices reach it   | `desk status`            |
| Install and start                     | `desk service install`   |
| Inspect status and log location       | `desk service status`    |
| Move to a newer release               | `desk update`            |
| Restart                               | `desk service restart`   |
| Stop and remove from startup          | `desk service uninstall` |

Uninstalling the service leaves your projects, threads, and settings intact.
Running `desk service install` again repairs a service that `desk service status`
reports as broken.

`desk update` downloads the newest release on your channel and switches `desk`
and the service to it. Restarting interrupts running agent turns, terminals,
and remote clients, so it asks first; answer no and the service keeps running
the old version until you run `desk service restart`. Pass `--yes` from a
script. A server you started by hand is left running; stop and start it again
to pick up the new version. Wait for any remote update already in progress
before updating; to match a remote client's version, follow
[Updating Desk](./updating.md).

Pass an exact version (`desk update 0.0.42`) to pin one, `--channel nightly` to
switch trains, or `--allow-downgrade` to move backwards. `preview` is a
maintainers' test train: its builds can be broken and are never offered as
updates, so the installer and `desk update` ask for confirmation before
installing one.

`desk uninstall` removes the background service, the `desk` launcher, and the
downloaded versions after showing you the list and asking once. Your projects,
threads, and settings under `~/.desk/userdata` are kept, along with `service.env`
under Desk home. Pass `--yes` from a script.

## Local network access

A new service answers only on this machine. Other devices reach it through
Desk Connect, or directly once you choose the local network in `desk up` (or run
`desk up --lan`, which sets `DESK_LAN=true` in `service.env`). It then listens on
your local network and Tailscale addresses, so the desktop and mobile apps on
the same network connect directly instead of through Desk Connect. It still does
not answer on public addresses. Anyone on the same network can reach the port,
so a pairing code is all that keeps them out. The hosted web app at app.desk.invalid
stays on Desk Connect, because browsers block plain HTTP from an HTTPS page.

A service installed before `DESK_LAN` existed keeps listening on the local
network. `desk status` says so, and `desk up --no-lan` turns it off. Any
`DESK_HOST` value replaces this setting.

## Configure the service environment

Put custom environment variables in `service.env` under the service's Desk home
directory, normally `~/.desk/service.env`. This file survives service installation
and updates. For example:

```dotenv
DESK_PORT=3773
DESK_HOST=127.0.0.1
```

Use `KEY=VALUE` entries, quoting values that contain spaces or `#`. Values are
literal: shell commands and variable expansion are not evaluated. Entries
override the inherited service environment, except for `PATH`, `DESK_HOME`,
`DESK_BOOT_SERVICE_UNIT`, and `DESK_SERVICE_LAUNCHER_CONTEXT` (including case variants).

Run `desk service restart` after changing the file. Changes apply when the service
starts again; switching the server version alone keeps the current values.
For a service installed before env-file support, run `desk service install` once
with an up-to-date CLI.
A missing file is ignored; other read failures stop service startup.
If the file contains credentials, restrict access to that file with `chmod 600`
(for the default Desk home, `chmod 600 ~/.desk/service.env`).

## Platform support

Linux needs systemd user services. Setup enables lingering so Desk starts at
boot and keeps running after logout. If this needs administrator permission,
setup prints a recovery command before changing the service.

macOS starts the service when you log in and stops it when you log out. Keep the
Mac logged in and awake for unattended remote access. Installing over SSH while
nobody is logged in at the Mac's screen can fail at the final start step; the
service is still installed and will start at the next login.

Windows starts the service when you log in and stops it when you sign out. It
runs without a window as the `desk-<domain>-<user name>` task in Task Scheduler, and Task
Scheduler starts it again within a minute if it exits. Lock the screen instead
of signing out, and keep the PC awake, for unattended remote access. Installing
over SSH while nobody is signed in at the PC can fail at the final start step;
the service is still installed and will start at the next sign-in.

`desk up` installs the service when you set up Desk Connect, but the two are managed
separately. Signing out of Desk Connect does not stop or uninstall the service.

## Keep the server responsive when agents use all memory

On Linux, agents already run with lower priority than the server. When they
fill the machine's memory, though, the kernel may still slow down or stop the
server, because only an administrator can reserve memory for it. Run, as your
normal user:

```sh
desk service protect
```

It shows the system settings it will change, asks before applying them, and
then asks for your sudo password. If the machine runs Tailscale or SSH, it
also offers to protect them, so you can still reach the machine. Memory
protection takes effect at once. The server's protection from the kernel's
out-of-memory killer takes effect after `desk service restart`. `desk service status` reports whether
the protection is in place, and `desk service protect --undo` removes it.

## Troubleshooting

Start with `desk service status` on the host. It prints the log path and, on Linux,
checks whether the installed service is running, enabled, and allowed to survive
logout.

If it stops when your SSH session closes, check for `linger-disabled`. An
administrator can enable lingering with:

```sh
sudo loginctl enable-linger "$(id -un)"
```

Over SSH, allow sudo to prompt:

```sh
ssh -t your-server 'sudo loginctl enable-linger "$(id -un)"'
```

Then retry service setup as your normal user. Run only the `loginctl` command
with sudo; running Desk as root creates a separate installation and Connect
identity. Without administrator access, run `desk serve` in a terminal and keep
that session open.

| Status problem                          | Next step                                                                                                                      |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `linger-unavailable`                    | Run `loginctl show-user "$(id -un)" --property=Linger` and check that systemd-logind is available.                             |
| `user-manager-unavailable`              | Run `systemctl --user status` in a login session for the service user; check your distribution's systemd user-session support. |
| `service-disabled` or `service-stopped` | Read the log and, on Linux, `systemctl --user status desk.service`, then use the repair command printed by Desk.               |
| `restart-pending`                       | A newer version is installed but the service still runs the previous one. Run `desk service restart`.                          |

On macOS, check **System Settings → General → Login Items** if the service no
longer starts at login. If agent work cannot access Desktop, Documents, or
Downloads, it may need Full Disk Access for the `desk` executable listed in
`ProgramArguments` in
`~/Library/LaunchAgents/com.upware.desk.service.plist`.

For failures after signing in to Desk Connect, see
[connection troubleshooting](./desk-connect-troubleshooting.md).

## Reclaim database space

Desk removes internal history older than a day on its own while it runs;
your conversations are kept. Databases created before this shrank automatically
still hold the freed space on disk until a one-time offline repair returns it
and turns on automatic shrinking. Settings > Maintenance (web and desktop) or
Settings > Maintenance (mobile) suggests the repair when at least 1 GiB can be
reclaimed.

When the desktop app or the background service runs Desk on that machine,
select **Reclaim** in Settings on web or desktop. Desk checks for free disk
space, then stops, repairs the database, and starts again. It is offline while
the repair runs, and running agents stop. If the repair fails, Settings shows
why.

In other cases, such as a server you started by hand, run `desk doctor` on the
machine that hosts the environment. It reports the database size and the
space it can reclaim, then asks which repairs to run;
pass `--fix` to run the recommended ones without a prompt (for scripts), or
`--dry-run` to only report. An installed background service for the same data
directory is stopped for the repair and started again afterwards, also when
the repair fails. Quit a server you started by hand, or the desktop app, first:
the repair refuses to touch a database that is in use, and names the server
process that holds it when it can tell. While the repair runs, a server started
for the same data directory, for example by a desktop app connecting over SSH,
is refused until the repair ends. Use `--base-dir` for a different data
directory.

The repair's time grows with the size of the whole database, not only the
space it reclaims, and can exceed an hour on a large database or a slow disk;
`desk doctor` shows each step as it runs. It rebuilds the database through a
temporary copy, so it needs free space of about twice the data still in use
(the database size minus the reclaimable space): once in the system temporary
directory (on Linux and macOS, `TMPDIR`, or `/var/tmp` when it is not set) and
once next to the database for its write-ahead log.

If you upgraded from a version before 0.1.0, its database (`state.sqlite`) is
still kept next to the current one so you can roll back. `desk doctor` offers to
delete it, but never selects that repair for you and `--fix` skips it: once it
is gone, a version before 0.1.0 starts with no threads or settings. It does
not offer to delete it while any project or thread you have not deleted is
missing from the current database, so the old file stays available for
recovery.
