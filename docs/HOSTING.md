# Ceramic Studio for the whole company, at a web address

The same app as on one PC, on a rented server: everybody signs in, works on the same jobs, and connects their own Claude. Nothing of it is bought, opened or put
online by an assistant; those steps are the owner's.

**Not tried yet on a real server.** The app side is tested on Windows (`web`, `web-ui` in `app/tests/`), and the package was unpacked and run there by itself. The scripts in
`hosting/` were only checked for mistakes in writing: they still have to run once on Ubuntu.

## What it needs

- A server with **Ubuntu 24.04**, Intel or AMD, 2 processors and 4 GB of memory. Chosen on 2026-12-28: a Basic Droplet at DigitalOcean, $24 a month, with daily backups at 30 % of
  that, together $31.20 before tax. Prices are those of its page that day.
- A **web address**, such as `tile.your-company.com`: a name you have already, or a new one for a small yearly fee.
- No graphics card. Normal 3D pictures take some ten seconds there. Realistic ones are made in each person's own browser.

## Setting it up

1. **Owner:** open the account, make the server (Ubuntu 24.04, SSH key, daily backups on), and point the web address at its number (an A record).
2. On this PC, in `app/`, make the package:

   ```powershell
   node tools/pack-server.ts
   ```

   It lands in `server-package/`. It has the app in it, and no jobs, prices or people.
3. Copy it to the server and unpack it there (`NUMBER` is the server's; `VERSION` stands in the name of the file):

   ```powershell
   scp server-package/ceramic-studio-VERSION.tar.gz root@NUMBER:/root/
   ```

   ```bash
   cd /root && tar -xzf ceramic-studio-VERSION.tar.gz && bash ceramic-studio-VERSION/hosting/setup.sh tile.your-company.com
   ```

### The first owner

At its end the setup prints an address with a code, good for one day and one use. Open it and choose the owner's name and password. Until then nobody can open anything. For a new code:

```bash
bash /opt/ceramic/current/hosting/owner-code.sh
```

An owner who forgot the password adds `--sign-in-off` to that line. Everybody is signed out until the new password is chosen; people and jobs stay.

### Bringing the jobs along

Do this once, before others begin, with Ceramic Studio closed on the PC. It takes the jobs, library and prices, and leaves the PC's people and scans behind:

```powershell
tar -czf jobs.tar.gz --exclude=jobs/_people --exclude=jobs/_scans --exclude=jobs/server.log jobs
```

Copy `jobs.tar.gz` to the server as above, then there:

```bash
systemctl stop ceramic && tar -xzf /root/jobs.tar.gz -C /var/lib/ceramic --no-same-owner && chown -R ceramic:ceramic /var/lib/ceramic && systemctl start ceramic
```

From then on the server has the jobs. The PC keeps its old ones, and the two are not kept equal: work in one place.

## People and their Claude

The owner adds people on the start page, under **People**. Each person connects their own Claude: under their name, **Work with Claude** has the address, ending in `/mcp`. In Claude it goes
into Settings, Connectors, Add custom connector, with automatic registration where it asks. Claude opens Ceramic Studio, the person signs in and allows it. In Claude Code:

```powershell
claude mcp add --scope user --transport http tile https://tile.your-company.com/mcp
```

By Anthropic's page on 2026-12-28 every plan can add one, the free plan a single one; for a Team or Enterprise plan an owner of that plan adds it first. Hosting pays for no Claude.

The assistant works in the name of its person, sees what they see, and may do no more. It cannot approve for a client or write down a payment. It reads no files of the server: price lists,
plans and videos come in through the app. What it saves is given as an address that opens after signing in.

## A newer version

Make the package again on the PC, copy it over, and:

```bash
bash /opt/ceramic/current/hosting/update.sh /root/ceramic-studio-VERSION.tar.gz
```

It copies the jobs first (`/var/backups/ceramic`, the last five), changes over in some seconds, and goes back to the version before when the new one does not answer within a minute. If the disk is too full for the copy, it says so and changes nothing. Open windows
notice it and go on.

## Copies

- Ceramic Studio copies all jobs by itself, at most once an hour and before a newer version, to `/var/lib/ceramic/copies`. An owner brings single jobs back on the start page.
- That is on the same disk. The daily backups of the host are for the day the server itself is lost: **turn them on**.
- Who may sign in is in the host's backup and not in the copies.

## How it is kept safe

- Only Caddy faces the internet, with a certificate it renews by itself. The app listens on the machine alone; the firewall lets in the web and SSH.
- Nothing but the sign-in page is given to somebody who has not signed in. The key of the machine opens nothing from outside. Wrong passwords are counted by where they come from, so a stranger is
  slowed down first. Somebody who tries one name from very many places can hold up its next sign-in from a new place, for up to five minutes at a time; where the person signed in
  before, and where they are signed in, nothing changes.
- Only Claude can be connected (its answer goes to claude.ai or to the person's own computer). Its keys last an hour, are kept as hashes, and end with the person, a new password, or **Disconnect**.
- The app runs as a user of its own that can write to its jobs and nowhere else. Ubuntu, Chrome, Node and Caddy are updated by themselves, with a restart at 9:00 UTC when one is needed.
- Not there: a second step at sign-in (a code on the phone), a mail for a forgotten password, a record of who looked at what.

## When something is wrong

```bash
systemctl status ceramic caddy
journalctl -u ceramic -n 50
```
