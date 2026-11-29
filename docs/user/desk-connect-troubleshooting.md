# Desk Connect troubleshooting

> **Fork notice.** Desk is a fork with no releases, hosted relay, hosted web app or store apps, so steps that depend on them describe upstream's product. To run Desk, see the [install guide](https://github.com/upware-ops/desk/blob/main/docs/user/install.md).

A Desk Connect connection passes through four stages:

1. **This device** reaches Desk Connect over the internet.
2. **Desk Connect** verifies your sign-in and host link.
3. **The host's tunnel** (`cloudflared`) forwards the request to the host.
4. **Desk on the host** answers.

When a connection fails, open **Settings → Environments**, select the environment, and choose **Details**—the first failed stage identifies the cause below. On the host itself, run `desk connect status` or check **Settings → Sharing & access**.

## The host's tunnel is offline

Desk Connect could not reach the host's tunnel (host is asleep/offline, Desk isn't running, or outbound port 7844 is blocked).

1. Confirm the host is awake and running Desk.
2. Run `desk connect status` on the host.
3. If the host was offline for 7+ days on an older version, start and update Desk on the host to recreate its tunnel.

## Port 7844 is blocked on the host

`cloudflared` connects outbound to Cloudflare on **TCP and UDP port 7844** (normal web traffic still works when 7844 is blocked).

- **Tailscale exit node**: Run `tailscale set --exit-node=` on the host or allow outbound 7844 on the exit node.
- **Work VPN / firewall**: Allow outbound TCP/UDP 7844, or bypass Desk Connect by adding a direct Tailscale route ([Reach one machine several ways](./remote-access.md#reach-one-machine-several-ways)).

## The tunnel works, but Desk does not answer

The tunnel is up, but Desk didn't respond on `127.0.0.1` (crashed, starting up, port changed, or `DESK_HOST` bound only a non-loopback IP).

Restart Desk on the host (`desk service restart` for a background service) and run `desk connect status`.

## The Desk Connect address does not resolve or answer

The host's Desk Connect address failed DNS, TLS, connection, or timed out.

1. Confirm the host is online and run `desk connect status`.
2. If only the host fails, check DNS/VPN/proxy (stale DNS caches clear in ~30 minutes).
3. If the address no longer points to this host, re-link it: toggle **Desk Connect** off and on in **Settings → Sharing & access**, or run `desk connect link` and restart the server.

## This device can't reach Desk Connect

The issue is on the client device's network:

1. Check for captive portals or dead Wi-Fi.
2. Temporarily disable VPNs, firewalls, ad blockers, or DNS filters (on iPhone, test turning off Wi-Fi **Connectivity Assist**).
3. Try another network or add a direct Tailscale route ([Reach one machine several ways](./remote-access.md#reach-one-machine-several-ways)).

## Sign-in, account, or link problems

- **Different account**: Sign in to the same Desk Connect account on both sides (on host: `desk connect logout && desk connect`).
- **Desk Connect disabled on host**: Turn on **Settings → Sharing & access → Desk Connect** or run `desk connect`.
- **Link not yet applied**: Restart Desk on the host (`desk service restart` or restart desktop app).
- **Expired session**: Sign out of Desk Connect and sign back in.
- **Waiting for device approval**: Approve the displayed code from an existing device or run `desk auth connect-device approve <code>` on the host ([Approve new devices](./remote-access.md#approve-new-devices)).
- **Machine limit reached**: Deregister an unused host or [link a paid T3 Chat account](./remote-access.md#more-machines-with-t3-chat), then restart the host.

## The clock is off

Desk Connect uses short-lived signed proofs. Enable automatic date and time on both the host and client device, then retry.

## The host runs an older Desk

Update Desk on the host machine ([Updating Desk](./updating.md)).

## Desk Connect returned an error

| Error                                            | Fix                                                                                                                           |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `environment_link_limit_exceeded` / tunnel limit | Deregister an unused host or link a paid T3 Chat account, then restart the host.                                              |
| `auth_invalid` / `invalid_bearer`                | Run `desk connect login` (or `desk connect logout && desk connect`), then restart the server.                                 |
| Expired or invalid link proof                    | Sync system clock, update Desk, and restart.                                                                                  |
| HTTP 403 (unrecognized)                          | If device approval is on, update the client and approve it; otherwise check proxies/firewalls and save any Cloudflare Ray ID. |
| HTTP 408, 429, or 5xx                            | Temporary—wait a few minutes for automatic retry.                                                                             |

After fixing a permanent error, restart the host (`desk service restart` or restart `desk serve`). If Desk stops when SSH disconnects, see [background-service troubleshooting](./background-service.md#troubleshooting).

## Report a problem

Open an issue on [GitHub](https://github.com/upware-ops/desk/issues) with:

- **Copy diagnostics** from the environment's **Details**
- Output of `desk connect status` on the host
- Trace ID (if shown)
- `~/.desk/userdata/logs/relay-client.ndjson` (tunnel tokens are already stripped)
